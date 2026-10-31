"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TIMEOUT_MERCADO_PAGO_MS = exports.ClienteMercadoPago = void 0;
exports.emailPagadorPadrao = emailPagadorPadrao;
const https_1 = __importDefault(require("https"));
const clienteApiPix_1 = require("./clienteApiPix");
/**
 * Cliente do Mercado Pago (2026-10-26) — o segundo TIPO de provedor.
 *
 * O Mercado Pago não fala a API Pix do Banco Central (cob/txid/webhook por
 * chave): tem a própria API de pagamentos. Este cliente oferece ao núcleo
 * (contaBancariaApiService.ts) as MESMAS operações do ClienteApiPix, traduzidas:
 *
 *   obterToken      → GET /users/me (o access token já é o token; só se prova que vale)
 *   criarCob        → POST /v1/payments { payment_method_id: 'pix', external_reference: txid }
 *                     — o "copia e cola" vem em point_of_interaction.transaction_data.qr_code
 *   consultarCob    → GET /v1/payments/search?external_reference=txid → status approved = CONCLUIDA
 *   cancelarCob     → PUT /v1/payments/{id} { status: 'cancelled' }
 *   registrarWebhook→ não existe por conta: cada cobrança nasce com `notification_url`
 *                     (o nosso /webhooks/pix/:token); aqui só se guarda a URL
 *   txidsDoWebhook  → o aviso traz { type: 'payment', data: { id } }; o txid é o
 *                     external_reference do pagamento, lido no próprio Mercado Pago
 *
 * Credencial: só o ACCESS TOKEN da aplicação da pessoa (APP_USR-… em produção,
 * TEST-… no ambiente de testes), guardado cifrado no cofre como client_secret.
 * Não há certificado nem client id. O token do Mercado Pago não tem "escopos"
 * como os da API Pix do BC: ele vale para tudo que a conta pode fazer — por isso este cliente
 * NUNCA chama estorno, transferência ou saque, e o guia pede uma aplicação
 * só para a Feirinha, que a pessoa pode revogar no painel.
 *
 * O aviso (webhook) é só gatilho: a prova continua sendo a reconsulta aqui.
 */
