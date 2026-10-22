import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Transporte } from './clienteApiPix';

/**
 * Banco de Mentira — a API Pix do Banco Central respondida em processo
 * (2026-10-21). Só existe fora de produção.
 *
 * Para quê: percorrer a jornada inteira da confirmação automática em dev —
 * ligar a conta, "Testar e ativar", vender, o comprador "pagar" numa página
 * nossa, o banco avisar o webhook e o pedido fechar sozinho — sem conta em
 * banco nenhum e sem túnel https. E provar, de passagem, que o núcleo
 * (clienteApiPix + contaBancariaApiService) aceita outro banco só com um
 * perfil novo: este "banco" é o segundo perfil de `perfisBanco.ts`.
 *
 * O que ele imita, no formato do BC: token client_credentials (com escopos),
 * `PUT/GET/PATCH /v2/cob/{txid}`, `PUT/GET/DELETE /v2/webhook/{chave}` e o
 * aviso de Pix recebido (`{ pix: [{ txid, endToEndId, valor, horario }] }`).
 * Regras de brinquedo, documentadas no guia da tela: Client ID terminado em
 * "-send" ganha o escopo `pix.send` (para ver a ativação ser recusada); chave
 * com "errada" é rejeitada na cobrança (como chave de outra conta).
 *
 * Estado em memória, com cópia em `data/pix-simulador.json` para sobreviver
 * ao restart do nodemon (em dev a API reinicia a cada edição de código).
 * Nada aqui é prova de nada: a baixa continua passando pela reconsulta
 * (`conferirNoBanco`) — que, para este banco, pergunta a este mesmo objeto.
 */

export interface CobSimulada {
    txid: string;
    status: 'ATIVA' | 'CONCLUIDA' | 'REMOVIDA_PELO_USUARIO_RECEBEDOR';
    chave: string;
    valor: { original: string };
    calendario: { criacao: string; expiracao: number };
    solicitacaoPagador: string | null;
    loc: { id: number; location: string };
    pixCopiaECola: string;
    pix: { endToEndId: string; txid: string; valor: string; horario: string }[];
}

interface Estado {
    cobs: Record<string, CobSimulada>;
    webhooks: Record<string, string>;
}

