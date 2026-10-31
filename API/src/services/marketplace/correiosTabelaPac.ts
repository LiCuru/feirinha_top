/**
 * Tabela PAC balcão (varejo) — a fonte da estimativa local de frete.
 *
 * NENHUM dado sai do servidor por causa dela: a cotação é aritmética pura
 * sobre estes números (CorreiosFreteService.estimar). A forma espelha a
 * tabela oficial dos Correios: degraus de peso × faixas de distância.
 *
 * Como manter: rode `npm run calibrar:frete` (scripts/calibrar-frete-
 * correios.ts). A rotina guia a coleta MANUAL dos valores na calculadora
 * pública dos Correios (nada de scraping — meia dúzia de consultas de
 * navegador) e reescreve este arquivo. Editar à mão também vale.
 *
 * Semente atual (2026-10-26): aproximação do PAC balcão da vigência 2026
 * (reajuste IPCA de 4,2643% em 12/04/2026), arredondada PARA CIMA em reais
 * inteiros — a folga fica com quem posta no balcão, nunca a falta. A semente
 * anterior (R$ 43 para 300 g "nacional", R$ 24 dentro da mesma cidade) estava
 * irreal e a regra de distância por prefixo de CEP punha Guarujá → Londrina
 * como "nacional"; a faixa agora é por estado (utils/cepUf.ts). REVISAR a
 * cada reajuste anual (abril) e sempre que um comprovante de balcão
 * discordar.
 */

export type FaixaDistancia = 'local' | 'regional' | 'estadual' | 'nacional';

export interface TabelaPac {
    /** Data da tabela oficial (ou da calibração) que ancorou os valores. */
    vigencia: string;
    /** De onde os números vieram — aparece em logs/auditoria, não no front. */
    fonte: string;
    /** Tetos dos degraus de peso, em gramas, em ordem crescente. */
    degrausGramas: number[];
    /** R$ por degrau (mesmo comprimento de degrausGramas), por faixa. */
    valores: Record<FaixaDistancia, number[]>;
    /** R$ por kg (ou fração) acima do último degrau, por faixa. */
    adicionalPorKg: Record<FaixaDistancia, number>;
    /** Prazo estimado em dias úteis, por faixa (regional = estado vizinho). */
    prazoDias: Record<FaixaDistancia, number>;
}

export const TABELA_PAC: TabelaPac = {
    vigencia: '2026-04-12',
    fonte: 'aproximação do PAC balcão vigência 2026 (reajuste IPCA 4,2643% em 12/04/2026), por faixa real de distância (cidade / estado / estado vizinho / resto) — conferir com npm run calibrar:frete',
    degrausGramas: [300, 500, 1000, 2000, 5000, 10000],
    // Ordem de preço: local < estadual < regional (estado vizinho) < nacional.
    valores: {
        local: [13, 14, 17, 20, 30, 47],
        estadual: [17, 18, 22, 26, 41, 64],
        regional: [21, 23, 28, 33, 53, 82],
        nacional: [26, 28, 34, 41, 66, 102],
    },
    adicionalPorKg: { local: 3, estadual: 4.5, regional: 6, nacional: 7.5 },
    prazoDias: { local: 3, estadual: 5, regional: 7, nacional: 10 },
};
