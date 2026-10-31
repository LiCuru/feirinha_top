#!/usr/bin/env ts-node
/**
 * calibrar-frete-correios.ts
 *
 * Rotina de calibração da TABELA_PAC (src/services/marketplace/
 * correiosTabelaPac.ts) — a tabela local que alimenta a estimativa de frete
 * sem mandar nenhum dado para fora do servidor.
 *
 * NÃO faz scraping: quem consulta a calculadora pública dos Correios
 * (https://www.correios.com.br → Preços e Prazos) é VOCÊ, no navegador,
 * meia dúzia de consultas manuais. A rotina só organiza a coleta:
 *
 *   1. `npm run calibrar:frete -- --roteiro --origem 86000-000`
 *      imprime o roteiro de consultas (quais pares de CEP e pesos cotar) —
 *      leve para o navegador ou para o balcão da agência.
 *   2. `npm run calibrar:frete -- --origem 86000-000`
 *      modo interativo: digite os valores que a calculadora respondeu
 *      (Enter em branco mantém o valor atual da tabela — dá para calibrar
 *      uma faixa por vez). No fim, reescreve correiosTabelaPac.ts.
 *   3. `npm run build` e commit — a tabela é código, versionada com o resto.
 *
 * Regras aplicadas na gravação (mesma filosofia da estimativa):
 *   • valores arredondados PARA CIMA em reais inteiros — a folga fica com
 *     quem posta no balcão, nunca a falta;
 *   • monotonicidade por faixa: um degrau nunca fica mais barato que o
 *     anterior (erro de digitação não gera frete que cai com o peso);
 *   • adicional por kg acima do último degrau: derivado dos dois últimos
 *     degraus informados, arredondado para cima em R$ 0,10.
 *
 * Quando rodar: a cada reajuste anual dos Correios (abril) ou quando o
 * primeiro comprovante real de balcão discordar da estimativa.
 *
 * Flags: --origem <CEP>  CEP de origem das cotações (obrigatório)
 *        --roteiro       só imprime o roteiro de consultas e sai
 *        --faixa <f>     calibra só uma faixa (local|regional|estadual|nacional)
 *        --vigencia <d>  data da tabela oficial consultada (default: hoje)
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline/promises';
import { TABELA_PAC, TabelaPac, FaixaDistancia } from '../src/services/marketplace/correiosTabelaPac';
import { CorreiosFreteService, DIM_MINIMA } from '../src/services/marketplace/correiosFreteService';

const ARQUIVO_TABELA = path.join(__dirname, '..', 'src', 'services', 'marketplace', 'correiosTabelaPac.ts');

const FAIXAS: FaixaDistancia[] = ['local', 'regional', 'estadual', 'nacional'];

// Como escolher o CEP de destino de cada faixa (a regra é a MESMA da
// cotação — faixaDistancia — então o script confere e avisa se o par
// escolhido cair em outra faixa).
const DICA_DESTINO: Record<FaixaDistancia, string> = {
    local: 'mesma cidade (2 primeiros dígitos do CEP iguais) — pode ser o próprio CEP de origem',
    estadual: 'outra cidade do MESMO estado (2 primeiros dígitos diferentes) — ex.: a capital',
    regional: 'capital de um estado VIZINHO — ex.: de Londrina (PR), 01001-000 (São Paulo)',
    nacional: 'capital distante, de estado não vizinho — ex.: 70040-010 (Brasília) ou 50010-000 (Recife)',
};

function arg(nome: string): string | null {
    const i = process.argv.indexOf(`--${nome}`);
    return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}
function temFlag(nome: string): boolean {
    return process.argv.includes(`--${nome}`);
}

function fmtPeso(g: number): string {
    return g < 1000 ? `${g} g` : `${g / 1000} kg`;
}

/** "34,90" | "34.90" | "R$ 34,90" → number; null se vazio/inválido. */
function parseValor(s: string): number | null {
    const limpo = s.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.');
    // Sem vírgula/ponto o replace acima já deixou só dígitos ("34" → 34).
    const n = Number(s.includes(',') ? limpo : s.replace(/[^\d.]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : null;
}

function imprimirRoteiro(origem: string, faixas: FaixaDistancia[]): void {
    console.log('\nROTEIRO DE CONSULTAS — calculadora pública dos Correios');
    console.log('(Preços e Prazos → Encomenda PAC, formato caixa/pacote)\n');
    console.log(`Origem de todas as cotações: ${origem}`);
    console.log(`Dimensões mínimas em todas: ${DIM_MINIMA.comprimentoCm} × ${DIM_MINIMA.larguraCm} × ${DIM_MINIMA.alturaCm} cm\n`);
    for (const f of faixas) {
        console.log(`▸ Faixa ${f.toUpperCase()} — destino: ${DICA_DESTINO[f]}`);
        console.log(`  Pesos a cotar: ${TABELA_PAC.degrausGramas.map(fmtPeso).join(' · ')}`);
        console.log(`  Anote o valor do PAC de cada peso (e o prazo em dias úteis).\n`);
    }
    console.log('Com os valores em mãos, rode de novo sem --roteiro e digite-os.\n');
}

/** Reescreve correiosTabelaPac.ts com a tabela nova (o arquivo é gerado). */
function gravarTabela(t: TabelaPac): void {
    const linhaFaixa = (r: Record<FaixaDistancia, number[]>, f: FaixaDistancia) =>
        `        ${f}: [${r[f].join(', ')}],`;
    const conteudo = `/**
 * Tabela PAC balcão (varejo) — a fonte da estimativa local de frete.
 *
 * NENHUM dado sai do servidor por causa dela: a cotação é aritmética pura
 * sobre estes números (CorreiosFreteService.estimar). A forma espelha a
 * tabela oficial dos Correios: degraus de peso × faixas de distância.
 *
 * Como manter: rode \`npm run calibrar:frete\` (scripts/calibrar-frete-
 * correios.ts). A rotina guia a coleta MANUAL dos valores na calculadora
 * pública dos Correios (nada de scraping — meia dúzia de consultas de
 * navegador) e reescreve este arquivo. Editar à mão também vale.
 *
 * Valores arredondados PARA CIMA — a folga fica com quem posta no balcão,
 * nunca a falta. REVISAR a cada reajuste anual (abril).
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
    /** Prazo estimado em dias úteis, por faixa. */
    prazoDias: Record<FaixaDistancia, number>;
}

export const TABELA_PAC: TabelaPac = {
    vigencia: '${t.vigencia}',
    fonte: '${t.fonte.replace(/'/g, "\\'")}',
    degrausGramas: [${t.degrausGramas.join(', ')}],
    valores: {
${FAIXAS.map((f) => linhaFaixa(t.valores, f)).join('\n')}
    },
    adicionalPorKg: { local: ${t.adicionalPorKg.local}, regional: ${t.adicionalPorKg.regional}, estadual: ${t.adicionalPorKg.estadual}, nacional: ${t.adicionalPorKg.nacional} },
    prazoDias: { local: ${t.prazoDias.local}, regional: ${t.prazoDias.regional}, estadual: ${t.prazoDias.estadual}, nacional: ${t.prazoDias.nacional} },
};
`;
    fs.writeFileSync(ARQUIVO_TABELA, conteudo, 'utf8');
}

async function main(): Promise<void> {
    const origem = arg('origem');
    if (!origem || origem.replace(/\D/g, '').length !== 8) {
        console.error('Uso: npm run calibrar:frete -- --origem 86000-000 [--roteiro] [--faixa nacional] [--vigencia 2026-04-12]');
        process.exit(1);
    }
    const faixaSo = arg('faixa') as FaixaDistancia | null;
    if (faixaSo && !FAIXAS.includes(faixaSo)) {
        console.error(`--faixa deve ser uma de: ${FAIXAS.join(', ')}`);
        process.exit(1);
    }
    const faixas = faixaSo ? [faixaSo] : FAIXAS;

    if (temFlag('roteiro')) {
        imprimirRoteiro(origem, faixas);
        return;
    }

    // Cópia funda da tabela atual — Enter em branco mantém o que já existe.
    const nova: TabelaPac = JSON.parse(JSON.stringify(TABELA_PAC));
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

    console.log('\nCalibração da tabela PAC — Enter em branco mantém o valor atual.');
    console.log(`Origem: ${origem} · degraus: ${nova.degrausGramas.map(fmtPeso).join(' · ')}\n`);

    for (const faixa of faixas) {
        console.log(`── Faixa ${faixa.toUpperCase()} (${DICA_DESTINO[faixa]}) ──`);
        const cepDest = (await rl.question('  CEP de destino usado na calculadora (Enter = pular conferência): ')).trim();
        if (cepDest) {
            const calc = CorreiosFreteService.faixaDistancia(origem, cepDest);
            if (calc !== faixa) {
                console.log(`  ⚠ ${origem} → ${cepDest} cai na faixa "${calc}" pela regra da cotação, não "${faixa}".`);
                console.log('    Os valores digitados abaixo valem para a faixa desta seção mesmo assim — confira o par.');
            }
        }
        for (let d = 0; d < nova.degrausGramas.length; d++) {
            const atual = nova.valores[faixa][d];
            const resp = await rl.question(`  PAC ${fmtPeso(nova.degrausGramas[d])} [atual R$ ${atual}]: `);
            const v = parseValor(resp.trim());
            if (v !== null) nova.valores[faixa][d] = Math.ceil(v); // para cima, reais inteiros
        }
        // Monotonicidade: degrau nunca mais barato que o anterior.
        for (let d = 1; d < nova.valores[faixa].length; d++) {
            if (nova.valores[faixa][d] < nova.valores[faixa][d - 1]) {
                console.log(`  ⚠ ${fmtPeso(nova.degrausGramas[d])} mais barato que o degrau anterior — elevado para R$ ${nova.valores[faixa][d - 1]}.`);
                nova.valores[faixa][d] = nova.valores[faixa][d - 1];
            }
        }
        // Adicional por kg acima do último degrau: inclinação dos dois
        // últimos degraus, para cima em R$ 0,10.
        const n = nova.valores[faixa].length;
        const kgEntreUltimos = (nova.degrausGramas[n - 1] - nova.degrausGramas[n - 2]) / 1000;
        const derivado = Math.ceil(((nova.valores[faixa][n - 1] - nova.valores[faixa][n - 2]) / kgEntreUltimos) * 10) / 10;
        if (derivado > 0 && derivado !== nova.adicionalPorKg[faixa]) {
            console.log(`  Adicional/kg acima de ${fmtPeso(nova.degrausGramas[n - 1])}: R$ ${nova.adicionalPorKg[faixa]} → R$ ${derivado} (derivado dos dois últimos degraus).`);
            nova.adicionalPorKg[faixa] = derivado;
        }
        const prazoResp = (await rl.question(`  Prazo em dias úteis [atual ${nova.prazoDias[faixa]}]: `)).trim();
        const prazo = Number(prazoResp);
        if (prazoResp && Number.isInteger(prazo) && prazo > 0) nova.prazoDias[faixa] = prazo;
        console.log('');
    }
    rl.close();

    nova.vigencia = arg('vigencia') ?? new Date().toISOString().slice(0, 10);
    nova.fonte = `calculadora pública dos Correios, origem ${origem} (coleta manual via calibrar:frete)`;

    gravarTabela(nova);
    console.log(`Tabela gravada em ${path.relative(process.cwd(), ARQUIVO_TABELA)}.`);
    console.log('Agora: npm run build  (a tabela é código compilado) e commit.');
}

void main();
