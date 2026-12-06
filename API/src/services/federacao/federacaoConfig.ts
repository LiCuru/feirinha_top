import { nomeDaFeirinha } from '../../utils/nomeDaFeirinha';
/**
 * Federação entre feirinhas (D116, 2026-12-05) — o que é ligável por ambiente.
 *
 *   FEDERACAO=true        → esta feirinha publica o catálogo (GET
 *                           /federacao/catalogo) e mostra anúncios das
 *                           feirinhas da lista de confiança.
 *   qualquer outro valor  → desligada: o catálogo responde 404 e nenhum
 *                           anúncio de fora aparece.
 *   FEDERACAO_NOME        → o nome com que esta feirinha se apresenta às
 *                           outras (padrão "Feirinha Top").
 *
 * O desenho: a vitrine federa, a venda não. Só viaja o que um visitante
 * deslogado já vê; pedido, Pix, comprovante, endereço e conversa ficam na
 * feirinha de quem vende.
 */
/** Limites do catálogo — os mesmos na saída (o que publicamos) e na entrada (o que aceitamos). */
export const MAX_IMAGENS = 4;
export const MAX_ETIQUETAS = 4;
/** Quantas produções (o slide "Clique para ver a produção") viajam por anúncio. */
export const MAX_PRODUCOES = 3;
export const MAX_CIDADES = 60;
export const MAX_ANUNCIOS_CATALOGO = 500;
/** Um anúncio de fora vale enquanto a última busca boa da feirinha dele tiver menos que isto. */
export const VALIDADE_MS = 6 * 60 * 60 * 1000;

export const FORMATO_CATALOGO = 'feirinha-catalogo';
export const VERSAO_CATALOGO = 1;

export function federacaoAtiva(): boolean {
    return process.env.FEDERACAO === 'true';
}

export function nomeDestaFeirinha(): string {
    const nome = (process.env.FEDERACAO_NOME ?? '').trim();
    return (nome || nomeDaFeirinha()).slice(0, 80);
}
