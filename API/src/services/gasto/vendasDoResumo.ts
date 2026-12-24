// O que as três faces de Finanças (resumo, Comissão e "Minha parte") têm em
// comum ao ler VENDAS: quais etapas do pedido contam como venda, o recorte de
// período e o valor LÍQUIDO de cada item.
//
// Líquido (2026-12-23): numa devolução parcial o pedido continua 'entregue',
// mas as unidades devolvidas e reembolsadas não são mais venda. A divisão do
// dinheiro (pagamento_pix.splits) já encolhia nessa hora; as telas ainda
// somavam preço × quantidade do pedido inteiro e mostravam mais do que ficou.
// Agora todas leem o item por aqui, e batem com o split e com Repasses.

import { Prisma } from '@prisma/client';
import { intervaloFolgadoDaJanela } from '../../utils/diaBrasilia';
import { paraCentavos, deCentavos, ratear } from '../../utils/dinheiro';

/** Etapas em que um pedido conta como venda: pago e não desfeito. */
export const EARNING_STATUS = ['pago', 'separado', 'conferido', 'entregue'];

/**
 * Pré-filtro de período para consultas de VENDAS: a data da venda é o
 * pagamento (ou o pedido, enquanto não pago). O intervalo é folgado de
 * propósito; o dia exato é decidido depois, em memória, por `contemInstante`.
 * Sem período = sem filtro (lê tudo, como antes).
 */
export function periodoDeVendaWhere(janela: { de: string | null; ate: string | null }): Prisma.CompraWhereInput {
    const r = intervaloFolgadoDaJanela(janela);
    return r ? { OR: [{ paid_at: r }, { paid_at: null, timestamp: r }] } : {};
}

/** Campos do item que `itemLiquido` precisa — entra no `select` de compra_produto. */
export const itemVendidoSelect = {
    quantidade: true,
    preco_unitario_snapshot: true,
    // Só o que já foi REEMBOLSADO: devolução pedida e ainda não aceita não
    // tira nada (o pedido nem está em EARNING_STATUS enquanto isso).
    devolucao_itens: { where: { reembolsada_em: { not: null } }, select: { quantidade: true, valor: true } },
} as const;

interface ItemVendido {
    quantidade: number;
    preco_unitario_snapshot: unknown;
    devolucao_itens?: Array<{ quantidade: number; valor: unknown }>;
}

/**
 * O que ficou de um item depois das devoluções reembolsadas: unidades e valor
 * (em reais, fechado no centavo). `devolvidas` = unidades que voltaram.
 */
export function itemLiquido(i: ItemVendido): { quantidade: number; valor: number; devolvidas: number } {
    const devolvidas = (i.devolucao_itens ?? []).reduce((s, d) => s + d.quantidade, 0);
    const devolvidoC = (i.devolucao_itens ?? []).reduce((s, d) => s + paraCentavos(d.valor), 0);
    const brutoC = paraCentavos(Number(i.preco_unitario_snapshot) * i.quantidade);
    return {
        quantidade: Math.max(0, i.quantidade - devolvidas),
        valor: deCentavos(Math.max(0, brutoC - devolvidoC)),
        devolvidas,
    };
}

/**
 * Rateio proporcional em reais, feito em centavos: as partes somam o total
 * exato e a última leva o resíduo — a mesma regra do computeSplit.
 */
export function ratearReais(total: number, pesos: number[]): number[] {
    return ratear(paraCentavos(total), pesos.map((p) => paraCentavos(p))).map(deCentavos);
}
