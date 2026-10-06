"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EfiPixService = void 0;
const fs_1 = require("fs");
const https = __importStar(require("https"));
const crypto_1 = require("crypto");
const axios_1 = __importDefault(require("axios"));
const errorHandler_1 = require("../../middleware/errorHandler");
/**
 * EFI / Efí (ex-Gerencianet) PIX integration — immediate charges (cob).
 *
 * This is an **env-gated seam** (same pattern as the geo services): the real
 * Efí API is called only when the EFI_* env vars are present. Without them the
 * service reports `isConfigured() === false` and the order endpoints return a
 * clear 503 instead of crashing — so the marketplace MVP runs end-to-end in dev
 * without payment credentials.
 *
 * Required env to go live:
 *   EFI_CLIENT_ID        — OAuth client id (PIX app)
 *   EFI_CLIENT_SECRET    — OAuth client secret
 *   EFI_CERT_PATH        — path to the Efí client certificate (.p12/.pfx or .pem)
 *   EFI_CERT_PASSPHRASE  — passphrase for the .p12 (optional)
 *   EFI_PIX_KEY          — the receiving PIX key (chave) charges are credited to
 *   EFI_SANDBOX          — 'true' to hit homologação (pix-h), else production
 *
 * Efí PIX uses mutual TLS: every request carries the client certificate. We do
 * that with a Node https.Agent on the axios instance.
 */
