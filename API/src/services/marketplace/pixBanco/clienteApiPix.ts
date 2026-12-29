import https from 'https';
import axios, { type AxiosRequestConfig } from 'axios';
import { ESCOPOS_NECESSARIOS, ESCOPO_DO_WEBHOOK, escoposPermitidos, type ConfigPixBanco } from './configPixBanco';
import { bancoDoEndereco, conferirCopiaECola, CopiaEColaRecusado } from './bancosAceitos';

/**
 * Cliente da API Pix do Banco Central — só a cobrança imediata (`cob`).
 *
 * Nasceu em 2026-10-21 (D68), saiu com o fim da mensalidade (D78) e voltou em
 * 2026-12-09 (D123) mais magro: token OAuth2 (com certificado, se o banco
 * usa mTLS), criar cobrança com o NOSSO txid, consultar e remover. Desde
 * D164 (2026-12-25) também cadastra no banco o endereço de aviso (webhook)
 * da conta. Não fala devolução nem envio de Pix — este código não tem como
 * mover dinheiro, e a ligação é recusada se a credencial puder
 * (a cada token, inclusive na renovação).
 *
 * O transporte é injetável para os testes e para o banco de mentira
 * exercitarem o fluxo inteiro sem rede.
 */

export interface RespostaHttp { status: number; data: any }
export type Transporte = (req: {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH';
    url: string;
    headers: Record<string, string>;
    body?: unknown;
    agent: https.Agent;
}) => Promise<RespostaHttp>;

export interface TokenBanco { accessToken: string; expiraEm: number; escopos: readonly string[] }

export class ErroEscopos extends Error {}
export class SemPermissaoWebhook extends Error {}

/** A conferência acontece antes de guardar ou usar qualquer token, inclusive nas renovações. */
function conferirEscopos(scope: unknown, cfg: ConfigPixBanco): string[] {
    if (typeof scope !== 'string' || !scope.trim()) {
        throw new ErroEscopos('o banco não informou as permissões do token');
    }
    const escopos = scope.trim().split(/\s+/);
    const faltam = ESCOPOS_NECESSARIOS.filter((e) => !escopos.includes(e));
    if (faltam.length) throw new ErroEscopos(`a credencial não tem a permissão ${faltam.join(', ')}`);
    const permitidos = escoposPermitidos(cfg.webhookSegredo);
    const demais = escopos.filter((e) => !permitidos.includes(e));
    if (demais.length) {
        throw new ErroEscopos(`permissão não permitida (${demais.join(', ')}). Use apenas ${permitidos.join(', ')}`);
    }
    return escopos;
}

export interface CobCriada { txid: string; status: string; pixCopiaECola: string }

export interface CobConsultada {
    txid: string;
    /** ATIVA | CONCLUIDA | REMOVIDA_PELO_USUARIO_RECEBEDOR | REMOVIDA_PELO_PSP */
    status: string;
    valorOriginal: string | null;
    pix: { endToEndId: string; valor: string; horario: string | null }[];
}

/** Erro vindo do banco (HTTP ≠ 2xx) com a mensagem que ele devolveu. */
export class ErroBanco extends Error {
    constructor(public readonly httpStatus: number, mensagem: string) {
        super(mensagem);
        this.name = 'ErroBanco';
    }
}

const TIMEOUT_MS = 15_000;

export const transporteAxios: Transporte = async ({ method, url, headers, body, agent }) => {
    const cfg: AxiosRequestConfig = {
        method, url, headers, data: body, httpsAgent: agent, timeout: TIMEOUT_MS,
        maxRedirects: 0,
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
            if (typeof data[k] === 'string' && data[k].trim()) partes.push(data[k].trim().slice(0, 200));
        }
        if (Array.isArray(data.violacoes)) {
            for (const v of data.violacoes.slice(0, 3)) if (v?.razao) partes.push(String(v.razao).slice(0, 200));
        }
        if (partes.length) return `${partes.join(' — ')} (HTTP ${status})`;
    }
    return `O banco respondeu HTTP ${status}`;
}

export class ClienteApiPix {
    private agente: https.Agent | null = null;
    private token: TokenBanco | null = null;

    constructor(
        private readonly cfg: ConfigPixBanco,
        private readonly transporte: Transporte = transporteAxios,
    ) {}

    private agent(): https.Agent {
        if (this.agente) return this.agente;
        const c = this.cfg.certificado;
        if (c.length === 0) {
            this.agente = new https.Agent({ keepAlive: true });
            return this.agente;
        }
        // .pem traz chave e certificado no mesmo arquivo; .p12/.pfx é o pacote
        // binário que os bancos entregam.
        const pem = /-----BEGIN/.test(c.subarray(0, 64).toString('latin1'));
        this.agente = new https.Agent(
            pem
                ? { cert: c, key: c, keepAlive: true }
                : { pfx: c, passphrase: this.cfg.certificadoSenha ?? '', keepAlive: true },
        );
        return this.agente;
    }

    private async chamar(method: 'GET' | 'PUT' | 'PATCH', caminho: string, body?: unknown): Promise<any> {
        const tk = await this.obterToken();
        if (caminho.startsWith('/webhook/') && !tk.escopos.includes(ESCOPO_DO_WEBHOOK)) {
            throw new SemPermissaoWebhook(`a credencial não tem a permissão ${ESCOPO_DO_WEBHOOK}`);
        }
        const r = await this.transporte({
            method, url: `${this.cfg.urlApi}${caminho}`, body,
            headers: { ...this.cfg.cabecalhos, Authorization: `Bearer ${tk.accessToken}`, 'Content-Type': 'application/json' },
            agent: this.agent(),
        });
        // Token recusado no meio do caminho: esquece para o próximo pedir outro.
        if (r.status === 401) this.token = null;
        if (r.status < 200 || r.status >= 300) throw new ErroBanco(r.status, mensagemDoErro(r.status, r.data));
        return r.data;
    }

