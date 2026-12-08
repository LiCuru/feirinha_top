/**
 * O pacote de um despacho e a cotação dele — o que sobrou do antigo
 * correiosFreteService (2026-12-05, D117): a estimativa por tabela e a
 * cotação pelo contrato dos Correios saíram; o despacho passou a existir só
 * pela conta do Melhor Envio de quem vende (melhorEnvioService).
 */

/** Mínimos de embalagem (pacote/caixa) usados quando o anúncio não informa medidas. */
export const DIM_MINIMA = { alturaCm: 2, larguraCm: 11, comprimentoCm: 16 };
export const PESO_DEFAULT_GRAMAS = 500;

export interface CotacaoFrete {
    valor: number;
    prazo_dias: number | null;
    /** Transportadora + serviço, como o Melhor Envio devolve (ex.: "Correios PAC"). */
    servico: string;
    /** Sempre false desde a D117 (não há mais estimativa); o campo fica para as telas e os pedidos antigos. */
    estimado: boolean;
    /** O serviço busca o pacote no endereço de quem vende. */
    coleta?: boolean;
    /** Id do serviço no Melhor Envio (vai para a compra da etiqueta). */
    me_servico_id?: number;
    /** A cotação incluiu o seguro no valor dos produtos (2026-12-07). */
    seguro?: boolean;
}

/**
 * O pedido foi cotado SEM seguro e ganhou a chave de uma nota fiscal antes de
 * ter etiqueta (2026-12-07). Com nota o Melhor Envio exige valor segurado
 * igual ao da nota, então a etiqueta vai sair com seguro e custar mais do que
 * o frete cobrado de quem comprou: a diferença fica com quem vende. As telas
 * avisam antes de gerar a etiqueta e levam às Configurações.
 */
export function seguroForaDaCotacao(c: {
    frete_metodo?: string | null;
    frete_me_ordem_id?: string | null;
    frete_seguro?: boolean | null;
    nota_fiscal_chave?: string | null;
}): boolean {
    return c.frete_metodo === 'correios' && !c.frete_me_ordem_id && !!c.nota_fiscal_chave && c.frete_seguro !== true;
}
