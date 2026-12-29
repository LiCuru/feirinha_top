// Leitura de pedidos: um pedido, minhas compras, minhas vendas e as listas
// de entrega. Nada aqui altera um pedido.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, decToNum } from './marketplaceUtils';
import { FiscalService } from '../fiscal/fiscalService';
import { FreteMetodo } from './freteService';
import { MelhorEnvioService } from './melhorEnvioService';
import { seguroForaDaCotacao } from './pacoteFrete';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { compraSelect, whatsappDoComprador, notaFiscalDto, buildCompraCtx, toCompra } from './compraSerializacao';
import { CompraBase } from './compraBase';
import { CompraMotoboy } from './compraMotoboy';
import { reais } from '../../utils/dinheiro';

export class CompraConsulta {

    static async getById(id: string, userId: string) {
        const c = await prisma.compra.findUnique({ where: { id }, select: compraSelect });
        if (!c) throw new NotFoundError('Pedido');
        // `podeEntregar` (not `isSellerParty`) so a member holding only the
        // `entrega_<metodo> / entregar` grant can read the order they just
        // checked out — marcarEntregue returns this very payload.
        if (
            !(await CompraBase.podeAtuarComoComprador(c, userId, 'visualizar')) &&
            !(await CompraBase.podeEntregar(
                { id: c.id, usuario_vendedor_id: c.usuario_vendedor_id, grupo_vendedor_id: c.grupo_vendedor_id, frete_metodo: c.frete_metodo },
                userId,
            )) &&
            // ALT-5 (2026-12-12): quem cuida do financeiro do grupo dá a baixa
            // do Pix, então precisa conseguir abrir o pedido que confirmou.
            !(c.grupo_vendedor_id && (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, 'financeiro', 'gerenciar')))
        ) {
            throw new ForbiddenError('Você não tem acesso a este pedido');
        }
        // Lado comprador puro (não é parte vendedora): numa venda de grupo a
        // história sai com o grupo como ator — ver toCompra.
        const ladoComprador = !(await CompraBase.isSellerParty(c, userId)) && (await CompraBase.podeAtuarComoComprador(c, userId, 'visualizar'));
        return toCompra(c, undefined, { ladoComprador });
    }

    /**
     * Minhas compras (sem lente): só as compras PESSOAIS de quem pede —
     * `grupo_comprador_id IS NULL`. Sob a lente (`grupoId`, já autorizado por
     * compras/visualizar no controller): só as compras EM NOME daquele grupo.
     * Nunca união — a compra do grupo não aparece na lista pessoal de quem
     * clicou.
     */
    static async listMine(userId: string, grupoId: string | null = null) {
        const rows = await prisma.compra.findMany({
            where: grupoId ? { grupo_comprador_id: grupoId } : { usuario_comprador_id: userId, grupo_comprador_id: null },
            orderBy: { timestamp: 'desc' },
            select: compraSelect,
        });
        const ctx = await buildCompraCtx(rows);
        return Promise.all(rows.map((r) => toCompra(r, ctx, { ladoComprador: true })));
    }

    /**
     * Recorte de uma lista de pedidos por período, para a tela não baixar o
     * histórico inteiro a cada abertura. Entram:
     *   • os pedidos feitos a partir de `desde`;
     *   • TODO pedido ainda em andamento, de qualquer data (pede ação de
     *     alguém: pagar, conferir, entregar, devolver);
     *   • o pedido `incluir`, se houver (o que um aviso mandou abrir).
     * `mais_antigos` diz quantos encerrados ficaram de fora — a tela usa para
     * oferecer "Tudo" em vez de abrir num vazio.
     */
    private static recorteWhere(base: Prisma.CompraWhereInput, desde: Date, incluir: string | null): { dentro: Prisma.CompraWhereInput; fora: Prisma.CompraWhereInput } {
        const dentroDoRecorte: Prisma.CompraWhereInput[] = [
            { timestamp: { gte: desde } },
            { status: { notIn: CompraBase.STATUS_ENCERRADO } },
            ...(incluir ? [{ id: incluir }] : []),
        ];
        return {
            dentro: { AND: [base, { OR: dentroDoRecorte }] },
            fora: { AND: [base, { NOT: { OR: dentroDoRecorte } }] },
        };
    }

    /**
     * "Compras feitas" por período (ver recorteWhere). Além dos pedidos do
     * recorte, devolve `produtos_comprados`: os anúncios que a pessoa já
     * comprou em QUALQUER data (pedido não cancelado) — é o que libera a nota
     * no card do produto, e não pode depender do período carregado.
     */
    static async listMineRecorte(userId: string, grupoId: string | null, desde: Date, incluir: string | null = null) {
        const base: Prisma.CompraWhereInput = grupoId ? { grupo_comprador_id: grupoId } : { usuario_comprador_id: userId, grupo_comprador_id: null };
        const { dentro, fora } = CompraConsulta.recorteWhere(base, desde, incluir);
        const [rows, mais_antigos, comprados] = await Promise.all([
            prisma.compra.findMany({ where: dentro, orderBy: { timestamp: 'desc' }, select: compraSelect }),
            prisma.compra.count({ where: fora }),
            prisma.compraProduto.findMany({ where: { compra: { AND: [base, { status: { not: 'cancelado' } }] } }, distinct: ['post_id'], select: { post_id: true } }),
        ]);
        const ctx = await buildCompraCtx(rows);
        return {
            itens: await Promise.all(rows.map((r) => toCompra(r, ctx, { ladoComprador: true }))),
            mais_antigos,
            produtos_comprados: comprados.map((c) => c.post_id),
        };
    }

    /**
     * Minhas Vendas, lente pessoal (2026-11-19): as vendas de grupo NÃO entram
     * na lista pessoal (ver a partição em listSales), então quem produz para
     * um grupo não via, fora da lente, que tinha o que colher para ele. Isto
     * devolve, por grupo em que a pessoa vê as vendas (`produtos / visualizar`),
     * quantos pedidos têm item DELA esperando: `colher` = pago e ainda não
     * separado; `aguardando` = comprovante enviado, baixa ainda não dada.
     * "Dela" = a produtora congelada no item; pedido antigo sem esse dado cai
     * em quem publicou — a mesma regra da lista "Para colher e separar".
     * Só grupos com algo pendente voltam.
     */
    static async pendenciasColheitaPorGrupo(userId: string): Promise<Array<{ grupo_id: string; nome: string; colher: number; aguardando: number }>> {
        const grupos = await prisma.grupo.findMany({
            where: {
                OR: [
                    { created_by: userId },
                    { grupo_funcionalidades: { some: { usuario_id: userId, deleted_at: null, accepted_at: { not: null } } } },
                ],
            },
            select: { id: true },
        });
        const out: Array<{ grupo_id: string; nome: string; colher: number; aguardando: number }> = [];
        for (const g of grupos) {
            if (!(await GrupoAuthService.hasGrupoGrant(userId, g.id, 'produtos', 'visualizar'))) continue;
            // Mesma partição de listSales sob a lente: pedidos com anúncio do grupo.
            const postIds = (await prisma.produtoVenda.findMany({ where: { grupo_vendedor_id: g.id }, select: { id: true } })).map((p) => p.id);
            if (!postIds.length) continue;
            const rows = await prisma.compra.findMany({
                where: {
                    status: { in: ['pago', 'pending'] },
                    itens: { some: { post_id: { in: postIds } } },
                    NOT: CompraBase.reservaAbertaSemCompradorWhere(),
                },
                select: compraSelect,
            });
            if (!rows.length) continue;
            const ctx = await buildCompraCtx(rows);
            const vendas = await Promise.all(rows.map((r) => toCompra(r, ctx)));
            let colher = 0;
            let aguardando = 0;
            for (const v of vendas) {
                const fase = v.status === 'pago' ? 'colher' : (v.status === 'pending' && v.pix?.comprovante ? 'aguardando' : null);
                if (!fase) continue;
                const meu = (v.itens as Array<{ produtora?: { usuario_id: string | null } | null; vendedor?: { id: string } | null }>)
                    .some((i) => (i.produtora ? i.produtora.usuario_id === userId : i.vendedor?.id === userId));
                if (!meu) continue;
                if (fase === 'colher') colher += 1; else aguardando += 1;
            }
            if (colher || aguardando) out.push({ grupo_id: g.id, nome: vendas.find((v) => v.grupo_vendedor?.nome)?.grupo_vendedor?.nome ?? 'Grupo', colher, aguardando });
        }
        return out.sort((a, b) => b.colher - a.colher || a.nome.localeCompare(b.nome, 'pt-BR'));
    }

    static async listSales(userId: string, grupoId?: string | null): Promise<Awaited<ReturnType<typeof toCompra>>[]>;
    static async listSales(userId: string, grupoId: string | null, recorte: { desde: Date; incluir?: string | null }): Promise<{ itens: Awaited<ReturnType<typeof toCompra>>[]; mais_antigos: number; primeira_em: Date | null }>;
    static async listSales(userId: string, grupoId: string | null = null, recorte?: { desde: Date; incluir?: string | null }) {
        // Lens partition (mirrors the finance resumo): grupo context lists
        // only sales that include the grupo's listings; personal context lists
        // the user's sales EXCLUDING those — a member's individual products
        // never appear in the grupo's "Vendas feitas" and vice-versa.
        const partition = await CompraConsulta.particaoDeVendas(userId, grupoId);
        // 2026-10-26: uma reserva aberta (pedido pendente sem comprovante)
        // ainda é CARRINHO do comprador (D55) — ele pode tirar o item e
        // nunca pagar. Só vira "venda" para quem vende quando o comprovante
        // entra (ou o vendedor dá a baixa). Antes aparecia em Vendas feitas
        // como "aguardando comprovante" e confundia: a venda não existia.
        const base: Prisma.CompraWhereInput = { ...partition, NOT: CompraBase.reservaAbertaSemCompradorWhere() };
        if (!recorte) {
            const rows = await prisma.compra.findMany({ where: base, orderBy: { timestamp: 'desc' }, select: compraSelect });
            const ctx = await buildCompraCtx(rows);
            return Promise.all(rows.map((r) => toCompra(r, ctx)));
        }
        // Por período (ver recorteWhere). `primeira_em` é a data da venda mais
        // antiga de todas: o CSV "desde o começo" precisa dela mesmo quando a
        // tela só carregou os últimos dias.
        const { dentro, fora } = CompraConsulta.recorteWhere(base, recorte.desde, recorte.incluir ?? null);
        const [rows, mais_antigos, primeira] = await Promise.all([
            prisma.compra.findMany({ where: dentro, orderBy: { timestamp: 'desc' }, select: compraSelect }),
            prisma.compra.count({ where: fora }),
            prisma.compra.aggregate({ where: base, _min: { timestamp: true } }),
        ]);
        const ctx = await buildCompraCtx(rows);
        return {
            itens: await Promise.all(rows.map((r) => toCompra(r, ctx))),
            mais_antigos,
            primeira_em: primeira._min.timestamp,
        };
    }

    /**
     * De quem são as vendas: sob a lente, as que têm anúncio do grupo; no
     * contexto pessoal, as da pessoa SEM anúncio de grupo. Mesma partição de
     * Vendas feitas (listSales).
     */
    private static async particaoDeVendas(userId: string, grupoId: string | null): Promise<Prisma.CompraWhereInput> {
        const grupoPosts = await prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: { not: null } },
            select: { id: true },
        });
        const grupoPostIds = grupoPosts.map((p) => p.id);
        return grupoId
            ? { itens: { some: { post_id: { in: grupoPostIds } } } }
            : {
                usuario_vendedor_id: userId,
                ...(grupoPostIds.length
                    ? { itens: { none: { post_id: { in: grupoPostIds } } } }
                    : {}),
            };
    }

    /**
     * Há venda esperando alguma ação de quem vende? (2026-12-07) Comprovante
     * a conferir, pedido pago a separar, conferir ou entregar, devolução
     * pedida. Reserva aberta sem comprovante não conta: ainda é carrinho de
     * quem compra. Usado para decidir em que tela o aplicativo abre.
     */
    static async temVendaPendente(userId: string, grupoId: string | null): Promise<boolean> {
        const n = await prisma.compra.count({
            where: {
                ...(await CompraConsulta.particaoDeVendas(userId, grupoId)),
                status: { in: ['pending', ...CompraBase.AGUARDANDO_ENTREGA, 'devolucao_solicitada'] },
                NOT: CompraBase.reservaAbertaSemCompradorWhere(),
            },
            take: 1,
        });
        return n > 0;
    }

    /** The compra→partition where-clause shared by the entrega queries (same
     *  lens rule as listSales: grupo context = the grupo's listings only,
     *  personal context = the user's sales excluding those). */
    static async entregasPartition(userId: string, grupoId: string | null) {
        const grupoPosts = await prisma.produtoVenda.findMany({
            where: grupoId
                ? { grupo_vendedor_id: grupoId }
                : { usuario_vendedor_id: userId, grupo_vendedor_id: { not: null } },
            select: { id: true },
        });
        const grupoPostIds = grupoPosts.map((p) => p.id);
        return grupoId
            ? { itens: { some: { post_id: { in: grupoPostIds } } } }
            : {
                usuario_vendedor_id: userId,
                ...(grupoPostIds.length ? { itens: { none: { post_id: { in: grupoPostIds } } } } : {}),
            };
    }

    /**
     * A fila de hand-off da aba Entregas: compras pagas ainda não entregues,
     * da mudança de estado mais recente para a mais antiga (2026-12-28; antes,
     * pela data do pedido), enxutas de propósito — quem entrega precisa do
     * comprador, do endereço e do método, não do pix/split/auditoria.
     * O filtro por método é opcional (`?metodo=local|correios|retirada`).
     */
    static async listEntregas(userId: string, grupoId: string | null = null, metodo: FreteMetodo | null = null) {
        const partition = await CompraConsulta.entregasPartition(userId, grupoId);
        const rows = await prisma.compra.findMany({
            where: {
                status: { in: CompraBase.AGUARDANDO_ENTREGA },
                frete_metodo: metodo ?? { not: null },
                ...partition,
            },
            orderBy: { timestamp: 'asc' },
            select: {
                id: true,
                usuario_comprador_id: true,
                status: true,
                timestamp: true,
                total_amount: true,
                frete_metodo: true,
                frete_valor: true,
                frete_comprovante_imagem_id: true,
                frete_servico: true,
                frete_coleta: true,
                frete_rastreio: true,
                frete_me_ordem_id: true, frete_me_servico_id: true, frete_seguro: true, grupo_comprador_id: true,
                frete_distancia_km: true, frete_motoboy_nonce: true, frete_motoboy_chamado_em: true,
                frete_motoboy_nome: true, frete_motoboy_whatsapp: true, frete_motoboy_aceito_em: true, frete_motoboy_valor: true,
                frete_motoboy_avisou_em: true, frete_motoboy_usuario_id: true, frete_motoboy_pedido_em: true,
                usuario_vendedor_id: true, grupo_vendedor_id: true,
                vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_solicitada_em: true,
                nota_fiscal_chave: true, nota_fiscal_modelo: true, nota_fiscal_imagem_id: true, nota_fiscal_anexada_em: true,
                // Reembolsar pela fila (2026-12-20): o valor pago e o modo do Pix.
                pagamento: { select: { pix_amount: true, split_mode: true } },
                endereco: { select: { id: true, cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, nome: true } },
                _count: { select: { itens: true } },
                // O que vai na sacola (2026-11-19): nome e quantidade, sem
                // preço — quem entrega confere o pedido, o dinheiro mora em
                // Vendas feitas. Mesmo recorte do histórico de entregas.
                itens: { select: { id: true, post_id: true, titulo_snapshot: true, quantidade: true, unidade_snapshot: true, quantidade_por_unidade_snapshot: true, rotulo_snapshot: true } },
                // Mais recente primeiro: quando o pedido chegou ao estado atual,
                // as tentativas que não deram certo e a foto da conferência.
                eventos: {
                    orderBy: { criado_em: 'desc' },
                    select: { acao: true, de_status: true, para_status: true, nota: true, criado_em: true, ator_id: true, imagem: { select: { imagem_url: true } } },
                },
            },
        });
        await FiscalService.preencherSnapshotEmitente(rows);
        const perfis = await fetchUserProfiles([
            ...rows.map((r) => r.usuario_comprador_id),
            ...rows.flatMap((r) => r.eventos.map((e) => e.ator_id)),
        ]);
        // WhatsApp de quem comprou, para o "Conversar com o cliente" do card da
        // fila (quem entrega combina horário/ponto de encontro por lá). Num
        // lote só: o primeiro número vivo de cada comprador, como no card de
        // venda (whatsappDoComprador).
        const compradorIds = [...new Set(rows.map((r) => r.usuario_comprador_id))];
        const whatsapps = compradorIds.length
            ? await prisma.usuarioWhatsapp.findMany({
                  where: { usuario_id: { in: compradorIds }, deleted_at: null },
                  orderBy: { added_at: 'asc' },
                  select: { usuario_id: true, whatsapp_number: true },
              })
            : [];
        const whatsappPorComprador = new Map<string, string>();
        for (const w of whatsapps) if (!whatsappPorComprador.has(w.usuario_id)) whatsappPorComprador.set(w.usuario_id, w.whatsapp_number);
        // Reembolsar pela fila (2026-12-20): só aparece para quem o servidor
        // deixa reembolsar — a mesma regra de CompraBase.isSellerParty, num
        // lote só. Quem só entrega pelo grupo vê a fila sem o botão.
        const gestorDoGrupo = new Map<string, boolean>();
        for (const g of new Set(rows.map((r) => r.grupo_vendedor_id).filter((g): g is string => !!g))) {
            gestorDoGrupo.set(g, await GrupoAuthService.hasGrupoGrant(userId, g, 'produtos', 'gerenciar'));
        }
        const comItemMeu = new Set(
            rows.length
                ? (await prisma.compraProduto.findMany({
                      where: { compra_id: { in: rows.map((r) => r.id) }, tipo: { produto: { usuario_vendedor_id: userId } } },
                      select: { compra_id: true },
                  })).map((i) => i.compra_id)
                : [],
        );
        const podeReembolsar = (r: (typeof rows)[number]) =>
            r.usuario_vendedor_id === userId
            || (!!r.grupo_vendedor_id && (gestorDoGrupo.get(r.grupo_vendedor_id) === true || comItemMeu.has(r.id)));
        // Melhor Envio: quem responde por cada pedido de despacho tem a conta
        // conectada? (decide se a fila oferece "Gerar etiqueta")
        const contaConectada = new Map<string, boolean>();
        for (const r of rows) {
            if (r.frete_metodo !== 'correios') continue;
            const dono = CompraBase.donoMelhorEnvio(r);
            const chave = r.grupo_vendedor_id ?? r.usuario_vendedor_id ?? '';
            if (!dono || contaConectada.has(chave)) continue;
            contaConectada.set(chave, !!(await MelhorEnvioService.conectada(dono).catch(() => null)));
        }
        // Quando o pedido entrou no estado em que está. Evento que não muda o
        // estado (nota anexada, tentativa) tem de_status igual a para_status.
        const estadoEm = (r: (typeof rows)[number]) =>
            r.eventos.find((e) => e.para_status === r.status && e.de_status !== r.status)?.criado_em ?? r.timestamp;
        return rows.map((r) => ({
            id: r.id,
            estado_em: estadoEm(r),
            // Nota fiscal: a baixa (entregue/postado) exige quando `exigida`.
            nota_fiscal: notaFiscalDto(r),
            status: r.status,
            criado_em: r.timestamp,
            total: decToNum(r.total_amount),
            // Reembolsar pela fila: quem pode, quanto foi pago e se o Pix é manual.
            pode_reembolsar: podeReembolsar(r),
            valor_pago: decToNum(r.pagamento?.pix_amount) ?? decToNum(r.total_amount),
            pagamento_modo: r.pagamento?.split_mode ?? null,
            comprador: perfis.get(r.usuario_comprador_id) ?? null,
            contato_whatsapp_comprador: whatsappPorComprador.get(r.usuario_comprador_id) ?? null,
            endereco: r.endereco
                ? {
                      id: r.endereco.id,
                      resumo: [r.endereco.logradouro, r.endereco.complemento, r.endereco.bairro, r.endereco.localidade, r.endereco.uf]
                          .filter(Boolean)
                          .join(', '),
                      cep: r.endereco.cep,
                      nome: r.endereco.nome,
                  }
                : null,
            frete_metodo: r.frete_metodo,
            frete_valor: decToNum(r.frete_valor),
            // Correios: o recibo da postagem já está no pedido? (a baixa exige)
            comprovante_postagem: !!r.frete_comprovante_imagem_id,
            // Melhor Envio: a conta de quem vende está conectada, a etiqueta
            // já foi comprada, e a transportadora cotada (com ou sem coleta).
            melhor_envio: contaConectada.get(r.grupo_vendedor_id ?? r.usuario_vendedor_id ?? '') ?? false,
            etiqueta: !!r.frete_me_ordem_id,
            // D117: a postagem digitada só vale para pedido antigo (cotado
            // antes da etiqueta obrigatória) ou compra em nome de grupo.
            balcao: CompraBase.postagemDeBalcaoPermitida(r),
            // Delivery: km de rota medidos e o motoboy chamado pelo WhatsApp
            // (null = ninguém chamado; `aceito_em` null = aguardando aceite).
            frete_distancia_km: decToNum(r.frete_distancia_km),
            motoboy: r.frete_metodo === 'local' ? CompraMotoboy.motoboyDto(r) : null,
            frete_servico: r.frete_servico ?? null,
            frete_coleta: r.frete_coleta ?? null,
            // Código de rastreio já guardado (2026-12-13): o card mostra com o link para acompanhar.
            frete_rastreio: r.frete_rastreio ?? null,
            // Nota anexada num pedido cotado SEM seguro: a etiqueta vai sair
            // com seguro (exigência do Melhor Envio) e custar mais que o frete.
            seguro_fora_da_cotacao: seguroForaDaCotacao(r),
            // null = pedido anterior ao seguro (o aviso muda de texto).
            frete_seguro: r.frete_seguro ?? null,
            itens_count: r._count.itens,
            // `quantidade` é o nº de embalagens; o tamanho de cada uma vai junto
            // (sem ele a tela lia "1 g" num pacote de 500 g).
            itens: r.itens.map((i) => ({ id: i.id, post_id: i.post_id, titulo: i.titulo_snapshot, quantidade: i.quantidade, unidade: i.unidade_snapshot, quantidade_por_unidade: decToNum(i.quantidade_por_unidade_snapshot), rotulo: i.rotulo_snapshot })),
            // Foto do pedido na conferência: só enquanto o pedido ESTÁ
            // conferido (conferência desfeita não deixa foto valendo), e a
            // da conferência mais recente.
            conferencia_foto: (() => {
                if (r.status !== 'conferido') return null;
                const e = r.eventos.find((ev) => ev.acao === 'conferir');
                return e?.imagem?.imagem_url ? { imagem_url: e.imagem.imagem_url, em: e.criado_em, por: e.ator_id ? perfis.get(e.ator_id) ?? null : null } : null;
            })(),
            // Tentativas que não deram certo: quem vai entregar de novo vê o
            // que já aconteceu (e quantas vezes).
            tentativas: r.eventos.filter((e) => e.acao === 'tentativa_entrega').map((e) => ({ em: e.criado_em, motivo: e.nota, por: e.ator_id ? perfis.get(e.ator_id) ?? null : null })),
        })).sort((a, b) => b.estado_em.getTime() - a.estado_em.getTime());
    }

    /**
     * Histórico da aba Entregas: pedidos entregues, quem entregou cada um (o
     * ator do último evento `entregar` — a única fonte de "quem entregou" que
     * existe) e o resumo por entregador. O valor "a receber" de um entregador
     * soma só o frete das entregas na cidade: retirada não tem frete e o
     * frete de Correios paga a postagem, não a pessoa.
     */
    static async historicoEntregas(userId: string, grupoId: string | null = null, metodo: FreteMetodo | null = null, desde: Date | null = null) {
        const partition = await CompraConsulta.entregasPartition(userId, grupoId);
        const base: Prisma.CompraWhereInput = { status: 'entregue', frete_metodo: metodo ?? { not: null }, ...partition };
        // `desde` (2026-11-13): só as entregas FEITAS a partir desse instante
        // (a data é a do evento 'entregar', a mesma que a tela usa no filtro
        // de período). `mais_antigas` diz quantas ficaram de fora.
        const where: Prisma.CompraWhereInput = desde
            ? { AND: [base, { eventos: { some: { acao: 'entregar', criado_em: { gte: desde } } } }] }
            : base;
        const mais_antigas = desde ? (await prisma.compra.count({ where: base })) - (await prisma.compra.count({ where })) : 0;
        const rows = await prisma.compra.findMany({
            where,
            orderBy: { timestamp: 'desc' },
            select: {
                id: true,
                usuario_comprador_id: true,
                frete_metodo: true,
                frete_valor: true,
                frete_rastreio: true, frete_me_ordem_id: true,
                frete_custo_real: true,
                frete_custo_pago_por: true,
                frete_comprovante_imagem_id: true,
                frete_comprovante_em: true,
                nota_fiscal_chave: true, nota_fiscal_modelo: true, nota_fiscal_anexada_em: true,
                // Filtro "Com/Sem nota fiscal": a mesma conta de Vendas feitas.
                usuario_vendedor_id: true, grupo_vendedor_id: true, vendedor_perfil_fiscal: true,
                comprador_documento: true, nota_fiscal_solicitada_em: true, nota_fiscal_imagem_id: true,
                frete_motoboy_nome: true, frete_motoboy_aceito_em: true,
                endereco: { select: { id: true, cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, nome: true } },
                itens: { select: { id: true, post_id: true, titulo_snapshot: true, quantidade: true, unidade_snapshot: true, quantidade_por_unidade_snapshot: true, rotulo_snapshot: true } },
                // Todos os passos do workflow, não só a baixa: o histórico
                // mostra quem separou / conferiu / entregou cada pedido.
                eventos: {
                    // 'anexar_nota': o histórico diz quem anexou a nota fiscal e quando.
                    where: { acao: { in: ['separar', 'conferir', 'entregar', 'anexar_nota'] } },
                    orderBy: { criado_em: 'asc' },
                    select: { acao: true, ator_id: true, criado_em: true },
                },
            },
        });
        const perfis = await fetchUserProfiles([
            ...rows.map((r) => r.usuario_comprador_id),
            ...rows.flatMap((r) => r.eventos.map((e) => e.ator_id)),
        ]);
        await FiscalService.preencherSnapshotEmitente(rows);
        // Comprovantes da postagem: só o mime importa aqui (imagem × PDF muda
        // como o cliente exibe); o arquivo em si sai pelo proxy autenticado.
        const comprovanteIds = rows.map((r) => r.frete_comprovante_imagem_id).filter((v): v is string => !!v);
        const comprovantes = comprovanteIds.length
            ? await prisma.imagem.findMany({ where: { id: { in: comprovanteIds }, deleted: false }, select: { id: true, mime_type: true } })
            : [];
        const mimePorImagem = new Map(comprovantes.map((i) => [i.id, i.mime_type ?? '']));
        const entregas = rows.map((r) => {
            // Último evento de cada ação — mesmo critério do workflow de
            // Vendas feitas: um re-avanço depois de um reverter mostra o
            // ator atual, não o da primeira tentativa.
            const ultimo = (acao: string) => {
                for (let i = r.eventos.length - 1; i >= 0; i--) if (r.eventos[i].acao === acao) return r.eventos[i];
                return null;
            };
            const passo = (acao: string) => {
                const e = ultimo(acao);
                return e ? { em: e.criado_em, por: e.ator_id ? (perfis.get(e.ator_id) ?? null) : null } : null;
            };
            const entregue = ultimo('entregar');
            const { exigida, anexada } = notaFiscalDto(r);
            return {
                id: r.id,
                nota_exigida: exigida,
                nota_anexada: anexada,
                comprador: perfis.get(r.usuario_comprador_id) ?? null,
                endereco: r.endereco
                    ? {
                          id: r.endereco.id,
                          resumo: [r.endereco.logradouro, r.endereco.complemento, r.endereco.bairro, r.endereco.localidade, r.endereco.uf]
                              .filter(Boolean)
                              .join(', '),
                          cep: r.endereco.cep,
                          nome: r.endereco.nome,
                      }
                    : null,
                frete_metodo: r.frete_metodo,
                frete_valor: decToNum(r.frete_valor),
                frete_rastreio: r.frete_rastreio,
                // Com etiqueta do Melhor Envio o código se acompanha no Melhor Rastreio.
                etiqueta: !!r.frete_me_ordem_id,
                // Nota fiscal do pedido (2026-12-20): a chave e quem a anexou.
                // Só a chave entra aqui; pedido com o arquivo sem chave não mostra nota.
                nota_fiscal: r.nota_fiscal_chave
                    ? { chave: r.nota_fiscal_chave, modelo: r.nota_fiscal_modelo ?? null, anexada_em: r.nota_fiscal_anexada_em ?? passo('anexar_nota')?.em ?? null, por: passo('anexar_nota')?.por ?? null }
                    : null,
                // O que foi pago no balcão dos Correios ao postar (método
                // correios) e o recibo anexado. Numa venda de grupo,
                // `frete_custo_pago_por` diz se saiu do bolso do membro
                // ('membro' — o grupo reembolsa pela tela Repasses) ou do
                // caixa do grupo ('grupo').
                frete_custo_real: decToNum(r.frete_custo_real),
                frete_custo_pago_por: r.frete_custo_pago_por ?? null,
                // Levado por motoboy chamado pelo WhatsApp (nome de quem aceitou).
                motoboy: r.frete_motoboy_aceito_em ? r.frete_motoboy_nome : null,
                frete_comprovante: r.frete_comprovante_imagem_id && mimePorImagem.has(r.frete_comprovante_imagem_id)
                    ? {
                          imagem_url: `/auth/compras/${r.id}/frete-comprovante/arquivo`,
                          enviado_em: r.frete_comprovante_em ?? entregue?.criado_em ?? new Date(0),
                          is_pdf: mimePorImagem.get(r.frete_comprovante_imagem_id)!.toLowerCase() === 'application/pdf',
                      }
                    : null,
                itens: r.itens.map((i) => ({
                    id: i.id, titulo: i.titulo_snapshot, quantidade: i.quantidade, unidade: i.unidade_snapshot,
                    quantidade_por_unidade: decToNum(i.quantidade_por_unidade_snapshot), rotulo: i.rotulo_snapshot,
                })),
                entregue_em: entregue?.criado_em ?? null,
                entregador: entregue?.ator_id ? (perfis.get(entregue.ator_id) ?? null) : null,
                workflow: {
                    separado: passo('separar'),
                    conferido: passo('conferir'),
                    entregue: passo('entregar'),
                },
            };
        });
        // Da entrega mais recente para a mais antiga (2026-12-28); a ordem do
        // banco é a da data do pedido. Sem data de entrega, no fim.
        entregas.sort((a, b) => (b.entregue_em?.getTime() ?? 0) - (a.entregue_em?.getTime() ?? 0));
        // Resumo por entregador. Chave 'sistema' agrupa entregas estampadas
        // sem ator (eventos de sistema/webhook) para o total ainda fechar.
        const porEntregador = new Map<string, {
            entregador: unknown | null;
            total: number;
            por_metodo: Record<string, number>;
            a_receber: number;
        }>();
        for (const e of entregas) {
            const key = (e.entregador as { id?: string } | null)?.id ?? 'sistema';
            const atual = porEntregador.get(key) ?? {
                entregador: e.entregador,
                total: 0,
                por_metodo: { local: 0, correios: 0, retirada: 0 },
                a_receber: 0,
            };
            atual.total += 1;
            if (e.frete_metodo) atual.por_metodo[e.frete_metodo] = (atual.por_metodo[e.frete_metodo] ?? 0) + 1;
            if (e.frete_metodo === 'local') {
                atual.a_receber = reais(atual.a_receber + (e.frete_valor ?? 0));
            }
            porEntregador.set(key, atual);
        }
        return {
            entregas,
            entregadores: [...porEntregador.values()].sort((a, b) => b.total - a.total),
            mais_antigas,
        };
    }
}
