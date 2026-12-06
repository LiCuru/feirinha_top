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
}
