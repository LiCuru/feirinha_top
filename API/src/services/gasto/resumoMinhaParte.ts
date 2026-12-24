import { prisma } from '../../prismaClient';
import { janelaDeDias } from '../../utils/diaBrasilia';
import { GrupoPessoaService } from '../grupo/grupoPessoaService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { paraCentavos, deCentavos, porcentoDe } from '../../utils/dinheiro';
import { EARNING_STATUS, periodoDeVendaWhere, itemVendidoSelect, itemLiquido, ratearReais } from './vendasDoResumo';

/**
 * A PARTE do membro nas finanças do grupo — a face "Minhas finanças" da
 * lente de grupo: o que ELE vendeu sob a marca do grupo (bruto, quinhão
 * congelado no split da compra e o que ficou separado para o grupo /
 * plataforma) e as entregas na cidade que ELE fez (frete recebido ou a
 * receber via repasse papel 'entrega').
 *
 * Dono-só POR CONSTRUÇÃO: tudo deriva do userId autenticado — nenhum id
 * de membro vem do cliente, então não há como pedir a fatia de outra
 * pessoa. Autorização: basta ser membro do grupo (canView) — o dado é do
 * próprio usuário, não exige o grant financeiro do ledger compartilhado.
 */
export async function resumoMinhaParte(userId: string, grupoId: string, opts: { from?: string | null; to?: string | null } = {}) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(grupoId)) {
        throw new ValidationError('Contexto de grupo inválido');
    }
    const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
    if (!grupo) throw new NotFoundError('Grupo');
    if (!(await GrupoAuthService.canView(userId, grupoId))) {
        throw new ForbiddenError('Você não faz parte deste grupo');
    }

    const round = (n: number) => Math.round(n * 1e4) / 1e4;
    // Recorte em dias do calendário do Brasil (utils/diaBrasilia.ts, 2026-10-27).
    const janela = janelaDeDias(opts.from, opts.to);
    const inRange = (d: Date) => janela.contemInstante(d);

    // ── Minhas vendas sob o grupo ────────────────────────────────────
    // CompraProduto.post_id é scalar (snapshot) — a ponte item→dono passa
    // pelos MEUS anúncios no grupo, como o listSales faz.
    // D42: "meus" anúncios = os de que sou responsável (pessoa vinculada à
    // minha conta) OU, sem responsável, os que eu publiquei (regra antiga).
    const minhasPessoas = await GrupoPessoaService.pessoaIdsDoUsuario(grupoId, userId);
    const meusPosts = await prisma.produtoVenda.findMany({
        where: {
            grupo_vendedor_id: grupoId,
            OR: [
                ...(minhasPessoas.length ? [{ responsavel_pessoa_id: { in: minhasPessoas } }] : []),
                // Anúncio DO GRUPO não é de ninguém (2026-10-20).
                { responsavel_pessoa_id: null, usuario_vendedor_id: userId, do_grupo: false },
            ],
        },
        select: { id: true },
    });
    const meusPostIds = new Set(meusPosts.map((p) => p.id));

    // Uma LINHA por produto (como as linhas de espécie da lente pessoal),
    // com as compras discriminadas dentro. O quinhão AUTORITATIVO é o da
    // compra (congelado no split); ele é rateado entre os meus produtos da
    // compra na proporção do bruto, residual no último — a mesma regra do
    // computeSplit, então as linhas somam exatamente o que foi pago.
    interface MinhaCompraLinha { compra_id: string; data: Date; quantidade: number; vendido: number; quinhao: number | null; parte_grupo: number | null; status: string }
    interface MinhaVendaProduto { post_id: string; titulo: string; unidades: number; vendido: number; quinhao: number | null; parte_grupo: number | null; imagens: string[]; compras: MinhaCompraLinha[] }
    const porProduto = new Map<string, MinhaVendaProduto>();
    const totais = { vendido: 0, quinhao: 0, grupo: 0 };
    // Rateio proporcional com residual no último — partes somam o total.
    const rateio = ratearReais;
    if (meusPostIds.size) {
        const compras = await prisma.compra.findMany({
            where: {
                grupo_vendedor_id: grupoId,
                status: { in: EARNING_STATUS },
                itens: { some: { post_id: { in: [...meusPostIds] } } },
                ...periodoDeVendaWhere(janela),
            },
            orderBy: { timestamp: 'desc' },
            select: {
                id: true, status: true, paid_at: true, timestamp: true,
                pagamento: { select: { splits: true } },
                itens: { select: { post_id: true, titulo_snapshot: true, ...itemVendidoSelect } },
            },
        });
        for (const c of compras) {
            if (!inRange(c.paid_at ?? c.timestamp)) continue;
            // Meus itens agrupados por produto (variantes do mesmo anúncio
            // fundem numa entrada só).
            const porPost = new Map<string, { titulo: string; quantidade: number; bruto: number }>();
            for (const i of c.itens) {
                if (!meusPostIds.has(i.post_id)) continue;
                // Líquido de devolução — o mesmo valor que ficou no split.
                const liquido = itemLiquido(i);
                if (liquido.quantidade <= 0) continue;
                const agg = porPost.get(i.post_id) ?? { titulo: i.titulo_snapshot ?? 'Produto', quantidade: 0, bruto: 0 };
                agg.quantidade += liquido.quantidade;
                agg.bruto = round(agg.bruto + liquido.valor);
                porPost.set(i.post_id, agg);
            }
            if (!porPost.size) continue;
            const entradas = [...porPost.entries()];
            const brutos = entradas.map(([, e]) => e.bruto);
            const vendidoCompra = round(brutos.reduce((s, b) => s + b, 0));
            // Compras antigas sem o shape novo devolvem null — o front
            // mostra só o bruto, sem inventar divisão.
            const sp: any = c.pagamento?.splits ?? null;
            const spProdutores: any[] = Array.isArray(sp?.produtores) ? sp.produtores : sp?.produtor ? [sp.produtor] : [];
            const meuSplit = spProdutores.find((p) => p?.pessoa_id ? minhasPessoas.includes(p.pessoa_id) : p?.id === userId);
            const temShape = sp != null && sp.subtotal_produtos != null;
            const grupoCompra = temShape ? deCentavos(porcentoDe(paraCentavos(vendidoCompra), Number(sp.grupo_commission_pct ?? 0) || 0)) : null;
            const quinhaoCompra = meuSplit != null && meuSplit.amount != null
                ? round(Number(meuSplit.amount))
                : grupoCompra != null
                    ? round(vendidoCompra - grupoCompra)
                    : null;
            const quinhoes = quinhaoCompra != null ? rateio(quinhaoCompra, brutos) : null;
            const grupos = grupoCompra != null ? rateio(grupoCompra, brutos) : null;
            const data = c.paid_at ?? c.timestamp;
            entradas.forEach(([postId, e], i) => {
                const prod = porProduto.get(postId)
                    ?? { post_id: postId, titulo: e.titulo, unidades: 0, vendido: 0, quinhao: null, parte_grupo: null, imagens: [], compras: [] };
                prod.unidades += e.quantidade;
                prod.vendido = round(prod.vendido + e.bruto);
                if (quinhoes) prod.quinhao = round((prod.quinhao ?? 0) + quinhoes[i]);
                if (grupos) prod.parte_grupo = round((prod.parte_grupo ?? 0) + grupos[i]);
                prod.compras.push({
                    compra_id: c.id, data, quantidade: e.quantidade, vendido: e.bruto,
                    quinhao: quinhoes ? quinhoes[i] : null,
                    parte_grupo: grupos ? grupos[i] : null,
                    status: c.status,
                });
                porProduto.set(postId, prod);
            });
            totais.vendido += vendidoCompra;
            if (quinhaoCompra != null) totais.quinhao += quinhaoCompra;
            if (grupoCompra != null) totais.grupo += grupoCompra;
        }
    }
    // Maior venda primeiro — mesma ideia da ordenação padrão por peso
    // financeiro das linhas de espécie.
    const produtos = [...porProduto.values()].sort((a, b) => b.vendido - a.vendido);

    // ── Fotos dos anúncios ───────────────────────────────────────────
    // O card do produto na face "minhas" é o produto à venda, então a
    // foto é a dele. (D75, 2026-10-31: os "gastos da produção de origem"
    // saíram daqui junto com o gasto por produção; o quinhão é o saldo.)
    if (produtos.length) {
        const posts = await prisma.produtoVenda.findMany({
            where: { id: { in: produtos.map((p) => p.post_id) } },
            select: {
                id: true,
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                    take: 8,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });
        const fotosPorPost = new Map(posts.map((p) => [
            p.id,
            p.imagens.map((pi) => pi.imagem?.imagem_url).filter((u): u is string => !!u),
        ]));
        for (const p of produtos) {
            p.imagens = fotosPorPost.get(p.post_id) ?? [];
        }
    }

    // ── Minhas entregas na cidade ────────────────────────────────────
    // Entregas que EU fiz (ator do último evento 'entregar') ou cujo
    // repasse de entrega já foi pago A MIM. Datadas pela ENTREGA, não
    // pela venda. `pago` = repasse papel 'entrega' existe para mim
    // (regime de caixa); "a receber" exige pedido ainda entregue e
    // NENHUM repasse de entrega (invariante: um por compra).
    const entregasRows = await prisma.compra.findMany({
        where: {
            grupo_vendedor_id: grupoId,
            frete_metodo: 'local',
            frete_valor: { gt: 0 },
            eventos: { some: { acao: 'entregar', ator_id: userId } },
        },
        orderBy: { timestamp: 'desc' },
        select: {
            id: true, status: true, frete_valor: true,
            repasses: { where: { papel: 'entrega' }, select: { usuario_id: true, valor: true } },
            eventos: { where: { acao: 'entregar' }, orderBy: { criado_em: 'desc' }, take: 1, select: { ator_id: true, criado_em: true } },
        },
    });
    interface MinhaEntrega { compra_id: string; data: Date | null; valor: number; pago: boolean }
    const entregas: MinhaEntrega[] = [];
    const totaisEntregas = { recebido: 0, a_receber: 0 };
    for (const c of entregasRows) {
        const ev = c.eventos[0];
        const meuRepasse = c.repasses.find((r) => r.usuario_id === userId);
        const souEntregadorAtual = ev?.ator_id === userId;
        if (!souEntregadorAtual && !meuRepasse) continue;
        const data = ev?.criado_em ?? null;
        if (data && !inRange(data)) continue;
        const pago = !!meuRepasse;
        const aReceber = !pago && c.status === 'entregue' && c.repasses.length === 0;
        if (!pago && !aReceber) continue;
        const valor = meuRepasse ? round(Number(meuRepasse.valor)) : round(Number(c.frete_valor ?? 0));
        entregas.push({ compra_id: c.id, data, valor, pago });
        if (pago) totaisEntregas.recebido += valor;
        else totaisEntregas.a_receber += valor;
    }

    return {
        produtos,
        totais: {
            vendido: round(totais.vendido),
            quinhao: round(totais.quinhao),
            grupo: round(totais.grupo),
        },
        entregas,
        totais_entregas: { recebido: round(totaisEntregas.recebido), a_receber: round(totaisEntregas.a_receber) },
        from: opts.from ?? null,
        to: opts.to ?? null,
    };
}
