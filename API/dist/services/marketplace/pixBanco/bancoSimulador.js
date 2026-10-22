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
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.BancoSimulador = void 0;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
function baseApi() {
    return (process.env.API_BASE_URL || process.env.PUBLIC_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
}
class BancoSimulador {
    static disponivel() {
        return process.env.NODE_ENV !== 'production' && process.env.PIX_BANCO_ATIVO === 'true';
    }
    static dados() {
        if (this.estado)
            return this.estado;
        let lido = null;
        if (this.arquivo) {
            try {
                const bruto = JSON.parse(fs_1.default.readFileSync(this.arquivo, 'utf8'));
                if (bruto && typeof bruto === 'object' && bruto.cobs && bruto.webhooks)
                    lido = bruto;
            }
            catch { /* primeiro uso ou arquivo inválido: começa vazio */ }
        }
        this.estado = lido ?? { cobs: {}, webhooks: {} };
        return this.estado;
    }
    static salvar() {
        if (!this.arquivo || !this.estado)
            return;
        try {
            fs_1.default.mkdirSync(path_1.default.dirname(this.arquivo), { recursive: true });
            fs_1.default.writeFileSync(this.arquivo, JSON.stringify(this.estado, null, 2));
        }
        catch (e) {
            console.warn('[pix-simulador] não consegui gravar o estado:', e.message);
        }
    }
    /** Zera tudo (testes). */
    static limpar() {
        this.estado = { cobs: {}, webhooks: {} };
        this.tokens.clear();
        this.salvar();
    }
    static urlPagar(txid) {
        return `${baseApi()}/pix-simulador/pagar/${encodeURIComponent(txid)}`;
    }
    static cob(txid) {
        return this.dados().cobs[txid] ?? null;
    }
    /**
     * O comprador tocou em "Pagar" na página do banco de mentira: a cobrança
     * vira CONCLUIDA com um E2E de brinquedo e o banco avisa o webhook
     * registrado para a chave — entregue em processo quando a URL é a nossa
     * (`/webhooks/pix/<token>`), por HTTP se for outra. Devolve null se a
     * cobrança não existe ou não está ativa.
     */
    static async pagar(txid) {
        const cob = this.cob(txid);
        if (!cob || cob.status !== 'ATIVA')
            return cob;
        const e2e = `E${crypto_1.default.randomBytes(16).toString('hex').toUpperCase()}`.slice(0, 32);
        cob.status = 'CONCLUIDA';
        cob.pix = [{ endToEndId: e2e, txid, valor: cob.valor.original, horario: new Date().toISOString() }];
        this.salvar();
        const url = this.dados().webhooks[cob.chave];
        if (url)
            await this.avisarWebhook(url, { pix: cob.pix.map((p) => ({ ...p, chave: cob.chave })) });
        return cob;
    }
    static async avisarWebhook(url, corpo) {
        const m = url.match(/\/webhooks\/pix\/([a-f0-9]{64})\/?$/);
        try {
            if (m) {
                const { ContaBancariaApiService } = await Promise.resolve().then(() => __importStar(require('./contaBancariaApiService')));
                await ContaBancariaApiService.receberWebhook(m[1], corpo);
                return;
            }
            const axios = (await Promise.resolve().then(() => __importStar(require('axios')))).default;
            await axios.post(`${url.replace(/\/+$/, '')}/pix`, corpo, { timeout: 5000, validateStatus: () => true });
        }
        catch (e) {
            console.warn('[pix-simulador] aviso de webhook falhou:', e.message);
        }
    }
}
exports.BancoSimulador = BancoSimulador;
_a = BancoSimulador;
/** Arquivo onde o estado é copiado (null = só memória; os testes usam null). */
BancoSimulador.arquivo = path_1.default.resolve(__dirname, '../../../../data/pix-simulador.json');
BancoSimulador.estado = null;
BancoSimulador.tokens = new Map();
/** Transporte em processo: recebe o que o ClienteApiPix mandaria pela rede. */
BancoSimulador.transporte = async ({ method, url, headers, body }) => {
    if (!_a.disponivel())
        return { status: 503, data: { nome: 'indisponivel', mensagem: 'O banco de mentira só existe fora de produção' } };
    const p = new URL(url).pathname;
    const dados = _a.dados();
    if (method === 'POST' && p === '/oauth/token') {
        const basic = Buffer.from(String(headers.Authorization ?? '').replace(/^Basic /, ''), 'base64').toString();
        const [id = '', secret = ''] = basic.split(':');
        if (id.length < 8 || secret.length < 8)
            return { status: 401, data: { error: 'invalid_client', error_description: 'Client ID ou Client Secret inválidos' } };
        const escopos = ['cob.write', 'cob.read', 'pix.read', 'webhook.write', 'webhook.read'];
        if (/-send$/i.test(id))
            escopos.push('pix.send');
        const token = `sim-${crypto_1.default.randomBytes(12).toString('hex')}`;
        _a.tokens.set(token, { expira: Date.now() + 3600000, escopos });
        return { status: 200, data: { access_token: token, token_type: 'Bearer', expires_in: 3600, scope: escopos.join(' ') } };
    }
    const tk = String(headers.Authorization ?? '').replace(/^Bearer /, '');
    const sessao = _a.tokens.get(tk);
    if (!sessao || sessao.expira < Date.now())
        return { status: 401, data: { nome: 'nao_autorizado', mensagem: 'Token inválido ou vencido' } };
    let m;
    if ((m = p.match(/^\/v2\/cob\/([^/]+)$/))) {
        const txid = decodeURIComponent(m[1]);
        if (method === 'PUT') {
            const b = body ?? {};
            if (dados.cobs[txid])
                return { status: 400, data: { nome: 'txid_duplicado', mensagem: 'Já existe cobrança com este txid' } };
            const chave = String(b.chave ?? '');
            if (!chave || /errada/i.test(chave))
                return { status: 400, data: { nome: 'chave_invalida', mensagem: 'A chave informada não pertence a esta conta' } };
            const original = String(b?.valor?.original ?? '');
            if (!/^\d+\.\d{2}$/.test(original))
                return { status: 400, data: { nome: 'valor_invalido', mensagem: 'Valor inválido' } };
            const cob = {
                txid, status: 'ATIVA', chave,
                valor: { original },
                calendario: { criacao: new Date().toISOString(), expiracao: Number(b?.calendario?.expiracao ?? 3600) },
                solicitacaoPagador: typeof b.solicitacaoPagador === 'string' ? b.solicitacaoPagador : null,
                loc: { id: Object.keys(dados.cobs).length + 1, location: _a.urlPagar(txid).replace(/^https?:\/\//, '') },
                // O "QR" é o endereço da página de pagar: lido pelo celular, abre o banco de mentira.
                pixCopiaECola: _a.urlPagar(txid),
                pix: [],
            };
            dados.cobs[txid] = cob;
            _a.salvar();
            return { status: 201, data: cob };
        }
        const cob = dados.cobs[txid];
        if (method === 'GET')
            return cob ? { status: 200, data: cob } : { status: 404, data: { nome: 'cob_nao_encontrada', mensagem: 'Cobrança não encontrada' } };
        if (method === 'PATCH') {
            if (!cob)
                return { status: 404, data: { nome: 'cob_nao_encontrada' } };
            if (body?.status === 'REMOVIDA_PELO_USUARIO_RECEBEDOR') {
                if (cob.status !== 'ATIVA')
                    return { status: 400, data: { nome: 'status_cobranca_invalido', mensagem: 'Só cobrança ativa pode ser removida' } };
                cob.status = 'REMOVIDA_PELO_USUARIO_RECEBEDOR';
                _a.salvar();
            }
            return { status: 200, data: cob };
        }
    }
    if ((m = p.match(/^\/v2\/webhook\/([^/]+)$/))) {
        const chave = decodeURIComponent(m[1]);
        if (method === 'PUT') {
            const webhookUrl = String(body?.webhookUrl ?? '');
            if (!/^https?:\/\//i.test(webhookUrl))
                return { status: 400, data: { nome: 'webhook_invalido', mensagem: 'webhookUrl inválida' } };
            dados.webhooks[chave] = webhookUrl;
            _a.salvar();
            return { status: 201, data: { webhookUrl, chave } };
        }
        if (method === 'GET')
            return dados.webhooks[chave] ? { status: 200, data: { webhookUrl: dados.webhooks[chave], chave } } : { status: 404, data: { nome: 'webhook_nao_encontrado' } };
        if (method === 'DELETE') {
            delete dados.webhooks[chave];
            _a.salvar();
            return { status: 204, data: null };
        }
    }
    return { status: 404, data: { nome: 'rota_desconhecida', mensagem: p } };
};
//# sourceMappingURL=bancoSimulador.js.map