function baseApi(): string {
    return (process.env.API_BASE_URL || process.env.PUBLIC_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export class BancoSimulador {
    /** Arquivo onde o estado é copiado (null = só memória; os testes usam null). */
    static arquivo: string | null = path.resolve(__dirname, '../../../../data/pix-simulador.json');
    private static estado: Estado | null = null;
    private static tokens = new Map<string, { expira: number; escopos: string[] }>();

    static disponivel(): boolean {
        return process.env.NODE_ENV !== 'production' && process.env.PIX_BANCO_ATIVO === 'true';
    }

    private static dados(): Estado {
        if (this.estado) return this.estado;
        let lido: Estado | null = null;
        if (this.arquivo) {
            try {
                const bruto = JSON.parse(fs.readFileSync(this.arquivo, 'utf8'));
                if (bruto && typeof bruto === 'object' && bruto.cobs && bruto.webhooks) lido = bruto as Estado;
            } catch { /* primeiro uso ou arquivo inválido: começa vazio */ }
        }
        this.estado = lido ?? { cobs: {}, webhooks: {} };
        return this.estado;
    }

    private static salvar(): void {
        if (!this.arquivo || !this.estado) return;
        try {
            fs.mkdirSync(path.dirname(this.arquivo), { recursive: true });
            fs.writeFileSync(this.arquivo, JSON.stringify(this.estado, null, 2));
        } catch (e) {
            console.warn('[pix-simulador] não consegui gravar o estado:', (e as Error).message);
        }
    }

    /** Zera tudo (testes). */
    static limpar(): void {
        this.estado = { cobs: {}, webhooks: {} };
        this.tokens.clear();
        this.salvar();
    }

    static urlPagar(txid: string): string {
        return `${baseApi()}/pix-simulador/pagar/${encodeURIComponent(txid)}`;
    }

    static cob(txid: string): CobSimulada | null {
        return this.dados().cobs[txid] ?? null;
    }

    /**
     * O comprador tocou em "Pagar" na página do banco de mentira: a cobrança
     * vira CONCLUIDA com um E2E de brinquedo e o banco avisa o webhook
     * registrado para a chave — entregue em processo quando a URL é a nossa
     * (`/webhooks/pix/<token>`), por HTTP se for outra. Devolve null se a
     * cobrança não existe ou não está ativa.
     */
    static async pagar(txid: string): Promise<CobSimulada | null> {
        const cob = this.cob(txid);
        if (!cob || cob.status !== 'ATIVA') return cob;
        const e2e = `E${crypto.randomBytes(16).toString('hex').toUpperCase()}`.slice(0, 32);
        cob.status = 'CONCLUIDA';
        cob.pix = [{ endToEndId: e2e, txid, valor: cob.valor.original, horario: new Date().toISOString() }];
        this.salvar();
        const url = this.dados().webhooks[cob.chave];
        if (url) await this.avisarWebhook(url, { pix: cob.pix.map((p) => ({ ...p, chave: cob.chave })) });
        return cob;
    }

    private static async avisarWebhook(url: string, corpo: unknown): Promise<void> {
        const m = url.match(/\/webhooks\/pix\/([a-f0-9]{64})\/?$/);
        try {
            if (m) {
                const { ContaBancariaApiService } = await import('./contaBancariaApiService');
                await ContaBancariaApiService.receberWebhook(m[1], corpo);
                return;
            }
            const axios = (await import('axios')).default;
            await axios.post(`${url.replace(/\/+$/, '')}/pix`, corpo, { timeout: 5000, validateStatus: () => true });
        } catch (e) {
            console.warn('[pix-simulador] aviso de webhook falhou:', (e as Error).message);
        }
    }

    /** Transporte em processo: recebe o que o ClienteApiPix mandaria pela rede. */
    static transporte: Transporte = async ({ method, url, headers, body }) => {
        if (!BancoSimulador.disponivel()) return { status: 503, data: { nome: 'indisponivel', mensagem: 'O banco de mentira só existe fora de produção' } };
        const p = new URL(url).pathname;
        const dados = BancoSimulador.dados();

        if (method === 'POST' && p === '/oauth/token') {
            const basic = Buffer.from(String(headers.Authorization ?? '').replace(/^Basic /, ''), 'base64').toString();
            const [id = '', secret = ''] = basic.split(':');
            if (id.length < 8 || secret.length < 8) return { status: 401, data: { error: 'invalid_client', error_description: 'Client ID ou Client Secret inválidos' } };
            const escopos = ['cob.write', 'cob.read', 'pix.read', 'webhook.write', 'webhook.read'];
            if (/-send$/i.test(id)) escopos.push('pix.send');
            const token = `sim-${crypto.randomBytes(12).toString('hex')}`;
            BancoSimulador.tokens.set(token, { expira: Date.now() + 3600_000, escopos });
            return { status: 200, data: { access_token: token, token_type: 'Bearer', expires_in: 3600, scope: escopos.join(' ') } };
        }

        const tk = String(headers.Authorization ?? '').replace(/^Bearer /, '');
        const sessao = BancoSimulador.tokens.get(tk);
        if (!sessao || sessao.expira < Date.now()) return { status: 401, data: { nome: 'nao_autorizado', mensagem: 'Token inválido ou vencido' } };

        let m: RegExpMatchArray | null;
        if ((m = p.match(/^\/v2\/cob\/([^/]+)$/))) {
            const txid = decodeURIComponent(m[1]);
            if (method === 'PUT') {
                const b: any = body ?? {};
                if (dados.cobs[txid]) return { status: 400, data: { nome: 'txid_duplicado', mensagem: 'Já existe cobrança com este txid' } };
                const chave = String(b.chave ?? '');
                if (!chave || /errada/i.test(chave)) return { status: 400, data: { nome: 'chave_invalida', mensagem: 'A chave informada não pertence a esta conta' } };
                const original = String(b?.valor?.original ?? '');
                if (!/^\d+\.\d{2}$/.test(original)) return { status: 400, data: { nome: 'valor_invalido', mensagem: 'Valor inválido' } };
                const cob: CobSimulada = {
                    txid, status: 'ATIVA', chave,
                    valor: { original },
                    calendario: { criacao: new Date().toISOString(), expiracao: Number(b?.calendario?.expiracao ?? 3600) },
                    solicitacaoPagador: typeof b.solicitacaoPagador === 'string' ? b.solicitacaoPagador : null,
                    loc: { id: Object.keys(dados.cobs).length + 1, location: BancoSimulador.urlPagar(txid).replace(/^https?:\/\//, '') },
                    // O "QR" é o endereço da página de pagar: lido pelo celular, abre o banco de mentira.
                    pixCopiaECola: BancoSimulador.urlPagar(txid),
                    pix: [],
                };
                dados.cobs[txid] = cob;
                BancoSimulador.salvar();
                return { status: 201, data: cob };
            }
            const cob = dados.cobs[txid];
            if (method === 'GET') return cob ? { status: 200, data: cob } : { status: 404, data: { nome: 'cob_nao_encontrada', mensagem: 'Cobrança não encontrada' } };
            if (method === 'PATCH') {
                if (!cob) return { status: 404, data: { nome: 'cob_nao_encontrada' } };
                if ((body as any)?.status === 'REMOVIDA_PELO_USUARIO_RECEBEDOR') {
                    if (cob.status !== 'ATIVA') return { status: 400, data: { nome: 'status_cobranca_invalido', mensagem: 'Só cobrança ativa pode ser removida' } };
                    cob.status = 'REMOVIDA_PELO_USUARIO_RECEBEDOR';
                    BancoSimulador.salvar();
                }
                return { status: 200, data: cob };
            }
        }
        if ((m = p.match(/^\/v2\/webhook\/([^/]+)$/))) {
            const chave = decodeURIComponent(m[1]);
            if (method === 'PUT') {
                const webhookUrl = String((body as any)?.webhookUrl ?? '');
                if (!/^https?:\/\//i.test(webhookUrl)) return { status: 400, data: { nome: 'webhook_invalido', mensagem: 'webhookUrl inválida' } };
                dados.webhooks[chave] = webhookUrl;
                BancoSimulador.salvar();
                return { status: 201, data: { webhookUrl, chave } };
            }
            if (method === 'GET') return dados.webhooks[chave] ? { status: 200, data: { webhookUrl: dados.webhooks[chave], chave } } : { status: 404, data: { nome: 'webhook_nao_encontrado' } };
            if (method === 'DELETE') { delete dados.webhooks[chave]; BancoSimulador.salvar(); return { status: 204, data: null }; }
        }
        return { status: 404, data: { nome: 'rota_desconhecida', mensagem: p } };
    };
}
