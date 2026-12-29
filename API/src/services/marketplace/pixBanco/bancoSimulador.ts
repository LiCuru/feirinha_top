import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Transporte } from './clienteApiPix';

/**
 * Banco de Mentira — a API Pix do Banco Central respondida em processo.
 * Só existe fora de produção, com PIX_BANCO_SIMULADOR=true (D123, 2026-12-09;
 * a primeira versão é de 2026-10-21).
 *
 * Para quê: percorrer em dev a jornada inteira do Pix conferido pelo banco —
 * o grupo vende, o comprador "paga" numa página nossa, a varredura pergunta
 * ao banco e o pedido fecha sozinho — sem conta em banco nenhum.
 *
 * O que ele imita, no formato do BC: token client_credentials (com escopos) e
 * `PUT/GET/PATCH /v2/cob/{txid}` e, desde D164, `PUT /v2/webhook/{chave}`
 * (guarda o endereço de aviso; quem "manda" o aviso é a página de pagar).
 * Regras de brinquedo: Client ID terminado em "-send" ganha o escopo
 * `pix.send` (para ver a ligação ser recusada); terminado em "-semaviso"
 * fica sem `webhook.write`; chave com "errada" é rejeitada na cobrança
 * (como chave de outra conta).
 *
 * Estado em memória, com cópia em `data/pix-simulador.json` para sobreviver
 * ao restart do nodemon (em dev a API reinicia a cada edição de código).
 */

export interface CobSimulada {
    txid: string;
    status: 'ATIVA' | 'CONCLUIDA' | 'REMOVIDA_PELO_USUARIO_RECEBEDOR';
    chave: string;
    valor: { original: string };
    calendario: { criacao: string; expiracao: number };
    solicitacaoPagador: string | null;
    pixCopiaECola: string;
    pix: { endToEndId: string; txid: string; valor: string; horario: string }[];
}

function baseApi(): string {
    // Com túnel, o endereço público da API chega em PIX_BANCO_WEBHOOK_URL_BASE
    // (compose.federacao.tuneis.yaml): a página de pagar abre também no celular.
    return (process.env.API_BASE_URL || process.env.PUBLIC_API_URL || process.env.PIX_BANCO_WEBHOOK_URL_BASE || 'http://localhost:3000').replace(/\/+$/, '');
}

export class BancoSimulador {
    /** Arquivo onde o estado é copiado (null = só memória; os testes usam null). */
    static arquivo: string | null = path.resolve(__dirname, '../../../../data/pix-simulador.json');
    private static cobs: Record<string, CobSimulada> | null = null;
    private static tokens = new Map<string, { expira: number; escopos: string[] }>();
    /** Endereço de aviso cadastrado por chave Pix (só memória: a API recadastra a cada partida). */
    private static webhooks = new Map<string, string>();

    static disponivel(): boolean {
        // Só em development/test, por lista (A05-4, 2026-12-21): antes bastava
        // NÃO ser 'production' — staging, vazio ou erro de digitação ligavam o
        // banco de mentira, cujas rotas são públicas.
        return ['development', 'test'].includes(process.env.NODE_ENV ?? '') && process.env.PIX_BANCO_SIMULADOR === 'true';
    }

    private static dados(): Record<string, CobSimulada> {
        if (this.cobs) return this.cobs;
        let lido: Record<string, CobSimulada> | null = null;
        if (this.arquivo) {
            try {
                const bruto = JSON.parse(fs.readFileSync(this.arquivo, 'utf8'));
                if (bruto && typeof bruto === 'object' && bruto.cobs && typeof bruto.cobs === 'object') lido = bruto.cobs;
            } catch { /* primeiro uso ou arquivo inválido: começa vazio */ }
        }
        this.cobs = lido ?? {};
        return this.cobs;
    }

    private static salvar(): void {
        if (!this.arquivo || !this.cobs) return;
        try {
            fs.mkdirSync(path.dirname(this.arquivo), { recursive: true });
            fs.writeFileSync(this.arquivo, JSON.stringify({ cobs: this.cobs }, null, 2));
        } catch (e) {
            console.warn('[pix-simulador] não consegui gravar o estado:', (e as Error).message);
        }
    }

    /** Zera tudo (testes). */
    static limpar(): void {
        this.cobs = {};
        this.tokens.clear();
        this.webhooks.clear();
        this.salvar();
    }

    static urlPagar(txid: string): string {
        return `${baseApi()}/pix-simulador/pagar/${encodeURIComponent(txid)}`;
    }

    /** O endereço de aviso que a Feirinha cadastrou para esta chave, se cadastrou. */
    static webhookDe(chave: string): string | null {
        return this.webhooks.get(chave) ?? null;
    }

    static cob(txid: string): CobSimulada | null {
        return this.dados()[txid] ?? null;
    }

