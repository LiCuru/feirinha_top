import https from 'https';
import axios, { type AxiosRequestConfig } from 'axios';
import type { Ambiente, PerfilBanco } from './perfisBanco';

/**
 * Cliente da API Pix do Banco Central (2026-10-21) — agnóstico de banco.
 *
 * Fala só o que a especificação do BC define: token OAuth2 com certificado
 * (mTLS), cobrança imediata (`cob`), consulta, webhook. O que é de cada
 * banco entra pelo `PerfilBanco`. As credenciais são as da PRÓPRIA
 * vendedora/do grupo — este cliente nunca tem uma conta "da plataforma".
 *
 * O transporte é injetável (`transporte`) para os testes exercitarem o
 * fluxo inteiro sem rede; por padrão é o axios com o agente mTLS.
 */

export interface CredenciaisBanco {
    clientId: string;
    clientSecret: string;
    /** Conteúdo do certificado (.p12 binário, ou .pem com chave e cert). */
    certificado: Buffer;
    certificadoSenha?: string | null;
}

export interface RespostaHttp { status: number; data: any }
export type Transporte = (req: {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    url: string;
    headers: Record<string, string>;
    body?: unknown;
    agent: https.Agent;
}) => Promise<RespostaHttp>;

export interface TokenBanco { accessToken: string; expiraEm: number; escopos: string[]; /** Rótulo da conta (Mercado Pago: apelido #id). */ conta?: string | null }

export interface CobCriada {
    txid: string;
    status: string;
    locId: number | null;
    location: string | null;
    pixCopiaECola: string;
}

export interface CobConsultada {
    txid: string;
    status: string; // ATIVA | CONCLUIDA | REMOVIDA_PELO_USUARIO_RECEBEDOR | REMOVIDA_PELO_PSP
    valorOriginal: string | null;
    pix: { endToEndId: string; valor: string; horario: string | null }[];
}

/** Erro vindo do banco (HTTP ≠ 2xx) com a mensagem que ele devolveu. */
export class ErroBanco extends Error {
    constructor(public readonly httpStatus: number, mensagem: string, public readonly corpo?: unknown) {
        super(mensagem);
        this.name = 'ErroBanco';
    }
}

const TIMEOUT_MS = 15_000;

export const transporteAxios: Transporte = async ({ method, url, headers, body, agent }) => {
    const cfg: AxiosRequestConfig = {
        method, url, headers, data: body, httpsAgent: agent, timeout: TIMEOUT_MS,
        validateStatus: () => true, // tratamos o status nós mesmos
    };
    const r = await axios.request(cfg);
    return { status: r.status, data: r.data };
};

/** Mensagem legível de um corpo de erro no padrão problem+json do BC. */
function mensagemDoErro(status: number, data: any): string {
    if (data && typeof data === 'object') {
        const partes: string[] = [];
        for (const k of ['mensagem', 'detail', 'error_description', 'title', 'nome', 'error']) {
            if (typeof data[k] === 'string' && data[k].trim()) partes.push(data[k].trim());
        }
        if (Array.isArray(data.violacoes)) {
            for (const v of data.violacoes.slice(0, 3)) if (v?.razao) partes.push(String(v.razao));
        }
        if (partes.length) return `${partes.join(' — ')} (HTTP ${status})`;
    }
    return `O banco respondeu HTTP ${status}`;
}

export class ClienteApiPix {
    private agente: https.Agent | null = null;
    private token: TokenBanco | null = null;

    constructor(
        private readonly perfil: PerfilBanco,
        private readonly ambiente: Ambiente,
        private readonly cred: CredenciaisBanco,
        private readonly transporte: Transporte = transporteAxios,
    ) {}

    get base(): string { return this.perfil.base[this.ambiente]; }

    private agent(): https.Agent {
        if (this.agente) return this.agente;
        const c = this.cred.certificado;
        // Banco sem mTLS (o simulador): agente comum, sem certificado.
        if (this.perfil.certificado === 'nenhum' || c.length === 0) {
            this.agente = new https.Agent({ keepAlive: true });
            return this.agente;
        }
        // .pem traz chave e certificado no mesmo arquivo; .p12/.pfx é o pacote
        // binário que os bancos entregam.
        const pem = this.perfil.certificado === 'pem' || /-----BEGIN/.test(c.subarray(0, 64).toString('latin1'));
        this.agente = new https.Agent(
            pem
                ? { cert: c, key: c, keepAlive: true }
                : { pfx: c, passphrase: this.cred.certificadoSenha ?? '', keepAlive: true },
        );
        return this.agente;
    }

    private async chamar(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', caminho: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<any> {
        const tk = await this.obterToken();
        const r = await this.transporte({
            method, url: `${this.base}${caminho}`, body,
            headers: { Authorization: `Bearer ${tk.accessToken}`, 'Content-Type': 'application/json', ...extraHeaders },
            agent: this.agent(),
        });
        if (r.status < 200 || r.status >= 300) throw new ErroBanco(r.status, mensagemDoErro(r.status, r.data), r.data);
        return r.data;
    }

