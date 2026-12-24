// ── Devolução por item (2026-11-24) ─────────────────────────────────────────
// Até aqui a devolução era do pedido inteiro. Agora quem compra escolhe quais
// itens (e quantas unidades de cada) devolver. Aqui ficam as partes puras:
// quanto de cada item ainda pode voltar e como a divisão do dinheiro
// (pagamento_pix.splits, congelada na compra) encolhe depois de um reembolso
// parcial. As regras de quem pode e quando continuam em CompraService.

import { paraCentavos, deCentavos, reais as r2, porcentoDe, ratear } from '../../utils/dinheiro';

export interface ItemEscolhido { compra_produto_id: string; quantidade: number }

export interface LinhaDevolucao {
    compra_produto_id: string;
    post_id: string;
    quantidade: number;
    preco_unitario: number;
    perecivel: boolean;
    nao_entregue: boolean;
    /** Já reembolsado em devolução anterior. */
    devolvido: number;
    /** Pedido e ainda aguardando o aceite de quem vende. */
    pendente: number;
}

/** Quantas unidades da linha ainda podem entrar num pedido de devolução. */
export function restanteDevolvivel(l: LinhaDevolucao): number {
    if (l.perecivel || l.nao_entregue) return 0;
    return Math.max(0, l.quantidade - l.devolvido - l.pendente);
}

/** Com o que está pendente, o pedido INTEIRO terá voltado? */
export function devolucaoCompletaOPedido(linhas: LinhaDevolucao[]): boolean {
    return linhas.length > 0 && linhas.every((l) => l.devolvido + l.pendente >= l.quantidade);
}

/**
 * Divisão do dinheiro depois de uma devolução PARCIAL. Cada item devolvido
 * sai do subtotal de quem o produziu (ou do "próprio" do grupo, quando o
 * anúncio é do grupo); a comissão do grupo é recalculada sobre o que sobrou;
 * o frete não muda (a entrega dos outros itens aconteceu). A divisão original
 * fica guardada em `antes_da_devolucao`, para auditoria.
 */
export function ajustarSplitsPorDevolucao(spRaw: unknown, devolvidos: Array<{ post_id: string; valor: number }>): { splits: any; seller_amount: number | null } {
    if (!spRaw || typeof spRaw !== 'object') return { splits: spRaw, seller_amount: null };
    const sp: any = JSON.parse(JSON.stringify(spRaw));
    if (sp.subtotal_produtos == null) return { splits: sp, seller_amount: null };
    if (!sp.antes_da_devolucao) {
        const { antes_da_devolucao: _a, devolucoes: _d, refund: _r, ...original } = JSON.parse(JSON.stringify(spRaw));
        sp.antes_da_devolucao = original;
    }
    const produtores: any[] = Array.isArray(sp.produtores) ? sp.produtores : [];
    const proprios: any[] = Array.isArray(sp.grupo?.proprios) ? sp.grupo.proprios : [];
    const proprioAntes = Number(sp.grupo?.proprio ?? 0);
    // Compra antiga, um produtor só e sem `subtotal` gravado: o subtotal dele
    // é o dos produtos menos o que era do grupo.
    if (produtores.length === 1 && produtores[0].subtotal == null) {
        produtores[0].subtotal = r2(Number(sp.subtotal_produtos) - proprioAntes);
    }
    for (const d of devolvidos) {
        const doGrupo = proprios.find((x) => x?.post_id === d.post_id);
        const dono = produtores.find((p) => Array.isArray(p.post_ids) && p.post_ids.includes(d.post_id));
        if (dono) dono.subtotal = Math.max(0, r2(Number(dono.subtotal ?? 0) - d.valor));
        else if (doGrupo) doGrupo.subtotal = Math.max(0, r2(Number(doGrupo.subtotal ?? 0) - d.valor));
        // Sem `post_ids` (compra anterior a 2026-10-20): o único produtor, ou
        // o primeiro — não há como saber de quem era o item.
        else if (produtores.length > 0) produtores[0].subtotal = Math.max(0, r2(Number(produtores[0].subtotal ?? 0) - d.valor));
    }
    // Recalcula em CENTAVOS (utils/dinheiro.ts), com a mesma regra do
    // computeSplit: comissão sobre o subtotal dos produtores, o último
    // produtor leva o resíduo.
    const pct = Number(sp.grupo_commission_pct ?? 0);
    const freteC = paraCentavos(sp.frete?.valor ?? 0);
    const freteDoGrupo = sp.frete?.para === 'grupo';
    const subtotalC = produtores.reduce((s, p) => s + paraCentavos(p.subtotal ?? 0), 0);
    const proprioC = sp.grupo ? (proprios.length ? proprios.reduce((s, x) => s + paraCentavos(x.subtotal ?? 0), 0) : paraCentavos(proprioAntes)) : 0;
    const proprio = deCentavos(proprioC);
    const subtotalProdutosC = subtotalC + proprioC;
    const subtotalProdutos = deCentavos(subtotalProdutosC);
    const totalC = subtotalProdutosC + freteC;
    const total = deCentavos(totalC);
    const grupoC = sp.grupo ? porcentoDe(subtotalC, pct) + proprioC + (freteDoGrupo ? freteC : 0) : 0;
    const grupoAmount = deCentavos(grupoC);
    const produtoresTotal = deCentavos(totalC - grupoC);
    const partes = ratear(totalC - grupoC, produtores.map((p) => paraCentavos(p.subtotal ?? 0)));
    produtores.forEach((p, i) => { p.amount = deCentavos(partes[i]); });
    sp.subtotal_produtos = subtotalProdutos;
    if (sp.grupo) { sp.grupo.amount = grupoAmount; if (sp.grupo.proprio != null || proprio > 0) sp.grupo.proprio = proprio; }
    if (sp.produtor) sp.produtor.amount = produtoresTotal;
    if (sp.impostos && typeof sp.impostos === 'object') sp.impostos.valor = deCentavos(porcentoDe(subtotalProdutosC, sp.impostos.pct ?? 0));
    return { splits: sp, seller_amount: total };
}
