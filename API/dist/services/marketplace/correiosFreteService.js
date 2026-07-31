"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CorreiosFreteService = exports.PESO_DEFAULT_GRAMAS = exports.DIM_MINIMA = void 0;
const axios_1 = __importDefault(require("axios"));
/**
 * Cotação de frete dos Correios — **env-gated seam** (mesmo padrão dos geo
 * services e do EfiPixService).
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
exports.DIM_MINIMA = { alturaCm: 2, larguraCm: 11, comprimentoCm: 16 };
exports.PESO_DEFAULT_GRAMAS = 500;
let cachedToken = null;
function soDigitos(cep) {
    return (cep ?? '').replace(/\D/g, '');
}
class CorreiosFreteService {
    static isConfigured() {
        return Boolean(process.env.CORREIOS_USUARIO &&
            process.env.CORREIOS_CODIGO_ACESSO &&
            process.env.CORREIOS_CONTRATO);
    }
    /** Token CWS (POST /token/v1/autentica/contrato), cacheado até ~60s antes de expirar. */
    static async getToken() {
        if (cachedToken && cachedToken.expiresAt > Date.now())
            return cachedToken.value;
        const basic = Buffer.from(`${process.env.CORREIOS_USUARIO}:${process.env.CORREIOS_CODIGO_ACESSO}`).toString('base64');
        const { data } = await axios_1.default.post(`${CWS_BASE}/token/v1/autentica/contrato`, { numero: process.env.CORREIOS_CONTRATO }, { headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' }, timeout: 15000 });
        const token = data?.token;
        if (!token)
            throw new Error('Correios não retornou token');
        // expiraEm é um ISO; na dúvida, 50 min.
        const expiresAt = data?.expiraEm ? new Date(data.expiraEm).getTime() - 60000 : Date.now() + 50 * 60000;
        cachedToken = { value: token, expiresAt };
        return token;
    }
    /**
     * Cota o frete origem→destino. API real quando configurada; senão (ou em
     * erro) a estimativa local. Nunca lança — o checkout não pode cair por
     * causa de cotação.
     */
    static async cotar(input) {
        const clamped = {
            cepOrigem: soDigitos(input.cepOrigem),
            cepDestino: soDigitos(input.cepDestino),
            pesoGramas: Math.max(input.pesoGramas || exports.PESO_DEFAULT_GRAMAS, 1),
            alturaCm: Math.max(input.alturaCm || 0, exports.DIM_MINIMA.alturaCm),
            larguraCm: Math.max(input.larguraCm || 0, exports.DIM_MINIMA.larguraCm),
            comprimentoCm: Math.max(input.comprimentoCm || 0, exports.DIM_MINIMA.comprimentoCm),
        };
        if (this.isConfigured()) {
            try {
                return await this.cotarCws(clamped);
            }
            catch (e) {
                console.error('CorreiosFreteService: falha na API CWS; usando estimativa', e);
            }
        }
        return this.estimar(clamped);
    }
    /** Cotação real: GET /preco/v1/nacional/:servico + GET /prazo/v1/nacional/:servico. */
    static async cotarCws(i) {
        const token = await this.getToken();
        const headers = { Authorization: `Bearer ${token}` };
        const [preco, prazo] = await Promise.all([
            axios_1.default.get(`${CWS_BASE}/preco/v1/nacional/${SERVICO_PAC}`, {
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
            axios_1.default.get(`${CWS_BASE}/prazo/v1/nacional/${SERVICO_PAC}`, {
                headers,
                timeout: 15000,
                params: { cepOrigem: i.cepOrigem, cepDestino: i.cepDestino },
            }),
        ]);
        // pcFinal vem como string "27,80".
        const valorStr = String(preco.data?.pcFinal ?? preco.data?.pcFinalNota ?? '');
        const valor = Number(valorStr.replace(/\./g, '').replace(',', '.'));
        if (!Number.isFinite(valor) || valor <= 0)
            throw new Error(`Preço inválido dos Correios: ${valorStr}`);
        const prazoDias = Number(prazo.data?.prazoEntrega ?? NaN);
        return {
            valor: Math.round(valor * 100) / 100,
            prazo_dias: Number.isFinite(prazoDias) ? prazoDias : null,
            servico: 'PAC',
            estimado: false,
        };
    }
    /**
     * Estimativa sem contrato: faixa de distância pelo prefixo do CEP
     * (5 dígitos iguais ≈ mesma cidade; 3 ≈ mesma região; 1 ≈ mesmo "anel"
     * postal; senão nacional) × faixa de peso. Valores ancorados na tabela
     * PAC balcão de 2026 — grosseiros de propósito: é um teto de expectativa
     * pro comprador, o valor real só existe com contrato.
     */
    static estimar(i) {
        const o = i.cepOrigem.padEnd(5, '0').slice(0, 5);
        const d = i.cepDestino.padEnd(5, '0').slice(0, 5);
        let faixa; // 0 local, 1 regional, 2 estadual, 3 nacional
        if (o === d)
            faixa = 0;
        else if (o.slice(0, 3) === d.slice(0, 3))
            faixa = 1;
        else if (o[0] === d[0])
            faixa = 2;
        else
            faixa = 3;
        const kg = Math.max(i.pesoGramas, 1) / 1000;
        // [base R$, R$/kg adicional acima de 1 kg, prazo dias úteis]
        const TABELA = {
            0: [16, 2.0, 3],
            1: [21, 3.0, 5],
            2: [27, 4.5, 8],
            3: [38, 6.5, 12],
        };
        const [base, porKg, prazo] = TABELA[faixa];
        const valor = base + Math.max(0, kg - 1) * porKg;
        return {
            valor: Math.round(valor * 100) / 100,
            prazo_dias: prazo,
            servico: 'estimado',
            estimado: true,
        };
    }
}
exports.CorreiosFreteService = CorreiosFreteService;
//# sourceMappingURL=correiosFreteService.js.map