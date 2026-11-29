import axios from 'axios';
import { TABELA_PAC, FaixaDistancia } from './correiosTabelaPac';
import { ufDoCep, ufsVizinhas } from '../../utils/cepUf';

/**
 * Cotação de frete dos Correios — **env-gated seam** (mesmo padrão dos geo
 * services).
 *
 * O webservice público antigo (CalcPrecoPrazo.aspx) foi DESLIGADO pelos
 * Correios; a API oficial atual (CWS, api.correios.com.br) exige contrato com
 * os Correios + código de acesso. Por isso:
 *
 *   - Com credenciais (CORREIOS_USUARIO + CORREIOS_CODIGO_ACESSO +
 *     CORREIOS_CONTRATO): cota PAC de contrato (03298) via /preco/v1 e
 *     /prazo/v1, token cacheado.
 *   - Sem credenciais: **estimativa determinística** por faixa de distância
 *     (comparação de prefixo de CEP) × faixa de peso, claramente marcada com
 *     `estimado: true` e `servico: 'estimado'` — o app roda em sandbox e o
 *     comprador vê "frete estimado". Alternativa sem contrato: agregadores
 *     (Melhor Envio, SuperFrete) — trocar aqui dentro se for o caso.
 *
 * Falha de rede na API real também cai para a estimativa: cotação nunca
 * derruba o checkout.
 */

const CWS_BASE = 'https://api.correios.com.br';
/** PAC contrato. (SEDEX contrato = 03220 — não usado no MVP.) */
const SERVICO_PAC = '03298';

/** Mínimos de embalagem dos Correios (pacote/caixa). */
export const DIM_MINIMA = { alturaCm: 2, larguraCm: 11, comprimentoCm: 16 };
export const PESO_DEFAULT_GRAMAS = 500;

export interface CotacaoFrete {
    valor: number;
    prazo_dias: number | null;
    servico: string;
    estimado: boolean;
    /** Só na cotação pelo Melhor Envio: o serviço busca no endereço de quem vende. */
    coleta?: boolean;
    /** Só na cotação pelo Melhor Envio: id do serviço (vai para a compra da etiqueta). */
    me_servico_id?: number;
}

export interface CotacaoInput {
    cepOrigem: string;
    cepDestino: string;
    pesoGramas: number;
    alturaCm: number;
    larguraCm: number;
    comprimentoCm: number;
}

let cachedToken: { value: string; expiresAt: number } | null = null;

function soDigitos(cep: string): string {
    return (cep ?? '').replace(/\D/g, '');
}

export class CorreiosFreteService {
    static isConfigured(): boolean {
        return Boolean(
            process.env.CORREIOS_USUARIO &&
                process.env.CORREIOS_CODIGO_ACESSO &&
                process.env.CORREIOS_CONTRATO,
        );
    }