    /** Token client_credentials; guardado até 60 s antes de vencer. */
    async obterToken(): Promise<TokenBanco> {
        if (this.token && this.token.expiraEm > Date.now()) return this.token;
        const campos: Record<string, string> = { grant_type: 'client_credentials' };
        if (this.cfg.escopos.length) campos.scope = this.cfg.escopos.join(' ');
        const headers: Record<string, string> = { ...this.cfg.cabecalhos };
        if (this.cfg.tokenCredencial === 'basic') {
            headers.Authorization = `Basic ${Buffer.from(`${this.cfg.clientId}:${this.cfg.clientSecret}`).toString('base64')}`;
        } else {
            campos.client_id = this.cfg.clientId;
            if (this.cfg.clientSecret) campos.client_secret = this.cfg.clientSecret;
        }
        let body: unknown;
        if (this.cfg.tokenFormato === 'json') {
            headers['Content-Type'] = 'application/json';
            body = campos;
        } else {
            headers['Content-Type'] = 'application/x-www-form-urlencoded';
            body = new URLSearchParams(campos).toString();
        }
        const r = await this.transporte({ method: 'POST', url: this.cfg.urlToken, headers, body, agent: this.agent() });
        if (r.status < 200 || r.status >= 300 || !r.data?.access_token) {
            throw new ErroBanco(r.status, r.status === 401 || r.status === 403
                ? 'O banco não aceitou o Client ID, o Client Secret ou o certificado'
                : mensagemDoErro(r.status, r.data));
        }
        const expiresIn = Number(r.data.expires_in ?? 300);
        const escopos = conferirEscopos(r.data.scope, this.cfg);
        this.token = {
            accessToken: String(r.data.access_token),
            expiraEm: Date.now() + Math.max(0, (Number.isFinite(expiresIn) ? expiresIn : 300) - 60) * 1000,
            escopos,
        };
        return this.token;
    }

    /** `PUT /cob/{txid}` — cobrança imediata com o NOSSO txid. */
    async criarCob(txid: string, c: { valor: string; expiracaoSegundos: number; solicitacaoPagador?: string | null }): Promise<CobCriada> {
        const body: Record<string, unknown> = {
            calendario: { expiracao: c.expiracaoSegundos },
            valor: { original: c.valor },
            chave: this.cfg.chave,
        };
        if (c.solicitacaoPagador) body.solicitacaoPagador = c.solicitacaoPagador.slice(0, 140);
        const data = await this.chamar('PUT', `/cob/${encodeURIComponent(txid)}`, body);
        let copiaECola: string = typeof data?.pixCopiaECola === 'string' ? data.pixCopiaECola : '';
        // Respostas mais antigas não trazem pixCopiaECola na cob: o QR vem da loc.
        if (!copiaECola && data?.loc?.id != null) {
            try {
                const qr = await this.chamar('GET', `/loc/${encodeURIComponent(String(data.loc.id))}/qrcode`);
                if (typeof qr?.qrcode === 'string') copiaECola = qr.qrcode;
            } catch { /* cai no erro abaixo */ }
        }
        if (!copiaECola) throw new ErroBanco(502, 'O banco criou a cobrança mas não devolveu o código Pix (copia e cola)');
        // 2026-12-26: o código é conferido antes de ser gravado e mostrado a
        // quem compra. O banco de mentira (só fora de produção) devolve um
        // endereço de simulação no lugar do código e fica fora da conferência.
        if (!this.cfg.simulador) {
            const banco = bancoDoEndereco(this.cfg.urlApi);
            try {
                if (!banco) throw new CopiaEColaRecusado('o endereço do banco desta conta não está na lista aceita');
                conferirCopiaECola(copiaECola, banco);
            } catch (e) {
                if (e instanceof CopiaEColaRecusado) throw new ErroBanco(502, `Código Pix recusado: ${e.message}`);
                throw e;
            }
        }
        return { txid: String(data?.txid ?? txid), status: String(data?.status ?? 'ATIVA'), pixCopiaECola: copiaECola };
    }

    /** `GET /cob/{txid}` — a prova do pagamento é o que o banco diz AQUI. */
    async consultarCob(txid: string): Promise<CobConsultada> {
        const data = await this.chamar('GET', `/cob/${encodeURIComponent(txid)}`);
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

    /**
     * `PUT /webhook/{chave}` — diz ao banco para onde mandar o aviso de Pix
     * recebido nesta chave. Repetir com o mesmo endereço não muda nada.
     */
    async registrarWebhook(webhookUrl: string): Promise<void> {
        await this.chamar('PUT', `/webhook/${encodeURIComponent(this.cfg.chave)}`, { webhookUrl });
    }

    /** `PATCH /cob/{txid}` — remove uma cobrança ainda ativa (pedido cancelado). */
    async removerCob(txid: string): Promise<void> {
        await this.chamar('PATCH', `/cob/${encodeURIComponent(txid)}`, { status: 'REMOVIDA_PELO_USUARIO_RECEBEDOR' });
    }
}