    /**
     * O comprador tocou em "Pagar" na página do banco de mentira: a cobrança
     * vira CONCLUIDA com um E2E de brinquedo. Quem confirma o pedido é a
     * consulta da Feirinha ao banco, como com um banco de verdade.
     */
    static pagar(txid: string): CobSimulada | null {
        const cob = this.cob(txid);
        if (!cob || cob.status !== 'ATIVA') return cob;
        const e2e = `E${crypto.randomBytes(16).toString('hex').toUpperCase()}`.slice(0, 32);
        cob.status = 'CONCLUIDA';
        cob.pix = [{ endToEndId: e2e, txid, valor: cob.valor.original, horario: new Date().toISOString() }];
        this.salvar();
        return cob;
    }

    /** Transporte em processo: recebe o que o ClienteApiPix mandaria pela rede. */
    static transporte: Transporte = async ({ method, url, headers, body }) => {
        if (!BancoSimulador.disponivel()) return { status: 503, data: { nome: 'indisponivel', mensagem: 'O banco de mentira só existe fora de produção' } };
        const p = new URL(url).pathname;
        const cobs = BancoSimulador.dados();

        if (method === 'POST' && p === '/oauth/token') {
            const basic = Buffer.from(String(headers.Authorization ?? '').replace(/^Basic /, ''), 'base64').toString();
            const [id = '', secret = ''] = basic.split(':');
            if (id.length < 8 || secret.length < 8) return { status: 401, data: { error: 'invalid_client', error_description: 'Client ID ou Client Secret inválidos' } };
            const escopos = ['cob.write', 'cob.read'];
            if (/-send$/i.test(id)) escopos.push('pix.send');
            const pedidos = new URLSearchParams(String(body)).get('scope')?.split(' ') ?? [];
            if (pedidos.includes('webhook.write') && !/-semaviso$/i.test(id)) escopos.push('webhook.write');
            const token = `sim-${crypto.randomBytes(12).toString('hex')}`;
            BancoSimulador.tokens.set(token, { expira: Date.now() + 3600_000, escopos });
            return { status: 200, data: { access_token: token, token_type: 'Bearer', expires_in: 3600, scope: escopos.join(' ') } };
        }

        const tk = String(headers.Authorization ?? '').replace(/^Bearer /, '');
        const sessao = BancoSimulador.tokens.get(tk);
        if (!sessao || sessao.expira < Date.now()) return { status: 401, data: { nome: 'nao_autorizado', mensagem: 'Token inválido ou vencido' } };

        const w = p.match(/^\/v2\/webhook\/([^/]+)$/);
        if (w && method === 'PUT') {
            if (!sessao.escopos.includes('webhook.write')) return { status: 403, data: { nome: 'acesso_negado', mensagem: 'A credencial não tem a permissão webhook.write' } };
            const webhookUrl = String((body as any)?.webhookUrl ?? '');
            if (!/^https?:\/\//i.test(webhookUrl)) return { status: 400, data: { nome: 'webhook_invalido', mensagem: 'webhookUrl inválida' } };
            BancoSimulador.webhooks.set(decodeURIComponent(w[1]), webhookUrl);
            return { status: 200, data: { webhookUrl } };
        }

        const m = p.match(/^\/v2\/cob\/([^/]+)$/);
        if (m) {
            const txid = decodeURIComponent(m[1]);
            if (method === 'PUT') {
                const b: any = body ?? {};
                if (cobs[txid]) return { status: 400, data: { nome: 'txid_duplicado', mensagem: 'Já existe cobrança com este txid' } };
                const chave = String(b.chave ?? '');
                if (!chave || /errada/i.test(chave)) return { status: 400, data: { nome: 'chave_invalida', mensagem: 'A chave informada não pertence a esta conta' } };
                const original = String(b?.valor?.original ?? '');
                if (!/^\d+\.\d{2}$/.test(original)) return { status: 400, data: { nome: 'valor_invalido', mensagem: 'Valor inválido' } };
                const cob: CobSimulada = {
                    txid, status: 'ATIVA', chave,
                    valor: { original },
                    calendario: { criacao: new Date().toISOString(), expiracao: Number(b?.calendario?.expiracao ?? 3600) },
                    solicitacaoPagador: typeof b.solicitacaoPagador === 'string' ? b.solicitacaoPagador : null,
                    // O "QR" é o endereço da página de pagar: lido pelo celular, abre o banco de mentira.
                    pixCopiaECola: BancoSimulador.urlPagar(txid),
                    pix: [],
                };
                cobs[txid] = cob;
                BancoSimulador.salvar();
                return { status: 201, data: cob };
            }
            const cob = cobs[txid];
            if (!cob) return { status: 404, data: { nome: 'cob_nao_encontrada', mensagem: 'Cobrança não encontrada' } };
            if (method === 'GET') return { status: 200, data: cob };
            if (method === 'PATCH') {
                if ((body as any)?.status === 'REMOVIDA_PELO_USUARIO_RECEBEDOR') {
                    if (cob.status !== 'ATIVA') return { status: 400, data: { nome: 'status_cobranca_invalido', mensagem: 'Só cobrança ativa pode ser removida' } };
                    cob.status = 'REMOVIDA_PELO_USUARIO_RECEBEDOR';
                    BancoSimulador.salvar();
                }
                return { status: 200, data: cob };
            }
        }
        return { status: 404, data: { nome: 'rota_desconhecida', mensagem: p } };
    };
}
