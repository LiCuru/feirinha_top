import axios, { AxiosError } from 'axios';
import crypto from 'crypto';
import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import type { DonoConta } from './melhorEnvioService';

/**
 * Uber Direct — cliente da API (2026-11-29).
 *
 * Cada vendedor (pessoa) ou grupo cadastra as credenciais da PRÓPRIA conta
 * do Uber Direct. Num pedido de Entrega na cidade, quem pode dar a baixa pede
 * o entregador pelo pedido; a Uber cobra a corrida na conta cadastrada. O
 * dinheiro do frete nunca passa pela plataforma: o comprador paga a taxa de
 * entrega no Pix para quem vende, e quem vende paga a Uber.
 *
 * Diferente do Melhor Envio, a Uber NÃO tem tela de "autorizar o site": a
 * documentação só descreve `client_credentials`. Por isso a pessoa copia do
 * painel do Uber Direct (aba Developer) três valores — Customer ID, Client ID
 * e Client Secret — e cola em Configurações. Ficam cifrados no banco.
 *
 * Env-gated: sem UBER_DIRECT_TOKEN_KEY a integração não existe (nenhuma tela
 * a oferece, nenhuma chamada sai).
 *
 *   UBER_DIRECT_TOKEN_KEY
 *       64 caracteres hexadecimais (32 bytes). Cifra as credenciais e o token
 *       no banco. Gerar com `openssl rand -hex 32`.
 *   UBER_DIRECT_ROBO=true (opcional, só para teste)
 *       pede o "Robo Courier" da Uber: um entregador simulado que percorre os
 *       estados sozinho. Só faz sentido com credenciais de teste.
 *
 * Teste e produção usam o MESMO endereço (api.uber.com); o que muda são as
 * credenciais (o painel deles tem o modo de teste).
 *
 * Referência: developer.uber.com/docs/deliveries (lida em 2026-11-29). A
 * página de referência dos campos não abriu na leitura; os nomes dos campos
 * vêm dos exemplos das páginas de guia. Nada foi exercitado contra a Uber de
 * verdade.
 */

const TOKEN_URL = 'https://auth.uber.com/oauth/v2/token';
const API_URL = 'https://api.uber.com/v1';
/** Renova o token quando faltar menos que isto para vencer (ele vale 30 dias). */
const RENOVAR_ANTES_MS = 24 * 3600_000;

export interface CredenciaisUber {
    customer_id: string;
    client_id: string;
    client_secret: string;
}

/** Ponto de coleta ou de entrega. */
export interface PontoUber {
    nome: string;
    /** E.164 (+55...). */
    telefone: string;
    logradouro: string;
    complemento: string | null;
    bairro: string | null;
    cidade: string;
    uf: string;
    cep: string;
}

export interface CotacaoUber {
    quoteId: string;
    /** Em reais. */
    valor: number;
    expiraEm: string | null;
    /** Minutos estimados até a entrega. */
    minutos: number | null;
}

export interface EntregaUber {
    id: string;
    status: string;
    rastreioUrl: string | null;
    /** Em reais (o que a Uber cobra pela corrida). */
    valor: number | null;
    entregador: string | null;
}

export interface PedidoUberInput {
    quoteId?: string | null;
    de: PontoUber;
    para: PontoUber;
    itens: Array<{ nome: string; quantidade: number; pesoGramas: number | null; valorUnitario: number }>;
    /** Identificador nosso (o id do pedido) e a chave que impede corrida dupla. */
    externalId: string;
    idempotencia: string;
    observacaoEntrega?: string | null;
}

function chave(): Buffer {
    const hex = process.env.UBER_DIRECT_TOKEN_KEY ?? '';
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error('UBER_DIRECT_TOKEN_KEY ausente ou inválida (64 hex)');
    return Buffer.from(hex, 'hex');
}