    /** Token client_credentials com o certificado; cacheado até 60 s antes de vencer. */
    async obterToken(): Promise<TokenBanco> {
        if (this.token && this.token.expiraEm > Date.now()) return this.token;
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
    async criarCob(txid: string, c: { valor: string; chave: string; expiracaoSegundos: number; solicitacaoPagador?: string | null; infoAdicionais?: { nome: string; valor: string }[]; /** Só o Mercado Pago usa (aviso por cobrança e e-mail do pagador). */ webhookUrl?: string | null; pagadorEmail?: string | null }): Promise<CobCriada> {
        const body: Record<string, unknown> = {
            calendario: { expiracao: c.expiracaoSegundos },
            valor: { original: c.valor },
            chave: c.chave,
        };
        if (c.solicitacaoPagador) body.solicitacaoPagador = c.solicitacaoPagador.slice(0, 140);
        if (c.infoAdicionais?.length) body.infoAdicionais = c.infoAdicionais.slice(0, 50).map((i) => ({ nome: i.nome.slice(0, 50), valor: i.valor.slice(0, 200) }));
        const data = await this.chamar('PUT', `/v2/cob/${encodeURIComponent(txid)}`, body);
        const locId: number | null = data?.loc?.id != null ? Number(data.loc.id) : null;
        let copiaECola: string = typeof data?.pixCopiaECola === 'string' ? data.pixCopiaECola : '';
        // Respostas mais antigas não trazem pixCopiaECola na cob: o QR vem da loc.
        if (!copiaECola && locId != null) {
            try {
                const qr = await this.chamar('GET', `/v2/loc/${locId}/qrcode`);
                if (typeof qr?.qrcode === 'string') copiaECola = qr.qrcode;
            } catch { /* best-effort */ }
        }
        if (!copiaECola) throw new ErroBanco(502, 'O banco criou a cobrança mas não devolveu o código Pix (copia e cola)', data);
        return {
            txid: String(data?.txid ?? txid),
            status: String(data?.status ?? 'ATIVA'),
            locId,
            location: typeof data?.location === 'string' ? data.location : (typeof data?.loc?.location === 'string' ? data.loc.location : null),
            pixCopiaECola: copiaECola,
        };
    }

    /** O aviso da API Pix do BC: `{ pix: [{ txid, … }] }` — só diz QUAIS txids olhar. */
    async txidsDoWebhook(corpo: any): Promise<string[]> {
        const itens: any[] = Array.isArray(corpo?.pix) ? corpo.pix.slice(0, 50) : [];
        return itens.map((it) => (typeof it?.txid === 'string' ? it.txid : '')).filter(Boolean);
    }

    /** `GET /v2/cob/{txid}` — a prova do pagamento é o que o banco diz AQUI, nunca o corpo do webhook. */
    async consultarCob(txid: string): Promise<CobConsultada> {
        const data = await this.chamar('GET', `/v2/cob/${encodeURIComponent(txid)}`);
        const pix = Array.isArray(data?.pix) ? data.pix : [];
        return {
            txid: String(data?.txid ?? txid),
            status: String(data?.status ?? ''),
            valorOriginal: data?.valor?.original != null ? String(data.valor.original) : null,
            pix: pix
                .filter((p: any) => p && typeof p.endToEndId === 'string')
                .map((p: any) => ({ endToEndId: String(p.endToEndId), valor: String(p.valor ?? ''), horario: p.horario ? String(p.horario) : null })),
        };
    }

    /** `PATCH /v2/cob/{txid}` — cancela uma cobrança ainda ativa (usado no teste de ativação). */
    async cancelarCob(txid: string): Promise<void> {
        await this.chamar('PATCH', `/v2/cob/${encodeURIComponent(txid)}`, { status: 'REMOVIDA_PELO_USUARIO_RECEBEDOR' });
    }

    /** `PUT /v2/webhook/{chave}` — o banco passa a avisar esta URL quando um Pix cai nessa chave. */
    async registrarWebhook(chave: string, webhookUrl: string): Promise<{ webhookUrl: string }> {
        const data = await this.chamar('PUT', `/v2/webhook/${encodeURIComponent(chave)}`, { webhookUrl }, this.perfil.cabecalhosWebhook);
        return { webhookUrl: typeof data?.webhookUrl === 'string' ? data.webhookUrl : webhookUrl };
    }

    async consultarWebhook(chave: string): Promise<{ webhookUrl: string | null }> {
        try {
            const data = await this.chamar('GET', `/v2/webhook/${encodeURIComponent(chave)}`);
            return { webhookUrl: typeof data?.webhookUrl === 'string' ? data.webhookUrl : null };
        } catch (e) {
            if (e instanceof ErroBanco && e.httpStatus === 404) return { webhookUrl: null };
            throw e;
        }
    }

    async removerWebhook(chave: string): Promise<void> {
        try {
            await this.chamar('DELETE', `/v2/webhook/${encodeURIComponent(chave)}`);
        } catch (e) {
            if (e instanceof ErroBanco && e.httpStatus === 404) return;
            throw e;
        }
    }
}
