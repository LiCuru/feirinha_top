import { prisma } from '../../prismaClient';
import { janelaDeDias } from '../../utils/diaBrasilia';
import { responsavelEmbedSelect, toResponsavelEmbed, type ResponsavelEmbed } from '../grupo/responsavelEmbed';
import { GrupoPessoaService } from '../grupo/grupoPessoaService';
import { paraCentavos, deCentavos, porcentoDe } from '../../utils/dinheiro';
import { EARNING_STATUS, periodoDeVendaWhere, itemVendidoSelect, itemLiquido, ratearReais } from './vendasDoResumo';

/**
 * Visão "Comissão" de Finanças do grupo (2026-10-13): quanto o GRUPO
 * ganhou de comissão nas vendas dos membros no período — por produto e
 * por pessoa, com as compras discriminadas. A parte do grupo é a mesma
 * que a face "Minhas finanças" mostra a cada membro, só que somada para
 * todos: bruto da compra × grupo_commission_pct congelado no split.
 * Autorização é do controller (financeiro/visualizar via lente), como o
 * ledger do grupo.
 */
export async function resumoComissao(grupoId: string, opts: { from?: string | null; to?: string | null } = {}) {
    const round = (n: number) => Math.round(n * 1e4) / 1e4;
    // Recorte em dias do calendário do Brasil (utils/diaBrasilia.ts, 2026-10-27).
    const janela = janelaDeDias(opts.from, opts.to);
    const inRange = (d: Date) => janela.contemInstante(d);
    // Rateio em centavos, residual no último (./vendasDoResumo.ts).
    const rateio = ratearReais;

    interface CompraLinha { compra_id: string; data: Date; quantidade: number; vendido: number; parte_grupo: number | null; quinhao: number | null; status: string }
    interface ProdutoLinha { post_id: string; titulo: string; unidades: number; vendido: number; parte_grupo: number | null; quinhao: number | null; imagens: string[]; responsavel: ResponsavelEmbed | null; do_grupo: boolean; compras: CompraLinha[] }
    interface PessoaLinha { chave: string; nome: string; vendido: number; parte_grupo: number; quinhao: number; compras: number }

    const compras = await prisma.compra.findMany({
        where: { grupo_vendedor_id: grupoId, status: { in: EARNING_STATUS }, ...periodoDeVendaWhere(janela) },
        orderBy: { timestamp: 'desc' },
        select: {
            id: true, status: true, paid_at: true, timestamp: true,
            pagamento: { select: { splits: true } },
            itens: { select: { post_id: true, titulo_snapshot: true, ...itemVendidoSelect } },
        },
    });

    const porProduto = new Map<string, ProdutoLinha>();
    const porPessoa = new Map<string, PessoaLinha>();
    const totais = { vendido: 0, grupo: 0, quinhoes: 0, compras: 0, sem_divisao: 0 };
    for (const c of compras) {
        const data = c.paid_at ?? c.timestamp;
        if (!inRange(data)) continue;
        const porPost = new Map<string, { titulo: string; quantidade: number; bruto: number }>();
        for (const i of c.itens) {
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
        const vendidoCompra = round(entradas.reduce((a, [, e]) => a + e.bruto, 0));
        // Compras antigas sem o shape novo: só o bruto, sem inventar divisão.
        const sp: any = c.pagamento?.splits ?? null;
        const temShape = sp != null && sp.subtotal_produtos != null;
        // Anúncios DO GRUPO na compra (2026-10-20): o bruto deles é todo do
        // grupo, fora da porcentagem e do rateio — não vira quinhão.
        const propriosIds = new Set<string>((Array.isArray(sp?.grupo?.proprios) ? sp.grupo.proprios : []).map((x: any) => x?.post_id).filter(Boolean));
        const ehProprio = ([postId]: [string, unknown]) => propriosIds.has(postId);
        const comProdutor = entradas.filter((e) => !ehProprio(e));
        const brutos = comProdutor.map(([, e]) => e.bruto);
        const vendidoProdutores = round(brutos.reduce((a, b) => a + b, 0));
        const vendidoProprio = round(vendidoCompra - vendidoProdutores);
        const grupoCompra = temShape ? deCentavos(porcentoDe(paraCentavos(vendidoProdutores), Number(sp.grupo_commission_pct ?? 0) || 0)) : null;
        const quinhaoCompra = grupoCompra != null ? round(vendidoProdutores - grupoCompra) : null;
        const grupos = grupoCompra != null ? rateio(grupoCompra, brutos) : null;
        const quinhoes = quinhaoCompra != null ? rateio(quinhaoCompra, brutos) : null;
        const linhaDe = (postId: string, e: { titulo: string }) => porProduto.get(postId)
            ?? { post_id: postId, titulo: e.titulo, unidades: 0, vendido: 0, parte_grupo: null, quinhao: null, imagens: [], responsavel: null, do_grupo: false, compras: [] };
        comProdutor.forEach(([postId, e], i) => {
            const prod = linhaDe(postId, e);
            prod.unidades += e.quantidade;
            prod.vendido = round(prod.vendido + e.bruto);
            if (grupos) prod.parte_grupo = round((prod.parte_grupo ?? 0) + grupos[i]);
            if (quinhoes) prod.quinhao = round((prod.quinhao ?? 0) + quinhoes[i]);
            prod.compras.push({
                compra_id: c.id, data, quantidade: e.quantidade, vendido: e.bruto,
                parte_grupo: grupos ? grupos[i] : null,
                quinhao: quinhoes ? quinhoes[i] : null,
                status: c.status,
            });
            porProduto.set(postId, prod);
        });
        for (const [postId, e] of entradas.filter(ehProprio)) {
            const prod = linhaDe(postId, e);
            prod.do_grupo = true;
            prod.unidades += e.quantidade;
            prod.vendido = round(prod.vendido + e.bruto);
            prod.parte_grupo = round((prod.parte_grupo ?? 0) + e.bruto);
            prod.quinhao = round(prod.quinhao ?? 0);
            prod.compras.push({ compra_id: c.id, data, quantidade: e.quantidade, vendido: e.bruto, parte_grupo: e.bruto, quinhao: 0, status: c.status });
            porProduto.set(postId, prod);
        }
        if (vendidoProprio > 0) {
            const linha = porPessoa.get('grupo') ?? { chave: 'grupo', nome: 'Do grupo', vendido: 0, parte_grupo: 0, quinhao: 0, compras: 0 };
            linha.vendido = round(linha.vendido + vendidoProprio);
            linha.parte_grupo = round(linha.parte_grupo + vendidoProprio);
            linha.compras += 1;
            porPessoa.set('grupo', linha);
        }
        // Por pessoa: a lista de produtores congelada no split (D42) —
        // nome e subtotal de cada; a parte do grupo de cada uma é
        // proporcional ao seu subtotal na compra.
        const produtores: any[] = temShape
            ? (Array.isArray(sp.produtores) ? sp.produtores : sp.produtor ? [{ ...sp.produtor, subtotal: vendidoCompra }] : [])
            : [];
        if (produtores.length && grupoCompra != null) {
            const subs = produtores.map((p) => round(Number(p.subtotal ?? 0)));
            const partes = rateio(grupoCompra, subs);
            produtores.forEach((p, i) => {
                const chave = p.pessoa_id ? `pessoa:${p.pessoa_id}` : p.id ? `usuario:${p.id}` : 'desconhecido';
                const linha = porPessoa.get(chave) ?? { chave, nome: p.nome ?? 'Membro', vendido: 0, parte_grupo: 0, quinhao: 0, compras: 0 };
                linha.vendido = round(linha.vendido + subs[i]);
                linha.parte_grupo = round(linha.parte_grupo + partes[i]);
                linha.quinhao = round(linha.quinhao + (Number(p.amount ?? 0) || 0));
                linha.compras += 1;
                porPessoa.set(chave, linha);
            });
        }
        totais.vendido += vendidoCompra;
        totais.compras += 1;
        if (grupoCompra != null) totais.grupo += round(grupoCompra + vendidoProprio); else totais.sem_divisao += 1;
        if (quinhaoCompra != null) totais.quinhoes += quinhaoCompra;
    }

    const produtos = [...porProduto.values()].sort((a, b) => (b.parte_grupo ?? 0) - (a.parte_grupo ?? 0) || b.vendido - a.vendido);
    if (produtos.length) {
        const posts = await prisma.produtoVenda.findMany({
            where: { id: { in: produtos.map((p) => p.post_id) } },
            select: {
                id: true, usuario_vendedor_id: true, do_grupo: true,
                responsavel: { select: responsavelEmbedSelect },
                imagens: {
                    where: { deleted: false },
                    orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
                    take: 8,
                    select: { imagem: { select: { imagem_url: true } } },
                },
            },
        });
        const porPost = new Map(posts.map((p) => [p.id, p]));
        // Anúncio sem responsável gravado: dona = quem publicou (2026-10-20).
        const donaPorPublicador = await GrupoPessoaService.embedsPorUsuario(grupoId, posts.filter((p) => !p.responsavel && !p.do_grupo).map((p) => p.usuario_vendedor_id));
        for (const p of produtos) {
            const post = porPost.get(p.post_id);
            p.imagens = post?.imagens.map((pi) => pi.imagem?.imagem_url).filter((u): u is string => !!u) ?? [];
            p.responsavel = post?.do_grupo ? null : toResponsavelEmbed(post?.responsavel) ?? (post?.usuario_vendedor_id ? donaPorPublicador.get(post.usuario_vendedor_id) ?? null : null);
            if (post?.do_grupo) p.do_grupo = true;
        }
    }
    // Nome atual da pessoa quando o split não congelou nenhum (legado).
    const pessoas = [...porPessoa.values()].sort((a, b) => b.parte_grupo - a.parte_grupo || b.vendido - a.vendido);
    const semNome = pessoas.filter((p) => p.nome === 'Membro' && p.chave.startsWith('usuario:'));
    if (semNome.length) {
        const nomes = await prisma.usuarioNome.findMany({
            where: { usuario_id: { in: semNome.map((p) => p.chave.slice('usuario:'.length)) } },
            orderBy: { timestamp: 'desc' },
            select: { usuario_id: true, nome: true },
        });
        const nomePor = new Map<string, string>();
        for (const n of nomes) if (!nomePor.has(n.usuario_id)) nomePor.set(n.usuario_id, n.nome);
        for (const p of semNome) p.nome = nomePor.get(p.chave.slice('usuario:'.length)) ?? p.nome;
    }

    return {
        produtos,
        pessoas,
        totais: {
            vendido: round(totais.vendido),
            grupo: round(totais.grupo),
            quinhoes: round(totais.quinhoes),
            compras: totais.compras,
            sem_divisao: totais.sem_divisao,
        },
        from: opts.from ?? null,
        to: opts.to ?? null,
    };
}