const TIMEOUT_MS = 15000;
/** O Mercado Pago exige um e-mail de pagador no Pix; sem o do comprador, um genérico da plataforma. */
function emailPagadorPadrao() {
    return process.env.PIX_EMAIL_PAGADOR_PADRAO || 'comprador@feirinhatop.com';
}
class ClienteMercadoPago {
    constructor(perfil, ambiente, cred, transporte = clienteApiPix_1.transporteAxios) {
        this.perfil = perfil;
        this.ambiente = ambiente;
        this.cred = cred;
        this.transporte = transporte;
        this.agente = new https_1.default.Agent({ keepAlive: true });
        this.token = null;
        this.webhookGuardado = null;
    }
    get base() { return this.perfil.base[this.ambiente]; }
    async chamar(method, caminho, body, extra = {}) {
        const r = await this.transporte({
            method, url: `${this.base}${caminho}`, body,
            headers: { Authorization: `Bearer ${this.cred.clientSecret}`, 'Content-Type': 'application/json', ...extra },
            agent: this.agente,
        });
        if (r.status < 200 || r.status >= 300) {
            const msg = r.status === 401 || r.status === 403
                ? 'O Mercado Pago não aceitou o Access Token'
                : String(r.data?.message ?? r.data?.error ?? `Mercado Pago respondeu ${r.status}`);
            throw new clienteApiPix_1.ErroBanco(r.status, msg, r.data);
        }
        return r.data;
    }
    /** `GET /users/me`: prova que o token vale e diz de quem é a conta. */
    async obterToken() {
        if (this.token && this.token.expiraEm > Date.now())
            return this.token;
        const tk = this.cred.clientSecret;
        if (!/^(APP_USR|TEST)-/.test(tk))
            throw new clienteApiPix_1.ErroBanco(401, 'Access Token do Mercado Pago inválido: deve começar com APP_USR- (produção) ou TEST- (testes)');
        if (this.ambiente === 'producao' && tk.startsWith('TEST-'))
            throw new clienteApiPix_1.ErroBanco(401, 'Este é um token de TESTE do Mercado Pago; em produção use o Access Token de produção (APP_USR-…)');
        const me = await this.chamar('GET', '/users/me');
        const conta = [me?.nickname, me?.id != null ? `#${me.id}` : null].filter(Boolean).join(' ') || null;
        this.token = { accessToken: tk, expiraEm: Date.now() + 10 * 60000, escopos: [], conta };
        return this.token;
    }
    /** `POST /v1/payments` (Pix) com o NOSSO txid em `external_reference`; idempotente pelo txid. */
    async criarCob(txid, c) {
        const expira = new Date(Date.now() + Math.max(60, c.expiracaoSegundos) * 1000);
        const body = {
            transaction_amount: Number(c.valor),
            description: (c.solicitacaoPagador ?? 'Feirinha Top').slice(0, 250),
            payment_method_id: 'pix',
            external_reference: txid,
            payer: { email: (c.pagadorEmail || emailPagadorPadrao()).slice(0, 254) },
            date_of_expiration: expira.toISOString().replace('Z', '-00:00'),
        };
        if (c.webhookUrl)
            body.notification_url = c.webhookUrl;
        const data = await this.chamar('POST', '/v1/payments', body, { 'X-Idempotency-Key': txid });
        const copiaECola = data?.point_of_interaction?.transaction_data?.qr_code ?? '';
        if (!copiaECola)
            throw new clienteApiPix_1.ErroBanco(502, 'O Mercado Pago criou o pagamento mas não devolveu o código Pix (copia e cola)', data);
        return {
            txid,
            status: this.statusCob(data?.status),
            locId: null,
            location: data?.id != null ? String(data.id) : null,
            pixCopiaECola: copiaECola,
        };
    }
    statusCob(s) {
        if (s === 'approved')
            return 'CONCLUIDA';
        if (s === 'cancelled' || s === 'rejected' || s === 'refunded' || s === 'charged_back')
            return 'REMOVIDA_PELO_PSP';
        return 'ATIVA';
    }
    async pagamentoPorTxid(txid) {
        const data = await this.chamar('GET', `/v1/payments/search?external_reference=${encodeURIComponent(txid)}&sort=date_created&criteria=desc`);
        const lista = Array.isArray(data?.results) ? data.results : [];
        // O mais recente que não foi cancelado; senão o mais recente.
        return lista.find((p) => p?.status !== 'cancelled') ?? lista[0] ?? null;
    }
    /** A prova: o que o Mercado Pago diz AQUI, nunca o corpo do aviso. */
    async consultarCob(txid) {
        const p = await this.pagamentoPorTxid(txid);
        if (!p)
            throw new clienteApiPix_1.ErroBanco(404, 'Pagamento não encontrado no Mercado Pago');
        const aprovado = p.status === 'approved';
        return {
            txid,
            status: this.statusCob(p.status),
            valorOriginal: p.transaction_amount != null ? String(p.transaction_amount) : null,
            pix: aprovado
                ? [{ endToEndId: String(p.id), valor: String(p.transaction_amount ?? ''), horario: p.date_approved ? String(p.date_approved) : null }]
                : [],
        };
    }
    async cancelarCob(txid) {
        const p = await this.pagamentoPorTxid(txid);
        if (!p || p.status !== 'pending')
            return;
        await this.chamar('PUT', `/v1/payments/${encodeURIComponent(String(p.id))}`, { status: 'cancelled' });
    }
    /** Não há registro por conta: a URL vai em cada pagamento (`notification_url`). */
    async registrarWebhook(_chave, webhookUrl) {
        this.webhookGuardado = webhookUrl;
        return { webhookUrl };
    }
    async consultarWebhook(_chave) {
        return { webhookUrl: this.webhookGuardado };
    }
    async removerWebhook(_chave) { this.webhookGuardado = null; }
    /**
     * O aviso do Mercado Pago: `{ type: 'payment', data: { id } }` no corpo, ou
     * `?type=payment&data.id=…` na URL. O txid é o external_reference do
     * pagamento — lido aqui, com o token da conta.
     */
    async txidsDoWebhook(corpo) {
        const tipo = corpo?.type ?? corpo?.topic ?? '';
        if (tipo && tipo !== 'payment')
            return [];
        const id = corpo?.data?.id ?? corpo?.['data.id'] ?? corpo?.id ?? corpo?.resource;
        if (id == null || id === '')
            return [];
        const idTexto = String(id).replace(/^.*\//, '');
        if (!/^\d+$/.test(idTexto))
            return [];
        try {
            const p = await this.chamar('GET', `/v1/payments/${idTexto}`);
            const ref = typeof p?.external_reference === 'string' ? p.external_reference : '';
            return ref ? [ref] : [];
        }
        catch {
            return [];
        }
    }
}
exports.ClienteMercadoPago = ClienteMercadoPago;
exports.TIMEOUT_MERCADO_PAGO_MS = TIMEOUT_MS;
//# sourceMappingURL=clienteMercadoPago.js.map