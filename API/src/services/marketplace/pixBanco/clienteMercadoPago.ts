import https from 'https';
import type { Ambiente, PerfilBanco } from './perfisBanco';
import { ErroBanco, transporteAxios, type CredenciaisBanco, type Transporte, type TokenBanco, type CobCriada, type CobConsultada } from './clienteApiPix';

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
const TIMEOUT_MS = 15_000;

/** O Mercado Pago exige um e-mail de pagador no Pix; sem o do comprador, um genérico da plataforma. */
export function emailPagadorPadrao(): string {
    return process.env.PIX_EMAIL_PAGADOR_PADRAO || 'comprador@feirinhatop.com';
}

export class ClienteMercadoPago {
    private agente = new https.Agent({ keepAlive: true });
    private token: TokenBanco | null = null;
    private webhookGuardado: string | null = null;

    constructor(
        private readonly perfil: PerfilBanco,
        private readonly ambiente: Ambiente,
        private readonly cred: CredenciaisBanco,
        private readonly transporte: Transporte = transporteAxios,
    ) {}

    get base(): string { return this.perfil.base[this.ambiente]; }

    private async chamar(method: 'GET' | 'POST' | 'PUT', caminho: string, body?: unknown, extra: Record<string, string> = {}): Promise<any> {
        const r = await this.transporte({
            method, url: `${this.base}${caminho}`, body,
            headers: { Authorization: `Bearer ${this.cred.clientSecret}`, 'Content-Type': 'application/json', ...extra },
            agent: this.agente,
        });
        if (r.status < 200 || r.status >= 300) {
            const msg = r.status === 401 || r.status === 403
                ? 'O Mercado Pago não aceitou o Access Token'
                : String(r.data?.message ?? r.data?.error ?? `Mercado Pago respondeu ${r.status}`);
            throw new ErroBanco(r.status, msg, r.data);
        }
        return r.data;
    }

    /** `GET /users/me`: prova que o token vale e diz de quem é a conta. */
    async obterToken(): Promise<TokenBanco> {
        if (this.token && this.token.expiraEm > Date.now()) return this.token;
        const tk = this.cred.clientSecret;
        if (!/^(APP_USR|TEST)-/.test(tk)) throw new ErroBanco(401, 'Access Token do Mercado Pago inválido: deve começar com APP_USR- (produção) ou TEST- (testes)');
        if (this.ambiente === 'producao' && tk.startsWith('TEST-')) throw new ErroBanco(401, 'Este é um token de TESTE do Mercado Pago; em produção use o Access Token de produção (APP_USR-…)');
        const me = await this.chamar('GET', '/users/me');
        const conta = [me?.nickname, me?.id != null ? `#${me.id}` : null].filter(Boolean).join(' ') || null;
        this.token = { accessToken: tk, expiraEm: Date.now() + 10 * 60_000, escopos: [], conta };
        return this.token;
    }

    /** `POST /v1/payments` (Pix) com o NOSSO txid em `external_reference`; idempotente pelo txid. */
    async criarCob(txid: string, c: { valor: string; chave: string; expiracaoSegundos: number; solicitacaoPagador?: string | null; webhookUrl?: string | null; pagadorEmail?: string | null }): Promise<CobCriada> {
        const expira = new Date(Date.now() + Math.max(60, c.expiracaoSegundos) * 1000);
        const body: Record<string, unknown> = {
            transaction_amount: Number(c.valor),
            description: (c.solicitacaoPagador ?? 'Feirinha Top').slice(0, 250),
            payment_method_id: 'pix',
            external_reference: txid,
            payer: { email: (c.pagadorEmail || emailPagadorPadrao()).slice(0, 254) },
            date_of_expiration: expira.toISOString().replace('Z', '-00:00'),
        };
        if (c.webhookUrl) body.notification_url = c.webhookUrl;
        const data = await this.chamar('POST', '/v1/payments', body, { 'X-Idempotency-Key': txid });
        const copiaECola: string = data?.point_of_interaction?.transaction_data?.qr_code ?? '';
        if (!copiaECola) throw new ErroBanco(502, 'O Mercado Pago criou o pagamento mas não devolveu o código Pix (copia e cola)', data);
        return {
            txid,
            status: this.statusCob(data?.status),
            locId: null,
            location: data?.id != null ? String(data.id) : null,
            pixCopiaECola: copiaECola,
        };
    }

    private statusCob(s: unknown): string {
        if (s === 'approved') return 'CONCLUIDA';
        if (s === 'cancelled' || s === 'rejected' || s === 'refunded' || s === 'charged_back') return 'REMOVIDA_PELO_PSP';
        return 'ATIVA';
    }

    private async pagamentoPorTxid(txid: string): Promise<any | null> {
        const data = await this.chamar('GET', `/v1/payments/search?external_reference=${encodeURIComponent(txid)}&sort=date_created&criteria=desc`);
        const lista: any[] = Array.isArray(data?.results) ? data.results : [];
        // O mais recente que não foi cancelado; senão o mais recente.
        return lista.find((p) => p?.status !== 'cancelled') ?? lista[0] ?? null;
    }

    /** A prova: o que o Mercado Pago diz AQUI, nunca o corpo do aviso. */
    async consultarCob(txid: string): Promise<CobConsultada> {
        const p = await this.pagamentoPorTxid(txid);
        if (!p) throw new ErroBanco(404, 'Pagamento não encontrado no Mercado Pago');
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

    async cancelarCob(txid: string): Promise<void> {
        const p = await this.pagamentoPorTxid(txid);
        if (!p || p.status !== 'pending') return;
        await this.chamar('PUT', `/v1/payments/${encodeURIComponent(String(p.id))}`, { status: 'cancelled' });
    }

    /** Não há registro por conta: a URL vai em cada pagamento (`notification_url`). */
    async registrarWebhook(_chave: string, webhookUrl: string): Promise<{ webhookUrl: string }> {
        this.webhookGuardado = webhookUrl;
        return { webhookUrl };
    }
    async consultarWebhook(_chave: string): Promise<{ webhookUrl: string | null }> {
        return { webhookUrl: this.webhookGuardado };
    }
    async removerWebhook(_chave: string): Promise<void> { this.webhookGuardado = null; }

    /**
     * O aviso do Mercado Pago: `{ type: 'payment', data: { id } }` no corpo, ou
     * `?type=payment&data.id=…` na URL. O txid é o external_reference do
     * pagamento — lido aqui, com o token da conta.
     */
    async txidsDoWebhook(corpo: any): Promise<string[]> {
        const tipo = corpo?.type ?? corpo?.topic ?? '';
        if (tipo && tipo !== 'payment') return [];
        const id = corpo?.data?.id ?? corpo?.['data.id'] ?? corpo?.id ?? corpo?.resource;
        if (id == null || id === '') return [];
        const idTexto = String(id).replace(/^.*\//, '');
        if (!/^\d+$/.test(idTexto)) return [];
        try {
            const p = await this.chamar('GET', `/v1/payments/${idTexto}`);
            const ref = typeof p?.external_reference === 'string' ? p.external_reference : '';
            return ref ? [ref] : [];
        } catch {
            return [];
        }
    }
}

export const TIMEOUT_MERCADO_PAGO_MS = TIMEOUT_MS;