/** AES-256-GCM: iv(12) | tag(16) | texto cifrado, em base64. */
export function cifrarUber(texto: string): string {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', chave(), iv);
    const ct = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

export function decifrarUber(b64: string): string {
    const buf = Buffer.from(b64, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', chave(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}

/** Telefone brasileiro em E.164; null quando não dá para montar. */
export function telefoneE164(t: string | null | undefined): string | null {
    let d = (t ?? '').replace(/\D/g, '');
    if (d.length === 10 || d.length === 11) d = `55${d}`;
    return d.length === 12 || d.length === 13 ? `+${d}` : null;
}

function whereDono(dono: DonoConta) {
    return 'grupoId' in dono ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId };
}

/** Mensagem legível de um erro da API deles. */
function mensagemDoErro(e: unknown): string {
    const data = (e as AxiosError<any>)?.response?.data;
    if (!data) return 'sem resposta da Uber';
    if (typeof data === 'string') return data.slice(0, 300);
    const partes = [data.message, data.error_description, data.error, data.code].filter((v) => typeof v === 'string' && v);
    const detalhes = data.metadata && typeof data.metadata === 'object'
        ? Object.entries(data.metadata).map(([k, v]) => `${k}: ${String(v)}`)
        : [];
    return [...new Set([...partes, ...detalhes])].join('; ').slice(0, 300) || 'erro desconhecido';
}

/**
 * O endereço no formato estruturado que a Uber recomenda: um texto JSON
 * dentro do JSON. O cadastro de endereço do site não tem campo de número (a
 * pessoa escreve número e apartamento no complemento), então rua e
 * complemento vão como duas linhas de `street_address`.
 */
export function enderecoUber(p: PontoUber): string {
    const linhas = [p.logradouro, [p.complemento, p.bairro].filter(Boolean).join(' - ')].map((l) => (l ?? '').trim()).filter(Boolean);
    return JSON.stringify({
        street_address: linhas,
        city: p.cidade,
        state: p.uf,
        zip_code: p.cep.replace(/\D/g, ''),
        country: 'BR',
    });
}

function lerEntrega(d: any): EntregaUber {
    const fee = Number(d?.fee);
    const url = typeof d?.tracking_url === 'string' && /^https:\/\//.test(d.tracking_url) ? d.tracking_url.slice(0, 500) : null;
    return {
        id: String(d?.id ?? ''),
        status: String(d?.status ?? 'pending').slice(0, 30),
        rastreioUrl: url,
        valor: Number.isFinite(fee) && fee >= 0 ? Math.round(fee) / 100 : null,
        entregador: typeof d?.courier?.name === 'string' && d.courier.name ? d.courier.name.slice(0, 80) : null,
    };
}

export class UberDirectService {
    static isConfigured(): boolean {
        return /^[0-9a-fA-F]{64}$/.test(process.env.UBER_DIRECT_TOKEN_KEY ?? '');
    }

    private static async pedirToken(cred: CredenciaisUber): Promise<{ token: string; expiraEm: Date }> {
        const corpo = new URLSearchParams({
            client_id: cred.client_id,
            client_secret: cred.client_secret,
            grant_type: 'client_credentials',
            scope: 'eats.deliveries',
        });
        const { data } = await axios.post(TOKEN_URL, corpo.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            timeout: 15000,
        });
        if (!data?.access_token) throw new Error('A Uber não devolveu o token');
        const s = Number(data.expires_in);
        return {
            token: String(data.access_token),
            expiraEm: new Date(Date.now() + (Number.isFinite(s) && s > 0 ? s : 30 * 24 * 3600) * 1000),
        };
    }

    /**
     * Guarda as credenciais da conta (substitui as anteriores). Antes de
     * gravar, pede um token à Uber: credencial errada é recusada na hora, e
     * não só no primeiro pedido de entrega.
     */
    static async conectar(dono: DonoConta, entrada: CredenciaisUber, userId: string): Promise<void> {
        const cred: CredenciaisUber = {
            customer_id: String(entrada.customer_id ?? '').trim(),
            client_id: String(entrada.client_id ?? '').trim(),
            client_secret: String(entrada.client_secret ?? '').trim(),
        };
        if (!/^[0-9a-fA-F-]{32,36}$/.test(cred.customer_id)) throw new ValidationError('O Customer ID não parece válido — copie o valor da aba Developer do painel do Uber Direct');
        if (cred.client_id.length < 8 || cred.client_id.length > 200) throw new ValidationError('Informe o Client ID do painel do Uber Direct');
        if (cred.client_secret.length < 8 || cred.client_secret.length > 300) throw new ValidationError('Informe o Client Secret do painel do Uber Direct');
        let t;
        try {
            t = await this.pedirToken(cred);
        } catch (e) {
            console.error('UberDirectService: credenciais recusadas', mensagemDoErro(e));
            throw new ValidationError('A Uber não aceitou estas credenciais — confira o Client ID e o Client Secret no painel do Uber Direct');
        }
        const w = whereDono(dono);
        await prisma.$transaction(async (tx) => {
            await tx.uberDirectConta.deleteMany({ where: w });
            await tx.uberDirectConta.create({
                data: {
                    ...w,
                    credenciais_cifradas: cifrarUber(JSON.stringify(cred)),
                    access_token_cifrado: cifrarUber(t.token),
                    access_expira_em: t.expiraEm,
                    conectado_por: userId,
                },
            });
        });
    }

    static async desconectar(dono: DonoConta): Promise<void> {
        await prisma.uberDirectConta.deleteMany({ where: whereDono(dono) });
    }

    /** Há credenciais cadastradas (sem falar com a API). */
    static async conectada(dono: DonoConta): Promise<{ desde: Date } | null> {
        if (!this.isConfigured()) return null;
        const c = await prisma.uberDirectConta.findFirst({ where: whereDono(dono), select: { created_at: true } });
        return c ? { desde: c.created_at } : null;
    }

    /** Credenciais + token válido (o token não se renova: pede-se outro). */
    private static async acesso(dono: DonoConta, forcar = false): Promise<{ customerId: string; token: string }> {
        const c = await prisma.uberDirectConta.findFirst({ where: whereDono(dono) });
        if (!c) throw new ValidationError('Cadastre a conta do Uber Direct em Configurações para pedir o entregador');
        let cred: CredenciaisUber;
        try { cred = JSON.parse(decifrarUber(c.credenciais_cifradas)); } catch {
            throw new ValidationError('As credenciais do Uber Direct não puderam ser lidas — cadastre a conta de novo em Configurações');
        }
        if (!forcar && c.access_token_cifrado && c.access_expira_em && c.access_expira_em.getTime() - Date.now() > RENOVAR_ANTES_MS) {
            return { customerId: cred.customer_id, token: decifrarUber(c.access_token_cifrado) };
        }
        try {
            const t = await this.pedirToken(cred);
            await prisma.uberDirectConta.update({
                where: { id: c.id },
                data: { access_token_cifrado: cifrarUber(t.token), access_expira_em: t.expiraEm, updated_at: new Date() },
            });
            return { customerId: cred.customer_id, token: t.token };
        } catch (e) {
            const status = (e as AxiosError)?.response?.status;
            if (status === 400 || status === 401) {
                throw new ValidationError('A Uber recusou as credenciais cadastradas — cadastre a conta do Uber Direct de novo em Configurações');
            }
            // Erro de rede: o token atual ainda pode valer.
            if (!forcar && c.access_token_cifrado && c.access_expira_em && c.access_expira_em.getTime() > Date.now()) {
                return { customerId: cred.customer_id, token: decifrarUber(c.access_token_cifrado) };
            }
            throw new ValidationError('Não foi possível falar com a Uber agora — tente de novo em instantes');
        }
    }

    /** Chamada autenticada; num 401 pede outro token uma vez e repete. */
    private static async chamar<T = any>(dono: DonoConta, metodo: 'get' | 'post', caminho: string, corpo?: unknown): Promise<T> {
        const fazer = async (a: { customerId: string; token: string }) =>
            (await axios.request<T>({
                method: metodo,
                url: `${API_URL}/customers/${a.customerId}${caminho}`,
                data: corpo,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${a.token}` },
                timeout: 20000,
            })).data;
        try {
            return await fazer(await this.acesso(dono));
        } catch (e) {
            if ((e as AxiosError)?.response?.status !== 401) throw e;
            return await fazer(await this.acesso(dono, true));
        }
    }

    /** Quanto a Uber cobra por esta corrida agora. A cotação vale 15 minutos. */
    static async cotar(dono: DonoConta, de: PontoUber, para: PontoUber): Promise<CotacaoUber> {
        let d: any;
        try {
            d = await this.chamar(dono, 'post', '/delivery_quotes', {
                pickup_address: enderecoUber(de),
                dropoff_address: enderecoUber(para),
                pickup_phone_number: de.telefone,
                dropoff_phone_number: para.telefone,
            });
        } catch (e) {
            if (e instanceof ValidationError) throw e;
            throw new ValidationError(`A Uber não cotou esta entrega: ${mensagemDoErro(e)}`);
        }
        const fee = Number(d?.fee);
        if (!d?.id || !Number.isFinite(fee) || fee < 0) throw new ValidationError('A Uber não devolveu o valor da corrida — tente de novo');
        const min = Number(d.duration);
        return {
            quoteId: String(d.id),
            valor: Math.round(fee) / 100,
            expiraEm: typeof d.expires === 'string' ? d.expires : null,
            minutos: Number.isFinite(min) && min > 0 ? Math.round(min) : null,
        };
    }

    /** Pede o entregador. A partir daqui a Uber pode cobrar. */
    static async pedir(dono: DonoConta, input: PedidoUberInput): Promise<EntregaUber> {
        const totalCentavos = Math.round(input.itens.reduce((s, i) => s + i.valorUnitario * i.quantidade, 0) * 100);
        let d: any;
        try {
            d = await this.chamar(dono, 'post', '/deliveries', {
                ...(input.quoteId ? { quote_id: input.quoteId } : {}),
                pickup_name: input.de.nome.slice(0, 100),
                pickup_address: enderecoUber(input.de),
                pickup_phone_number: input.de.telefone,
                dropoff_name: input.para.nome.slice(0, 100),
                dropoff_address: enderecoUber(input.para),
                dropoff_phone_number: input.para.telefone,
                ...(input.observacaoEntrega ? { dropoff_notes: input.observacaoEntrega.slice(0, 280) } : {}),
                manifest_items: input.itens.map((i) => ({
                    name: i.nome.slice(0, 100),
                    quantity: i.quantidade,
                    size: 'small',
                    ...(i.pesoGramas ? { weight: Math.round(i.pesoGramas) } : {}),
                    price: Math.round(i.valorUnitario * 100),
                })),
                manifest_total_value: totalCentavos,
                manifest_reference: input.externalId.slice(0, 8),
                external_id: input.externalId,
                idempotency_key: input.idempotencia,
                // Ninguém em casa: o entregador devolve a quem vende (é comida).
                undeliverable_action: 'return',
                ...(process.env.UBER_DIRECT_ROBO === 'true'
                    ? { test_specifications: { robo_courier_specification: { mode: 'auto' } } }
                    : {}),
            });
        } catch (e) {
            if (e instanceof ValidationError) throw e;
            throw new ValidationError(`A Uber não aceitou o pedido de entrega: ${mensagemDoErro(e)}`);
        }
        const entrega = lerEntrega(d);
        if (!entrega.id) throw new ValidationError('A Uber não devolveu o pedido de entrega — confira no painel do Uber Direct antes de tentar de novo');
        return entrega;
    }

    static async consultar(dono: DonoConta, entregaId: string): Promise<EntregaUber> {
        try {
            return lerEntrega(await this.chamar(dono, 'get', `/deliveries/${encodeURIComponent(entregaId)}`));
        } catch (e) {
            if (e instanceof ValidationError) throw e;
            throw new ValidationError(`A Uber não informou a entrega: ${mensagemDoErro(e)}`);
        }
    }

    /** Cancela a corrida. A Uber pode cobrar taxa conforme o momento. */
    static async cancelar(dono: DonoConta, entregaId: string): Promise<void> {
        try {
            await this.chamar(dono, 'post', `/deliveries/${encodeURIComponent(entregaId)}/cancel`, {});
        } catch (e) {
            if (e instanceof ValidationError) throw e;
            throw new ValidationError(`A Uber não cancelou a entrega: ${mensagemDoErro(e)}`);
        }
    }
}
