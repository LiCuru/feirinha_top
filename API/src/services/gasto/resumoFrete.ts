import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { EARNING_STATUS } from './vendasDoResumo';

/**
 * Os dois cards que ficam FORA dos totais do resumo de Finanças: o frete
 * (o que entrou nas vendas e o que saiu na postagem ou para quem entregou) e
 * a tarifa do banco. Tirado de GastoService.resumo em 2026-12-23, sem mudar a
 * conta.
 */
export async function resumoFreteETarifa(p: {
    /** Resumo filtrado por dono: frete e tarifa são do grupo, ficam de fora. */
    filtrando: boolean;
    grupoId: string | null;
    userId: string;
    periodoVenda: Prisma.CompraWhereInput;
    inRangeSale: (c: { paid_at: Date | null; timestamp: Date }) => boolean;
}) {
    const { filtrando, grupoId, userId, periodoVenda, inRangeSale } = p;
    const round = (n: number) => Math.round(n * 1e4) / 1e4;
    // ── Frete — card PRÓPRIO, fora dos totais ─────────────────────────
    // O que entrou de frete nas vendas (correios ou entrega na cidade,
    // pago pelo comprador) e o que saiu no balcão dos Correios
    // (frete_custo_real, informado na baixa da entrega). Não soma em
    // total_geral/total_earned: os totais são de produção e produto —
    // frete é repasse de custo, não receita nem gasto de produção.
    // Filtrando por dono, o frete fica de fora: ele é do grupo, não de
    // uma pessoa — e a face "Minhas finanças" tem as entregas próprias.
    const freteRows = filtrando ? [] : await prisma.compra.findMany({
        where: grupoId
            ? { grupo_vendedor_id: grupoId, status: { in: EARNING_STATUS }, ...periodoVenda }
            : { usuario_vendedor_id: userId, grupo_vendedor_id: null, status: { in: EARNING_STATUS }, ...periodoVenda },
        select: {
            id: true,
            status: true,
            total_amount: true,
            frete_metodo: true,
            frete_valor: true,
            frete_custo_real: true,
            paid_at: true,
            timestamp: true,
            // 2026-12-22: tarifa estimada do banco (Pix conferido pelo banco).
            pagamento: { select: { tarifa_banco: true, pix_amount: true } },
            itens: { select: { titulo_snapshot: true, quantidade: true, preco_unitario_snapshot: true } },
            // O que já foi PAGO ao membro que fez a entrega (repasse com
            // papel 'entrega') — a saída que espelha o recebido local, como
            // o custo_real espelha o recebido Correios. Só existe no fluxo
            // de grupo; em vendas pessoais a lista vem vazia — a lente
            // pessoal fica limpa por construção, não por filtro no front.
            // `usuario_id` vira NOME público adiante; o snapshot de
            // pix_key do repasse NUNCA entra neste payload.
            repasses: { where: { papel: 'entrega' }, select: { valor: true, usuario_id: true } },
        },
    });
    // Extrato do frete: uma linha por movimento (recebido na venda, pago na
    // postagem), referenciando o pedido — nunca o comprador. A linha de
    // recebido Correios sem custo_real ainda é "postagem pendente": é
    // exatamente onde o saldo do card está temporariamente inflado.
    interface FreteMovimento { compra_id: string; data: Date; metodo: string; tipo: 'recebido' | 'pago'; valor: number; pendente: boolean }
    // Resumo FINANCEIRO do pedido para o modal do extrato — itens, total,
    // status e números do frete. Deliberadamente sem comprador/endereço:
    // acesso a finanças não é acesso operacional; a visão completa vive em
    // Entregas/Vendas, onde os grants certos são checados.
    interface FretePedidoItem { titulo: string; quantidade: number; valor_unitario: number }
    // `entregador` é identidade PÚBLICA (nome + slug do perfil /u/:slug) —
    // nunca a chave Pix do repasse.
    interface FreteEntregador { nome: string | null; username_slug: string | null }
    interface FretePedido { compra_id: string; data: Date; status: string; metodo: string; total: number; frete_recebido: number; frete_pago: number | null; frete_pago_entregador: number | null; entregador: FreteEntregador | null; itens: FretePedidoItem[] }
    const freteExtrato: FreteMovimento[] = [];
    const fretePedidos: FretePedido[] = [];
    // compra_id → id de quem recebeu o repasse de entrega (UM por compra —
    // invariante de uq_repasse_entrega_unica); hidratado em lote para o
    // nome público depois do loop.
    const entregadorIdPorPedido = new Map<string, string>();
    const frete = { recebido_correios: 0, recebido_local: 0, pago_correios: 0, pago_entregador: 0, extrato: [] as FreteMovimento[], pedidos: [] as FretePedido[] };
    for (const f of freteRows) {
        if (!inRangeSale(f)) continue;
        const data = f.paid_at ?? f.timestamp;
        const valor = Number(f.frete_valor ?? 0);
        // Repasses de papel 'entrega' já pagos deste pedido (regime de
        // caixa, como o custo_real). Atribuídos à data do pedido para as
        // linhas do mesmo pedido ficarem juntas no extrato.
        const pagoEntregador = f.repasses.reduce((s, r) => s + Number(r.valor), 0);
        if (valor > 0 && f.frete_metodo === 'correios') frete.recebido_correios += valor;
        else if (valor > 0 && f.frete_metodo === 'local') frete.recebido_local += valor;
        const temMovimento = (valor > 0 && (f.frete_metodo === 'correios' || f.frete_metodo === 'local')) || f.frete_custo_real != null || pagoEntregador > 0;
        if (valor > 0 && (f.frete_metodo === 'correios' || f.frete_metodo === 'local')) {
            freteExtrato.push({
                compra_id: f.id, data, metodo: f.frete_metodo, tipo: 'recebido', valor: round(valor),
                pendente: f.frete_metodo === 'correios' && f.frete_custo_real == null,
            });
        }
        if (f.frete_custo_real != null) {
            frete.pago_correios += Number(f.frete_custo_real);
            freteExtrato.push({
                compra_id: f.id, data, metodo: 'correios', tipo: 'pago',
                valor: round(Number(f.frete_custo_real)), pendente: false,
            });
        }
        if (pagoEntregador > 0) {
            frete.pago_entregador += pagoEntregador;
            freteExtrato.push({
                compra_id: f.id, data, metodo: 'entregador', tipo: 'pago',
                valor: round(pagoEntregador), pendente: false,
            });
            const entregadorId = f.repasses.find((r) => r.usuario_id)?.usuario_id;
            if (entregadorId) entregadorIdPorPedido.set(f.id, entregadorId);
        }
        if (temMovimento) {
            fretePedidos.push({
                compra_id: f.id, data, status: f.status, metodo: f.frete_metodo ?? 'local',
                total: round(Number(f.total_amount ?? 0)),
                frete_recebido: round(valor),
                frete_pago: f.frete_custo_real != null ? round(Number(f.frete_custo_real)) : null,
                frete_pago_entregador: pagoEntregador > 0 ? round(pagoEntregador) : null,
                entregador: null,
                itens: f.itens.map((i) => ({
                    titulo: i.titulo_snapshot ?? 'Produto',
                    quantidade: i.quantidade,
                    valor_unitario: round(Number(i.preco_unitario_snapshot)),
                })),
            });
        }
    }
    frete.recebido_correios = round(frete.recebido_correios);
    frete.recebido_local = round(frete.recebido_local);
    frete.pago_correios = round(frete.pago_correios);
    frete.pago_entregador = round(frete.pago_entregador);
    // Nome público de quem entregou, para o modal do pedido. Quem vê o
    // resumo do grupo tem financeiro/visualizar — o MESMO grant das telas
    // de repasse, que já mostram os favorecidos; nada de exposição nova.
    const todosEntregadorIds = [...new Set(entregadorIdPorPedido.values())];
    if (todosEntregadorIds.length) {
        const perfis = await fetchUserProfiles(todosEntregadorIds);
        for (const p of fretePedidos) {
            const id = entregadorIdPorPedido.get(p.compra_id);
            const perfil = id ? perfis.get(id) : undefined;
            if (perfil) p.entregador = { nome: perfil.nome, username_slug: perfil.username_slug };
        }
    }
    // Mais recente primeiro; dentro do mesmo pedido, recebido antes de pago.
    frete.extrato = freteExtrato.sort((a, b) =>
        b.data.getTime() - a.data.getTime()
        || a.compra_id.localeCompare(b.compra_id)
        || (a.tipo === 'recebido' ? -1 : 1));
    frete.pedidos = fretePedidos;

    // ── Tarifa do banco — card PRÓPRIO, fora dos totais (2026-12-22) ───
    // Pedidos pagos pelo Pix conferido pelo banco, com a tarifa ESTIMADA
    // gravada na confirmação (valor do Pix × percentual da conta). É custo
    // do dono da conta (o grupo, ou a pessoa que vende em nome próprio):
    // não entra no split nem no quinhão de ninguém, e por isso, como o
    // frete, some quando o resumo é filtrado por dono. Um pedido
    // reembolsado sai junto com a venda (EARNING_STATUS).
    interface TarifaBancoPedido { compra_id: string; data: Date; recebido: number; tarifa: number }
    const tarifaPedidos: TarifaBancoPedido[] = [];
    for (const f of freteRows) {
        const t = f.pagamento?.tarifa_banco != null ? Number(f.pagamento.tarifa_banco) : 0;
        if (!(t > 0) || !inRangeSale(f)) continue;
        tarifaPedidos.push({ compra_id: f.id, data: f.paid_at ?? f.timestamp, recebido: round(Number(f.pagamento?.pix_amount ?? f.total_amount ?? 0)), tarifa: round(t) });
    }
    tarifaPedidos.sort((a, b) => b.data.getTime() - a.data.getTime() || a.compra_id.localeCompare(b.compra_id));
    const tarifa_banco = tarifaPedidos.length ? {
        recebido: round(tarifaPedidos.reduce((s, p) => s + p.recebido, 0)),
        tarifa: round(tarifaPedidos.reduce((s, p) => s + p.tarifa, 0)),
        pedidos: tarifaPedidos,
    } : null;
    return { frete, tarifa_banco };
}