    /** Token CWS (POST /token/v1/autentica/contrato), cacheado até ~60s antes de expirar. */
    private static async getToken(): Promise<string> {
        if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value;
        const basic = Buffer.from(
            `${process.env.CORREIOS_USUARIO}:${process.env.CORREIOS_CODIGO_ACESSO}`,
        ).toString('base64');
        const { data } = await axios.post(
            `${CWS_BASE}/token/v1/autentica/contrato`,
            { numero: process.env.CORREIOS_CONTRATO },
            { headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' }, timeout: 15000 },
        );
        const token = data?.token as string | undefined;
        if (!token) throw new Error('Correios não retornou token');
        // expiraEm é um ISO; na dúvida, 50 min.
        const expiresAt = data?.expiraEm ? new Date(data.expiraEm).getTime() - 60_000 : Date.now() + 50 * 60_000;
        cachedToken = { value: token, expiresAt };
        return token;
    }

    /**
     * Margem de segurança sobre a cotação (FRETE_CORREIOS_MARGEM_PCT, ex.:
     * 10 = +10%). Default 0 — a estimativa já é conservadora por construção
     * (tabela arredondada para cima); o botão existe para quando um
     * comprovante real de balcão mostrar que ela ficou curta, ou para cobrir
     * diferenças de pesagem na era do contrato — ajuste por config, sem
     * deploy. Sempre arredonda para cima em reais inteiros.
     */
    private static aplicarMargem(c: CotacaoFrete): CotacaoFrete {
        const pct = Number(process.env.FRETE_CORREIOS_MARGEM_PCT ?? 0);
        if (!Number.isFinite(pct) || pct <= 0) return c;
        return { ...c, valor: Math.ceil(c.valor * (1 + pct / 100)) };
    }

    /**
     * Cota o frete origem→destino. API real quando configurada; senão (ou em
     * erro) a estimativa local. Nunca lança — o checkout não pode cair por
     * causa de cotação.
     */
    static async cotar(input: CotacaoInput): Promise<CotacaoFrete> {
        const clamped: CotacaoInput = {
            cepOrigem: soDigitos(input.cepOrigem),
            cepDestino: soDigitos(input.cepDestino),
            pesoGramas: Math.max(input.pesoGramas || PESO_DEFAULT_GRAMAS, 1),
            alturaCm: Math.max(input.alturaCm || 0, DIM_MINIMA.alturaCm),
            larguraCm: Math.max(input.larguraCm || 0, DIM_MINIMA.larguraCm),
            comprimentoCm: Math.max(input.comprimentoCm || 0, DIM_MINIMA.comprimentoCm),
        };
        if (this.isConfigured()) {
            try {
                return this.aplicarMargem(await this.cotarCws(clamped));
            } catch (e) {
                console.error('CorreiosFreteService: falha na API CWS; usando estimativa', e);
            }
        }
        return this.aplicarMargem(this.estimar(clamped));
    }

    /** Cotação real: GET /preco/v1/nacional/:servico + GET /prazo/v1/nacional/:servico. */
    private static async cotarCws(i: CotacaoInput): Promise<CotacaoFrete> {
        const token = await this.getToken();
        const headers = { Authorization: `Bearer ${token}` };
        const [preco, prazo] = await Promise.all([
            axios.get(`${CWS_BASE}/preco/v1/nacional/${SERVICO_PAC}`, {
                headers,
                timeout: 15000,
                params: {
                    cepOrigem: i.cepOrigem,
                    cepDestino: i.cepDestino,
                    psObjeto: i.pesoGramas,
                    tpObjeto: 2, // pacote/caixa
                    altura: i.alturaCm,
                    largura: i.larguraCm,
                    comprimento: i.comprimentoCm,
                },
            }),
            axios.get(`${CWS_BASE}/prazo/v1/nacional/${SERVICO_PAC}`, {
                headers,
                timeout: 15000,
                params: { cepOrigem: i.cepOrigem, cepDestino: i.cepDestino },
            }),
        ]);
        // pcFinal vem como string "27,80".
        const valorStr = String(preco.data?.pcFinal ?? preco.data?.pcFinalNota ?? '');
        const valor = Number(valorStr.replace(/\./g, '').replace(',', '.'));
        if (!Number.isFinite(valor) || valor <= 0) throw new Error(`Preço inválido dos Correios: ${valorStr}`);
        const prazoDias = Number(prazo.data?.prazoEntrega ?? NaN);
        return {
            valor: Math.round(valor * 100) / 100,
            prazo_dias: Number.isFinite(prazoDias) ? prazoDias : null,
            servico: 'PAC',
            estimado: false,
        };
    }

    /**
     * Faixa de distância (2026-10-26, por estado): mesma cidade/região postal
     * (2 primeiros dígitos do CEP iguais) = `local`; mesmo estado =
     * `estadual`; estado vizinho = `regional`; resto = `nacional`. É a
     * aproximação local do zoneamento tarifário dos Correios (cujo mapa
     * CEP→zona real só é distribuído a clientes de contrato). A regra antiga,
     * por prefixo de CEP, punha São Paulo → Campinas e Guarujá → Londrina em
     * "nacional" e cobrava a mesma cidade como "regional". Compartilhada com
     * scripts/calibrar-frete-correios.ts — a calibração precisa classificar
     * os pares de CEP com a MESMA regra da cotação.
     */
    static faixaDistancia(cepOrigem: string, cepDestino: string): FaixaDistancia {
        const o = soDigitos(cepOrigem).padEnd(5, '0').slice(0, 5);
        const d = soDigitos(cepDestino).padEnd(5, '0').slice(0, 5);
        if (o.slice(0, 2) === d.slice(0, 2)) return 'local';
        const ufO = ufDoCep(o);
        const ufD = ufDoCep(d);
        if (!ufO || !ufD) return 'nacional';
        if (ufO === ufD) return 'estadual';
        if (ufsVizinhas(ufO, ufD)) return 'regional';
        return 'nacional';
    }

    /**
     * Estimativa sem contrato: lookup puro na TABELA_PAC (degraus de peso ×
     * faixa de distância — mesma forma da tabela oficial de balcão). Nada
     * sai do servidor: é aritmética local.
     *
     * IMPORTANTE — este valor aproxima o PAC BALCÃO (varejo), não o de
     * contrato: no fluxo do MVP quem posta é o vendedor, pagando preço de
     * balcão na agência com o frete que veio no Pix da compra. Errar para
     * baixo tira dinheiro do bolso de quem posta, então:
     *
     *   • os valores da tabela vêm de calibração manual contra a calculadora
     *     pública / tabela oficial — `npm run calibrar:frete` guia a coleta
     *     e reescreve correiosTabelaPac.ts (revisar a cada reajuste de abril);
     *   • o resultado arredonda PARA CIMA em reais inteiros (Math.ceil): a
     *     folga fica com o vendedor, nunca a falta.
     */
    static estimar(i: CotacaoInput): CotacaoFrete {
        const faixa = this.faixaDistancia(i.cepOrigem, i.cepDestino);
        const t = TABELA_PAC;
        const g = Math.max(i.pesoGramas, 1);
        const idx = t.degrausGramas.findIndex((teto) => g <= teto);
        let valor: number;
        if (idx >= 0) {
            valor = t.valores[faixa][idx];
        } else {
            // Acima do último degrau: último valor + adicional por kg (ou
            // fração) excedente — mesmo desenho da tabela oficial.
            const ultimo = t.degrausGramas.length - 1;
            const kgExtra = Math.ceil((g - t.degrausGramas[ultimo]) / 1000);
            valor = t.valores[faixa][ultimo] + kgExtra * t.adicionalPorKg[faixa];
        }
        return {
            valor: Math.ceil(valor),
            prazo_dias: t.prazoDias[faixa],
            servico: 'estimado',
            estimado: true,
        };
    }
}
