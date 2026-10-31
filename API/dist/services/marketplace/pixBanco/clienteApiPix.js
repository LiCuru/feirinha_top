"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClienteApiPix = exports.transporteAxios = exports.ErroBanco = void 0;
const https_1 = __importDefault(require("https"));
const axios_1 = __importDefault(require("axios"));
/** Erro vindo do banco (HTTP ≠ 2xx) com a mensagem que ele devolveu. */
class ErroBanco extends Error {
    constructor(httpStatus, mensagem, corpo) {
        super(mensagem);
        this.httpStatus = httpStatus;
        this.corpo = corpo;
        this.name = 'ErroBanco';
    }
}
exports.ErroBanco = ErroBanco;
const TIMEOUT_MS = 15000;
const transporteAxios = async ({ method, url, headers, body, agent }) => {
    const cfg = {
        method, url, headers, data: body, httpsAgent: agent, timeout: TIMEOUT_MS,
        validateStatus: () => true, // tratamos o status nós mesmos
    };
    const r = await axios_1.default.request(cfg);
    return { status: r.status, data: r.data };
};
exports.transporteAxios = transporteAxios;
/** Mensagem legível de um corpo de erro no padrão problem+json do BC. */
function mensagemDoErro(status, data) {
    if (data && typeof data === 'object') {
        const partes = [];
        for (const k of ['mensagem', 'detail', 'error_description', 'title', 'nome', 'error']) {
            if (typeof data[k] === 'string' && data[k].trim())
                partes.push(data[k].trim());
        }
        if (Array.isArray(data.violacoes)) {
            for (const v of data.violacoes.slice(0, 3))
                if (v?.razao)
                    partes.push(String(v.razao));
        }
        if (partes.length)
            return `${partes.join(' — ')} (HTTP ${status})`;
    }
    return `O banco respondeu HTTP ${status}`;
}
class ClienteApiPix {
    constructor(perfil, ambiente, cred, transporte = exports.transporteAxios) {
        this.perfil = perfil;
        this.ambiente = ambiente;
        this.cred = cred;
        this.transporte = transporte;
        this.agente = null;
        this.token = null;
    }
    get base() { return this.perfil.base[this.ambiente]; }
    agent() {
        if (this.agente)
            return this.agente;
        const c = this.cred.certificado;
        // Banco sem mTLS (o simulador): agente comum, sem certificado.
        if (this.perfil.certificado === 'nenhum' || c.length === 0) {
            this.agente = new https_1.default.Agent({ keepAlive: true });
            return this.agente;
        }
        // .pem traz chave e certificado no mesmo arquivo; .p12/.pfx é o pacote
        // binário que os bancos entregam.
        const pem = this.perfil.certificado === 'pem' || /-----BEGIN/.test(c.subarray(0, 64).toString('latin1'));
        this.agente = new https_1.default.Agent(pem
            ? { cert: c, key: c, keepAlive: true }
            : { pfx: c, passphrase: this.cred.certificadoSenha ?? '', keepAlive: true });
        return this.agente;
    }
    async chamar(method, caminho, body, extraHeaders = {}) {
        const tk = await this.obterToken();
        const r = await this.transporte({
            method, url: `${this.base}${caminho}`, body,
            headers: { Authorization: `Bearer ${tk.accessToken}`, 'Content-Type': 'application/json', ...extraHeaders },
            agent: this.agent(),
        });
        if (r.status < 200 || r.status >= 300)
            throw new ErroBanco(r.status, mensagemDoErro(r.status, r.data), r.data);
        return r.data;
    }
    /** Token client_credentials com o certificado; cacheado até 60 s antes de vencer. */
    async obterToken() {
        if (this.token && this.token.expiraEm > Date.now())
            return this.token;
        const basic = Buffer.from(`${this.cred.clientId}:${this.cred.clientSecret}`).toString('base64');
        const r = await this.transporte({
            method: 'POST', url: `${this.base}${this.perfil.tokenPath}`,
            headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
            body: { grant_type: 'client_credentials' },
            agent: this.agent(),
        });
        if (r.status < 200 || r.status >= 300 || !r.data?.access_token) {
            throw new ErroBanco(r.status, r.status === 401 || r.status === 403
                ? 'O banco não aceitou o Client ID, o Client Secret ou o certificado'
                : mensagemDoErro(r.status, r.data), r.data);
        }
        const expiresIn = Number(r.data.expires_in ?? 3600);
        const escopos = String(r.data.scope ?? '').split(/\s+/).map((s) => s.trim()).filter(Boolean);
        this.token = {
            accessToken: String(r.data.access_token),
            expiraEm: Date.now() + Math.max(0, expiresIn - 60) * 1000,
            escopos,
        };
        return this.token;
    }
    /** `PUT /v2/cob/{txid}` — cobrança imediata com o NOSSO txid. */
    async criarCob(txid, c) {
        const body = {
            calendario: { expiracao: c.expiracaoSegundos },
            valor: { original: c.valor },
            chave: c.chave,
        };
        if (c.solicitacaoPagador)
            body.solicitacaoPagador = c.solicitacaoPagador.slice(0, 140);
        if (c.infoAdicionais?.length)
            body.infoAdicionais = c.infoAdicionais.slice(0, 50).map((i) => ({ nome: i.nome.slice(0, 50), valor: i.valor.slice(0, 200) }));
        const data = await this.chamar('PUT', `/v2/cob/${encodeURIComponent(txid)}`, body);
        const locId = data?.loc?.id != null ? Number(data.loc.id) : null;
        let copiaECola = typeof data?.pixCopiaECola === 'string' ? data.pixCopiaECola : '';
        // Respostas mais antigas não trazem pixCopiaECola na cob: o QR vem da loc.
        if (!copiaECola && locId != null) {
            try {
                const qr = await this.chamar('GET', `/v2/loc/${locId}/qrcode`);
                if (typeof qr?.qrcode === 'string')
                    copiaECola = qr.qrcode;
            }
            catch { /* best-effort */ }
        }
        if (!copiaECola)
            throw new ErroBanco(502, 'O banco criou a cobrança mas não devolveu o código Pix (copia e cola)', data);
        return {
            txid: String(data?.txid ?? txid),
            status: String(data?.status ?? 'ATIVA'),
            locId,
            location: typeof data?.location === 'string' ? data.location : (typeof data?.loc?.location === 'string' ? data.loc.location : null),
            pixCopiaECola: copiaECola,
        };
    }
    /** O aviso da API Pix do BC: `{ pix: [{ txid, … }] }` — só diz QUAIS txids olhar. */
    async txidsDoWebhook(corpo) {
        const itens = Array.isArray(corpo?.pix) ? corpo.pix.slice(0, 50) : [];
        return itens.map((it) => (typeof it?.txid === 'string' ? it.txid : '')).filter(Boolean);
    }
    /** `GET /v2/cob/{txid}` — a prova do pagamento é o que o banco diz AQUI, nunca o corpo do webhook. */
    async consultarCob(txid) {
        const data = await this.chamar('GET', `/v2/cob/${encodeURIComponent(txid)}`);
        const pix = Array.isArray(data?.pix) ? data.pix : [];
        return {
            txid: String(data?.txid ?? txid),
            status: String(data?.status ?? ''),
            valorOriginal: data?.valor?.original != null ? String(data.valor.original) : null,
            pix: pix
                .filter((p) => p && typeof p.endToEndId === 'string')
                .map((p) => ({ endToEndId: String(p.endToEndId), valor: String(p.valor ?? ''), horario: p.horario ? String(p.horario) : null })),
        };
    }
    /** `PATCH /v2/cob/{txid}` — cancela uma cobrança ainda ativa (usado no teste de ativação). */
    async cancelarCob(txid) {
        await this.chamar('PATCH', `/v2/cob/${encodeURIComponent(txid)}`, { status: 'REMOVIDA_PELO_USUARIO_RECEBEDOR' });
    }
    /** `PUT /v2/webhook/{chave}` — o banco passa a avisar esta URL quando um Pix cai nessa chave. */
    async registrarWebhook(chave, webhookUrl) {
        const data = await this.chamar('PUT', `/v2/webhook/${encodeURIComponent(chave)}`, { webhookUrl }, this.perfil.cabecalhosWebhook);
        return { webhookUrl: typeof data?.webhookUrl === 'string' ? data.webhookUrl : webhookUrl };
    }
    async consultarWebhook(chave) {
        try {
            const data = await this.chamar('GET', `/v2/webhook/${encodeURIComponent(chave)}`);
            return { webhookUrl: typeof data?.webhookUrl === 'string' ? data.webhookUrl : null };
        }
        catch (e) {
            if (e instanceof ErroBanco && e.httpStatus === 404)
                return { webhookUrl: null };
            throw e;
        }
    }
    async removerWebhook(chave) {
        try {
            await this.chamar('DELETE', `/v2/webhook/${encodeURIComponent(chave)}`);
        }
        catch (e) {
            if (e instanceof ErroBanco && e.httpStatus === 404)
                return;
            throw e;
        }
    }
}
exports.ClienteApiPix = ClienteApiPix;
//# sourceMappingURL=clienteApiPix.js.map