const SANDBOX_BASE = 'https://pix-h.api.efipay.com.br';
const PROD_BASE = 'https://pix.api.efipay.com.br';
let cachedToken = null;
let cachedAgent = null;
class EfiPixService {
    /**
     * Modo SIMULADO (`EFI_FAKE=true`): gera cobranças Pix falsas, sem rede e
     * sem credenciais, para clicar o fluxo de compra inteiro em dev. O QR é um
     * BR Code sintético — nenhum banco o reconhece. A confirmação vem do
     * endpoint de simulação (POST /auth/dev/pagamento/:txid/pagar), que passa
     * pelo MESMO caminho do webhook real.
     *
     * Bloqueado em produção E em staging: os dois ignoram o flag, para nunca
     * existir um "pagar de graça" num ambiente exposto à internet (o piloto
     * roda com NODE_ENV=staging, que o resto da API já trata como produção).
     */
    static isFake() {
        const exposto = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
        return process.env.EFI_FAKE === 'true' && !exposto;
    }
    /** Formato do txid da Efí/BACEN ([a-zA-Z0-9]{26,35}) — o que entra numa URL da Efí. */
    static isTxidValido(txid) {
        return typeof txid === 'string' && /^[a-zA-Z0-9]{26,35}$/.test(txid);
    }
    /** True only when every credential needed to talk to Efí is present. */
    static isConfigured() {
        if (this.isFake())
            return true;
        return Boolean(process.env.EFI_CLIENT_ID &&
            process.env.EFI_CLIENT_SECRET &&
            process.env.EFI_CERT_PATH &&
            process.env.EFI_PIX_KEY);
    }
    static baseUrl() {
        return process.env.EFI_SANDBOX === 'true' ? SANDBOX_BASE : PROD_BASE;
    }
    /** mTLS agent built from the Efí client certificate (.p12/.pfx or .pem). */
    static agent() {
        if (cachedAgent)
            return cachedAgent;
        const certPath = process.env.EFI_CERT_PATH;
        if (!(0, fs_1.existsSync)(certPath)) {
            throw new errorHandler_1.AppError(503, `Certificado Efí não encontrado em ${certPath}`, 'EFI_CERT_MISSING');
        }
        const cert = (0, fs_1.readFileSync)(certPath);
        const isPem = /\.pem$/i.test(certPath);
        cachedAgent = new https.Agent(isPem
            ? { cert, key: cert, keepAlive: true }
            : { pfx: cert, passphrase: process.env.EFI_CERT_PASSPHRASE ?? '', keepAlive: true });
        return cachedAgent;
    }
    /** OAuth2 client-credentials token, cached until ~60s before it expires. */
    static async getToken() {
        if (cachedToken && cachedToken.expiresAt > Date.now())
            return cachedToken.value;
        const basic = Buffer.from(`${process.env.EFI_CLIENT_ID}:${process.env.EFI_CLIENT_SECRET}`).toString('base64');
        const { data } = await axios_1.default.post(`${this.baseUrl()}/oauth/token`, { grant_type: 'client_credentials' }, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
            timeout: 15000,
        });
        const token = data?.access_token;
        if (!token)
            throw new errorHandler_1.AppError(502, 'Efí não retornou access_token', 'EFI_AUTH_FAILED');
        cachedToken = {
            value: token,
            expiresAt: Date.now() + Math.max(0, (Number(data.expires_in ?? 3600) - 60)) * 1000,
        };
        return token;
    }
    /** A fresh txid: 32 hex chars (matches Efí's [A-Za-z0-9]{26,35}). */
    static newTxid() {
        return (0, crypto_1.randomUUID)().replace(/-/g, '');
    }
    /**
     * Create an immediate PIX charge (cob) for `valorCentavos` and return its
     * copia-e-cola + QR image. Throws an AppError (503/502) when unconfigured or
     * when Efí rejects the request — callers surface this to the buyer.
     */
    static async createCharge(args) {
        if (!this.isConfigured()) {
            throw new errorHandler_1.AppError(503, 'Pagamento PIX (Efí) não configurado no servidor', 'EFI_NOT_CONFIGURED');
        }
        const txid = args.txid ?? this.newTxid();
        const expiracaoSegundos = args.expiracaoSegundos ?? 3600;
        const valor = (args.valorCentavos / 100).toFixed(2);
        // Modo simulado: devolve um BR Code sintético (mesmo formato geral do
        // Pix copia-e-cola, com o txid embutido) sem tocar a rede.
        if (this.isFake()) {
            const pixCopiaCola = `00020126FAKE-SANDBOX-FEIRINHA` +
                `52040000530398654${valor.length.toString().padStart(2, '0')}${valor}` +
                `5802BR5913Feirinha Dev6008LONDRINA62${txid.length.toString().padStart(2, '0')}${txid}6304FAKE`;
            return { txid, locId: null, pixCopiaCola, qrcodeImagem: null, expiracaoSegundos };
        }
        const token = await this.getToken();
        const cob = await axios_1.default.put(`${this.baseUrl()}/v2/cob/${txid}`, {
            calendario: { expiracao: expiracaoSegundos },
            valor: { original: valor },
            chave: process.env.EFI_PIX_KEY,
            solicitacaoPagador: args.descricao?.slice(0, 140) || 'Compra na Feirinha da Esquina',
        }, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            timeout: 15000,
        });
        const locId = cob.data?.loc?.id ?? null;
        let pixCopiaCola = cob.data?.pixCopiaECola ?? '';
        let qrcodeImagem = null;
        // Older API responses omit pixCopiaECola on the cob; fetch the QR from loc.
        if (locId != null) {
            try {
                const qr = await axios_1.default.get(`${this.baseUrl()}/v2/loc/${locId}/qrcode`, {
                    httpsAgent: this.agent(),
                    headers: { Authorization: `Bearer ${token}` },
                    timeout: 15000,
                });
                pixCopiaCola = pixCopiaCola || qr.data?.qrcode || '';
                qrcodeImagem = qr.data?.imagemQrcode ?? null;
            }
            catch {
                /* QR image is best-effort; copia-e-cola from the cob still works. */
            }
        }
        if (!pixCopiaCola) {
            throw new errorHandler_1.AppError(502, 'Efí não retornou o código PIX (copia e cola)', 'EFI_NO_BRCODE');
        }
        return { txid, locId, pixCopiaCola, qrcodeImagem, expiracaoSegundos };
    }
    /**
     * Confirm a charge was actually paid by reading it back from Efí. Used by the
     * webhook handler (never trust the webhook body alone). Returns true when the
     * cob status is CONCLUIDA.
     */
    static async isCharguePaid(txid) {
        // No modo simulado a confirmação vem do endpoint de simulação, que já
        // é a fonte da verdade — o read-back sempre confirma.
        if (this.isFake())
            return true;
        if (!this.isConfigured())
            return false;
        // O txid vem do corpo do webhook (não autenticado): só vai para a URL
        // da Efí se tiver o formato de um txid.
        if (!this.isTxidValido(txid))
            return false;
        const token = await this.getToken();
        const { data } = await axios_1.default.get(`${this.baseUrl()}/v2/cob/${txid}`, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000,
        });
        return data?.status === 'CONCLUIDA';
    }
    /** A fresh devolução (refund) id: 32 hex chars (Efí's [A-Za-z0-9]{1,35}). */
    static newRefundId() {
        return (0, crypto_1.randomUUID)().replace(/-/g, '');
    }
    // ── Split de pagamento (PSP-level) ─────────────────────────────────────────
    //
    // Efí's payment split runs INSIDE the PSP: the charge settles already
    // divided between Efí accounts (max 20 favorecidos, never your own
    // account — the platform's share is `minhaParte`). That means it only
    // works when every favorecido has an Efí account (usuario.efi_conta /
    // grupo.efi_conta). When they don't, CompraService falls back to the
    // ledger split (amounts recorded in pagamento_pix.splits, paid out
    // manually) — the sale is never blocked by a missing conta.
    /** PSP-level split is opt-in on top of the base Efí config. Nunca no modo
     *  simulado — sem Efí de verdade não há contas para dividir; a divisão
     *  continua registrada no ledger (pagamento_pix.splits). */
    static isSplitEnabled() {
        if (this.isFake())
            return false;
        return this.isConfigured() && process.env.EFI_SPLIT_ENABLED === 'true';
    }
    /**
     * Create a reusable split configuration (`POST /v2/gn/split/config`).
     * `minhaParte` (the platform's share) is 100 − Σ repasses, computed here so
     * callers only describe the repasses. Returns the config id to be attached
     * to charges via `attachSplitToCob`.
     */
    static async createSplitConfig(descricao, repasses) {
        if (!this.isSplitEnabled()) {
            throw new errorHandler_1.AppError(503, 'Split de pagamento Efí não habilitado no servidor', 'EFI_SPLIT_DISABLED');
        }
        if (repasses.length === 0 || repasses.length > 19) {
            throw new errorHandler_1.AppError(400, 'Split exige entre 1 e 19 repasses', 'EFI_SPLIT_REPASSES');
        }
        const somaRepasses = repasses.reduce((s, r) => s + r.percent, 0);
        const minhaParte = Math.round((100 - somaRepasses) * 100) / 100;
        if (minhaParte < 0) {
            throw new errorHandler_1.AppError(400, 'Repasses do split somam mais de 100%', 'EFI_SPLIT_PCT');
        }
        const token = await this.getToken();
        const { data } = await axios_1.default.post(`${this.baseUrl()}/v2/gn/split/config`, {
            descricao: descricao.slice(0, 80),
            lancamento: { imediato: true },
            split: {
                // A tarifa da cobrança fica com a conta da plataforma.
                divisaoTarifa: 'assumir_total',
                minhaParte: { tipo: 'porcentagem', valor: minhaParte.toFixed(2) },
                repasses: repasses.map((r) => ({
                    tipo: 'porcentagem',
                    valor: r.percent.toFixed(2),
                    favorecido: r.favorecido,
                })),
            },
        }, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            timeout: 15000,
        });
        const id = data?.id;
        if (!id)
            throw new errorHandler_1.AppError(502, 'Efí não retornou o id da configuração de split', 'EFI_SPLIT_NO_ID');
        return id;
    }
    /** Link a split config to an immediate charge (`PUT /v2/gn/split/cob/:txid/vinculo/:id`). */
    static async attachSplitToCob(txid, splitConfigId) {
        if (!this.isSplitEnabled()) {
            throw new errorHandler_1.AppError(503, 'Split de pagamento Efí não habilitado no servidor', 'EFI_SPLIT_DISABLED');
        }
        const token = await this.getToken();
        await axios_1.default.put(`${this.baseUrl()}/v2/gn/split/cob/${txid}/vinculo/${splitConfigId}`, undefined, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000,
        });
    }
    // ── Envio Pix (repasses automatizados) ─────────────────────────────────────
    /**
     * O Envio Pix (pagar alguém a partir do saldo da conta Efí) é um escopo à
     * parte (`pix.send`), habilitado na aplicação junto com EFI_ENVIO_ENABLED.
     * No modo simulado o envio "funciona" sem rede — o painel /financeiro fica
     * clicável em dev.
     */
    static isEnvioEnabled() {
        if (this.isFake())
            return true;
        return this.isConfigured() && process.env.EFI_ENVIO_ENABLED === 'true';
    }
    /**
     * Envia um Pix do saldo da conta (Efí `PUT /v2/gn/pix/:idEnvio`) para a
     * chave do favorecido. `idEnvio` é o idempotency key — reenviar com o
     * mesmo id não paga duas vezes. Retorna o endToEndId.
     */
    static async enviarPix(args) {
        if (this.isFake()) {
            return { e2e_id: `E2E-FAKE-ENVIO-${args.idEnvio.slice(0, 20)}` };
        }
        if (!this.isEnvioEnabled()) {
            throw new errorHandler_1.AppError(503, 'Envio Pix (Efí) não habilitado no servidor', 'EFI_ENVIO_DISABLED');
        }
        const token = await this.getToken();
        const { data } = await axios_1.default.put(`${this.baseUrl()}/v2/gn/pix/${args.idEnvio}`, {
            valor: args.valorReais.toFixed(2),
            pagador: { chave: process.env.EFI_PIX_KEY, infoPagador: args.descricao?.slice(0, 140) ?? 'Repasse Feirinha' },
            favorecido: { chave: args.chaveFavorecido },
        }, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            timeout: 15000,
        });
        const e2e = data?.e2eId ?? data?.endToEndId;
        if (!e2e)
            throw new errorHandler_1.AppError(502, 'Efí não retornou o endToEndId do envio', 'EFI_ENVIO_NO_E2E');
        return { e2e_id: e2e };
    }
    // ── Webhook (Phase 10) ─────────────────────────────────────────────────────
    /**
     * Authorize an inbound webhook request. The real safety is the per-txid
     * read-back in CompraService.handleWebhook; this is defense-in-depth:
     *   - EFI_WEBHOOK_SECRET set → the request must carry the matching secret
     *     (header/query), which we put in the registered webhook URL so only
     *     Efí knows it.
     *   - unset → accepted ONLY in the simulated mode or under test. With real
     *     credentials an open webhook lets anyone make this server fire
     *     authenticated calls at Efí (one per txid in the body), so the secret
     *     is mandatory there.
     */
    static isWebhookAuthorized(provided) {
        const secret = process.env.EFI_WEBHOOK_SECRET;
        if (!secret)
            return this.isFake() || process.env.NODE_ENV === 'test';
        if (typeof provided !== 'string')
            return false;
        const a = Buffer.from(provided);
        const b = Buffer.from(secret);
        return a.length === b.length && (0, crypto_1.timingSafeEqual)(a, b);
    }
    /**
     * Register the PIX webhook URL on the receiving key (Efí
     * `PUT /v2/webhook/:chave`). `x-skip-mtls-checking` lets Efí POST to a URL
     * behind a TLS-terminating proxy (then secure via the URL secret instead).
     * Env-gated — needs EFI_* + a public HTTPS `webhookUrl`.
     */
    static async registerWebhook(webhookUrl) {
        if (!this.isConfigured()) {
            throw new errorHandler_1.AppError(503, 'Pagamento PIX (Efí) não configurado no servidor', 'EFI_NOT_CONFIGURED');
        }
        const chave = process.env.EFI_PIX_KEY;
        const token = await this.getToken();
        const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
        if (process.env.EFI_WEBHOOK_SKIP_MTLS === 'true')
            headers['x-skip-mtls-checking'] = 'true';
        const { data } = await axios_1.default.put(`${this.baseUrl()}/v2/webhook/${encodeURIComponent(chave)}`, { webhookUrl }, { httpsAgent: this.agent(), headers, timeout: 15000 });
        return { webhookUrl: data?.webhookUrl ?? webhookUrl };
    }
    /** Read the currently registered webhook for the receiving key. */
    static async getWebhook() {
        if (!this.isConfigured()) {
            throw new errorHandler_1.AppError(503, 'Pagamento PIX (Efí) não configurado no servidor', 'EFI_NOT_CONFIGURED');
        }
        const chave = process.env.EFI_PIX_KEY;
        const token = await this.getToken();
        const { data } = await axios_1.default.get(`${this.baseUrl()}/v2/webhook/${encodeURIComponent(chave)}`, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000,
        });
        return data;
    }
    /**
     * Refund a settled PIX (devolução) by its end-to-end id. Efí:
     * PUT /v2/pix/:e2eId/devolucao/:refundId { valor }. Throws 503 when
     * unconfigured. Returns the refund id + status.
     */
    static async refund(e2eId, refundId, valorReais) {
        if (this.isFake())
            return { id: refundId, status: 'DEVOLVIDO' };
        if (!this.isConfigured()) {
            throw new errorHandler_1.AppError(503, 'Pagamento PIX (Efí) não configurado no servidor', 'EFI_NOT_CONFIGURED');
        }
        const token = await this.getToken();
        const { data } = await axios_1.default.put(`${this.baseUrl()}/v2/pix/${e2eId}/devolucao/${refundId}`, { valor: valorReais.toFixed(2) }, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            timeout: 15000,
        });
        return { id: data?.id ?? refundId, status: data?.status ?? 'EM_PROCESSAMENTO' };
    }
}
exports.EfiPixService = EfiPixService;
//# sourceMappingURL=efiPixService.js.map