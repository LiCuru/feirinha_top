import axios, { AxiosError } from 'axios';
import crypto from 'crypto';
import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';

/**
 * Melhor Envio — cliente da API (2026-11-29).
 *
 * Cada vendedor (pessoa) ou grupo conecta a PRÓPRIA conta do Melhor Envio por
 * OAuth; a etiqueta é paga com o saldo dessa conta. O dinheiro do frete nunca
 * passa pela plataforma: o comprador paga o frete no Pix para quem vende, e
 * quem vende compra a etiqueta na conta dele.
 *
 * Env-gated: sem as cinco variáveis abaixo a
 * integração não existe (nenhuma tela a oferece, nenhuma chamada sai) e o
 * despacho por transportadora não existe neste servidor (D117).
 *
 *   MELHOR_ENVIO_CLIENT_ID / MELHOR_ENVIO_CLIENT_SECRET
 *       do aplicativo cadastrado no painel do Melhor Envio (Integrações >
 *       Área Dev.). Produção e sandbox têm aplicativos separados.
 *   MELHOR_ENVIO_REDIRECT_URI
 *       a URL de retorno cadastrada no aplicativo, IDÊNTICA (é a rota do
 *       front `/melhor-envio/retorno`).
 *   MELHOR_ENVIO_USER_AGENT
 *       exigido pela API: nome da aplicação + e-mail de contato técnico, ex.
 *       "Feirinha (contato@exemplo.org)". Fica em variável para o e-mail não
 *       morar no código.
 *   MELHOR_ENVIO_TOKEN_KEY
 *       64 caracteres hexadecimais (32 bytes). Cifra os tokens no banco e
 *       assina o `state` do OAuth. Gerar com `openssl rand -hex 32`.
 *   MELHOR_ENVIO_SANDBOX=true (opcional) → sandbox.melhorenvio.com.br.
 *
 * Referência: docs.melhorenvio.com.br (lida em 2026-11-29). O que a
 * documentação NÃO diz e portanto não está aqui: como pedir a coleta no
 * endereço do remetente. A API só INFORMA, por serviço, se há coleta
 * (`additional_services.collect` na cotação; `collect` na etiqueta).
 */

export type DonoConta = { usuarioId: string } | { grupoId: string };

/** Escopos pedidos na autorização — só o que o fluxo usa. */
const ESCOPOS = [
    'shipping-calculate',
    'cart-read',
    'cart-write',
    'shipping-checkout',
    'shipping-generate',
    'shipping-print',
    'shipping-tracking',
    'shipping-cancel',
    'orders-read',
    // 2026-12-13: ler de quem é a conta (GET /api/v2/me), para mostrar em
    // Configurações e avisar da mesma conta conectada em outro lugar.
    'users-read',
].join(' ');

/** Validade do `state` do OAuth: o tempo de a pessoa autorizar no site deles. */
const STATE_TTL_MS = 15 * 60_000;
/** Renova o access token quando faltar menos que isto para vencer. */
const RENOVAR_ANTES_MS = 24 * 3600_000;
/** O refresh token vale 45 dias (documentação). */
const REFRESH_TTL_MS = 45 * 24 * 3600_000;

export interface PacoteME {
    pesoGramas: number;
    alturaCm: number;
    larguraCm: number;
    comprimentoCm: number;
}

export interface ServicoCotado {
    id: number;
    nome: string;
    transportadora: string;
    valor: number;
    prazo_dias: number | null;
    /** O Melhor Envio diz que este serviço busca no endereço do remetente. */
    coleta: boolean;
}

export interface PessoaEtiqueta {
    nome: string;
    telefone: string | null;
    /** CPF (11 dígitos) — pessoa física. */
    cpf: string | null;
    /** CNPJ (14 dígitos) — pessoa jurídica. */
    cnpj: string | null;
    inscricaoEstadual: string | null;
    logradouro: string;
    numero: string;
    complemento: string | null;
    bairro: string;
    cidade: string;
    uf: string;
    cep: string;
}

export interface EtiquetaInput {
    servicoId: number;
    de: PessoaEtiqueta;
    para: PessoaEtiqueta;
    /** Itens da declaração de conteúdo. */
    produtos: Array<{ nome: string; quantidade: number; valorUnitario: number }>;
    pacote: PacoteME;
    /** Chave da NF-e (44 dígitos) → envio comercial; sem ela, declaração de conteúdo. */
    notaFiscalChave: string | null;
    /** O frete foi cotado com seguro. Com nota o seguro entra de qualquer jeito. */
    comSeguro: boolean;
}

/**
 * O despacho de quem vende leva seguro? Sempre, desde a D158 (2026-12-20):
 * a etiqueta só é gerada com a nota fiscal, e com nota o Melhor Envio exige
 * valor segurado igual ao dela. Cotar sem seguro deixaria o frete cobrado
 * de quem compra menor que o custo da etiqueta.
 * Antes (D122) quem vendia só com CPF podia desligar; a chave
 * `despacho_com_seguro` continua no banco, sem efeito.
 */
export function despachoLevaSeguro(_perfilFiscal?: string | null, _chaveDeQuemVende?: boolean): boolean {
    return true;
}

/**
 * O valor segurado de um despacho: a soma dos produtos (sem o frete), com
 * mínimo de R$ 1,00. Vai na cotação do checkout e na etiqueta, com o MESMO
 * número nas duas (2026-12-07). Quem decide SE o despacho leva seguro é
 * `despachoLevaSeguro`; aqui é só a conta. Os motivos:
 *  - com nota fiscal o Melhor Envio exige que o valor segurado seja o valor
 *    da nota ("O valor segurado deve ser o mesmo da nota fiscal (se houver)
 *    e superior ou igual a R$ 1,00"), e recusava a etiqueta com seguro zero;
 *  - cotando sem seguro e comprando a etiqueta com seguro, a etiqueta saía
 *    mais cara que o frete cobrado de quem comprou, e a diferença ficava com
 *    quem vende. No checkout ainda não se sabe se o pedido terá nota, então
 *    o seguro entra sempre.
 */
export function valorSegurado(produtos: Array<{ quantidade: number; valorUnitario: number }>): number {
    const total = produtos.reduce((soma, p) => soma + p.quantidade * p.valorUnitario, 0);
    return Math.max(1, Math.round(total * 100) / 100);
}

function soDigitos(s: string | null | undefined): string {
    return (s ?? '').replace(/\D/g, '');
}

function chave(): Buffer {
    const hex = process.env.MELHOR_ENVIO_TOKEN_KEY ?? '';
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error('MELHOR_ENVIO_TOKEN_KEY ausente ou inválida (64 hex)');
    return Buffer.from(hex, 'hex');
}

/** AES-256-GCM: iv(12) | tag(16) | texto cifrado, em base64. */
export function cifrar(texto: string): string {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', chave(), iv);
    const ct = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

export function decifrar(b64: string): string {
    const buf = Buffer.from(b64, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', chave(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}

function assinar(payload: string): string {
    // Chave derivada: a mesma variável nunca assina e cifra com o mesmo material.
    const k = crypto.createHmac('sha256', chave()).update('melhor-envio-oauth-state').digest();
    return crypto.createHmac('sha256', k).update(payload).digest('base64url');
}

/** Mensagem legível de um erro da API deles (os formatos variam por rota). */
function mensagemDoErro(e: unknown): string {
    const data = (e as AxiosError<any>)?.response?.data;
    if (!data) return 'sem resposta do Melhor Envio';
    if (typeof data === 'string') return data.slice(0, 300);
    const partes: string[] = [];
    const coletar = (v: unknown) => {
        if (typeof v === 'string') partes.push(v);
        else if (Array.isArray(v)) v.forEach(coletar);
        else if (v && typeof v === 'object') Object.values(v).forEach(coletar);
    };
    coletar(data.errors ?? data.error ?? data.message ?? data);
    if (partes.length === 0 && typeof data.message === 'string') partes.push(data.message);
    return [...new Set(partes)].join('; ').slice(0, 300) || 'erro desconhecido';
}

function whereDono(dono: DonoConta) {
    return 'grupoId' in dono ? { grupo_id: dono.grupoId } : { usuario_id: dono.usuarioId };
}

function pessoaParaApi(p: PessoaEtiqueta) {
    return {
        name: p.nome,
        phone: soDigitos(p.telefone) || undefined,
        // Pessoa física manda só o CPF; jurídica, o CNPJ (regra da documentação).
        ...(p.cnpj ? { company_document: soDigitos(p.cnpj) } : { document: soDigitos(p.cpf) }),
        ...(p.cnpj && p.inscricaoEstadual ? { state_register: p.inscricaoEstadual } : {}),
        address: p.logradouro,
        number: p.numero,
        complement: p.complemento ?? undefined,
        district: p.bairro,
        city: p.cidade,
        state_abbr: p.uf,
        country_id: 'BR',
        postal_code: soDigitos(p.cep),
    };
}

function pacoteParaApi(p: PacoteME) {
    return {
        height: Math.max(1, Math.round(p.alturaCm)),
        width: Math.max(1, Math.round(p.larguraCm)),
        length: Math.max(1, Math.round(p.comprimentoCm)),
        // A API recebe quilos.
        weight: Math.max(0.01, Math.round(p.pesoGramas / 10) / 100),
    };
}

export class MelhorEnvioService {
    static isConfigured(): boolean {
        return Boolean(
            process.env.MELHOR_ENVIO_CLIENT_ID &&
                process.env.MELHOR_ENVIO_CLIENT_SECRET &&
                process.env.MELHOR_ENVIO_REDIRECT_URI &&
                process.env.MELHOR_ENVIO_USER_AGENT &&
                /^[0-9a-fA-F]{64}$/.test(process.env.MELHOR_ENVIO_TOKEN_KEY ?? ''),
        );
    }

    static baseUrl(): string {
        return process.env.MELHOR_ENVIO_SANDBOX === 'true'
            ? 'https://sandbox.melhorenvio.com.br'
            : 'https://melhorenvio.com.br';
    }

    private static headers(token?: string) {
        return {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'User-Agent': process.env.MELHOR_ENVIO_USER_AGENT as string,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };
    }

    // ── OAuth ────────────────────────────────────────────────────────────────

    /** `state` assinado: amarra o retorno a quem pediu e a qual conta (pessoa/grupo). */
    static criarState(dono: DonoConta, userId: string): string {
        const alvo = 'grupoId' in dono ? `g:${dono.grupoId}` : `u:${dono.usuarioId}`;
        const payload = Buffer.from(JSON.stringify({ a: alvo, u: userId, e: Date.now() + STATE_TTL_MS })).toString('base64url');
        return `${payload}.${assinar(payload)}`;
    }

    static lerState(state: string, userId: string): DonoConta {
        const [payload, sig] = String(state ?? '').split('.');
        const esperado = payload ? assinar(payload) : '';
        const ok = !!sig && sig.length === esperado.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado));
        if (!ok) throw new ValidationError('Retorno do Melhor Envio inválido — comece a conexão de novo');
        let dados: { a?: string; u?: string; e?: number };
        try { dados = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { dados = {}; }
        if (!dados.a || dados.u !== userId || !dados.e || dados.e < Date.now()) {
            throw new ValidationError('A conexão com o Melhor Envio expirou — comece de novo');
        }
        const [tipo, id] = dados.a.split(':');
        return tipo === 'g' ? { grupoId: id } : { usuarioId: id };
    }

    static urlDeAutorizacao(dono: DonoConta, userId: string): string {
        const q = new URLSearchParams({
            client_id: process.env.MELHOR_ENVIO_CLIENT_ID as string,
            redirect_uri: process.env.MELHOR_ENVIO_REDIRECT_URI as string,
            response_type: 'code',
            state: this.criarState(dono, userId),
            scope: ESCOPOS,
        });
        return `${this.baseUrl()}/oauth/authorize?${q.toString()}`;
    }

    private static async pedirToken(corpo: Record<string, string>) {
        const { data } = await axios.post(
            `${this.baseUrl()}/oauth/token`,
            {
                client_id: process.env.MELHOR_ENVIO_CLIENT_ID,
                client_secret: process.env.MELHOR_ENVIO_CLIENT_SECRET,
                ...corpo,
            },
            { headers: this.headers(), timeout: 15000 },
        );
        if (!data?.access_token || !data?.refresh_token) throw new Error('Melhor Envio não devolveu os tokens');
        const expiraEm = Number(data.expires_in);
        return {
            access_token_cifrado: cifrar(String(data.access_token)),
            refresh_token_cifrado: cifrar(String(data.refresh_token)),
            access_expira_em: new Date(Date.now() + (Number.isFinite(expiraEm) && expiraEm > 0 ? expiraEm : 30 * 24 * 3600) * 1000),
            refresh_expira_em: new Date(Date.now() + REFRESH_TTL_MS),
            updated_at: new Date(),
        };
    }

    /** Troca o `code` do retorno pelos tokens e guarda a conta (substitui a anterior). */
    static async concluirConexao(dono: DonoConta, code: string, userId: string): Promise<void> {
        let tokens;
        try {
            tokens = await this.pedirToken({
                grant_type: 'authorization_code',
                redirect_uri: process.env.MELHOR_ENVIO_REDIRECT_URI as string,
                code,
            });
        } catch (e) {
            console.error('MelhorEnvioService: falha ao trocar o code', mensagemDoErro(e));
            throw new ValidationError('O Melhor Envio não aceitou a autorização — tente conectar de novo');
        }
        const identidade = await this.identidadeDaConta(decifrar(tokens.access_token_cifrado));
        const w = whereDono(dono);
        await prisma.$transaction(async (tx) => {
            await tx.melhorEnvioConta.deleteMany({ where: w });
            await tx.melhorEnvioConta.create({ data: { ...w, ...tokens, ...identidade, conectado_por: userId } });
        });
    }

    /**
     * De quem é a conta que acabou de autorizar (2026-12-13). Falha aqui não
     * derruba a conexão: fica "não identificada" e a tela sugere reconectar.
     */
    private static async identidadeDaConta(accessToken: string): Promise<{ me_conta_id: string | null; me_email: string | null; me_nome: string | null }> {
        const vazio = { me_conta_id: null, me_email: null, me_nome: null };
        try {
            const { data } = await axios.get(`${this.baseUrl()}/api/v2/me`, { headers: this.headers(accessToken), timeout: 15000 });
            const texto = (v: unknown, max: number) => (typeof v === 'string' || typeof v === 'number') && String(v).trim() ? String(v).trim().slice(0, max) : null;
            const nome = [texto(data?.firstname, 120), texto(data?.lastname, 120)].filter(Boolean).join(' ').slice(0, 255) || null;
            return { me_conta_id: texto(data?.id, 64), me_email: texto(data?.email, 255)?.toLowerCase() ?? null, me_nome: nome };
        } catch (e) {
            console.error('MelhorEnvioService: não deu para ler os dados da conta', mensagemDoErro(e));
            return vazio;
        }
    }

    /**
     * Onde mais a MESMA conta do Melhor Envio está conectada (outras pessoas e
     * grupos da Feirinha). Quem pergunta autorizou aquela conta lá no Melhor
     * Envio, então pode saber quem mais usa a carteira dela.
     */
    private static async tambemConectadaEm(meContaId: string, proprioId: string): Promise<{ tipo: 'pessoa' | 'grupo'; nome: string }[]> {
        const outras = await prisma.melhorEnvioConta.findMany({
            where: { me_conta_id: meContaId, id: { not: proprioId }, refresh_expira_em: { gt: new Date() } },
            select: { usuario_id: true, grupo_id: true },
        });
        if (!outras.length) return [];
        const uIds = outras.map((o) => o.usuario_id).filter((x): x is string => !!x);
        const gIds = outras.map((o) => o.grupo_id).filter((x): x is string => !!x);
        const [nomesU, nomesG] = await Promise.all([
            uIds.length ? prisma.usuarioNome.findMany({ where: { usuario_id: { in: uIds } }, orderBy: { timestamp: 'desc' }, select: { usuario_id: true, nome: true } }) : Promise.resolve([]),
            gIds.length ? prisma.grupoNome.findMany({ where: { grupo_id: { in: gIds } }, orderBy: { created_at: 'desc' }, select: { grupo_id: true, nome: true } }) : Promise.resolve([]),
        ]);
        return [
            ...uIds.map((id) => ({ tipo: 'pessoa' as const, nome: nomesU.find((n) => n.usuario_id === id)?.nome ?? 'conta sem nome' })),
            ...gIds.map((id) => ({ tipo: 'grupo' as const, nome: nomesG.find((n) => n.grupo_id === id)?.nome ?? 'grupo sem nome' })),
        ];
    }

    /**
     * Desconecta a conta. D117: sem conta não há despacho, então a chave de
     * despacho do dono é desligada junto (ligar de novo exige reconectar).
     */
    static async desconectar(dono: DonoConta): Promise<void> {
        await prisma.melhorEnvioConta.deleteMany({ where: whereDono(dono) });
        if ('grupoId' in dono) await prisma.grupo.updateMany({ where: { id: dono.grupoId }, data: { envio_correios: false } });
        else await prisma.usuario.updateMany({ where: { id: dono.usuarioId }, data: { envio_correios: false } });
    }

    /**
     * D117 (2026-12-05): o despacho só existe pelo Melhor Envio. Ligar a
     * chave de despacho nas Configurações exige a conta conectada.
     */
    static async exigirConectada(dono: DonoConta): Promise<void> {
        if (!this.isConfigured()) throw new ValidationError('O despacho por transportadora não está disponível neste servidor (falta a integração com o Melhor Envio)');
        if (!(await this.conectada(dono))) throw new ValidationError('Conecte a sua conta do Melhor Envio antes de ligar o despacho: é por ela que o frete é cotado e a etiqueta é gerada');
    }

    /** Em lote, para a vitrine: quais destes donos têm conta conectada e válida agora. */
    static async donosConectados(usuarioIds: string[], grupoIds: string[]): Promise<{ usuarios: Set<string>; grupos: Set<string> }> {
        const out = { usuarios: new Set<string>(), grupos: new Set<string>() };
        if (!this.isConfigured() || (usuarioIds.length === 0 && grupoIds.length === 0)) return out;
        const contas = await prisma.melhorEnvioConta.findMany({
            where: { refresh_expira_em: { gt: new Date() }, OR: [{ usuario_id: { in: usuarioIds } }, { grupo_id: { in: grupoIds } }] },
            select: { usuario_id: true, grupo_id: true },
        });
        for (const c of contas) {
            if (c.grupo_id) out.grupos.add(c.grupo_id);
            else if (c.usuario_id) out.usuarios.add(c.usuario_id);
        }
        return out;
    }

    /** A conta está conectada e ainda dá para renovar (sem falar com a API). */
    static async conectada(dono: DonoConta): Promise<{ desde: Date } | null> {
        if (!this.isConfigured()) return null;
        const c = await prisma.melhorEnvioConta.findFirst({ where: whereDono(dono), select: { created_at: true, refresh_expira_em: true } });
        if (!c || c.refresh_expira_em.getTime() < Date.now()) return null;
        return { desde: c.created_at };
    }

    /**
     * O mesmo que `conectada`, com o que a tela de Configurações mostra
     * (2026-12-13): de quem é a conta do Melhor Envio e onde mais ela está
     * conectada. `conta` null = não identificada (conexão antiga).
     */
    static async conectadaComIdentidade(dono: DonoConta): Promise<{
        desde: Date;
        conta: { email: string | null; nome: string | null } | null;
        tambem_em: { tipo: 'pessoa' | 'grupo'; nome: string }[];
    } | null> {
        if (!this.isConfigured()) return null;
        const c = await prisma.melhorEnvioConta.findFirst({
            where: whereDono(dono),
            select: { id: true, created_at: true, refresh_expira_em: true, me_conta_id: true, me_email: true, me_nome: true },
        });
        if (!c || c.refresh_expira_em.getTime() < Date.now()) return null;
        return {
            desde: c.created_at,
            conta: c.me_conta_id ? { email: c.me_email, nome: c.me_nome } : null,
            tambem_em: c.me_conta_id ? await this.tambemConectadaEm(c.me_conta_id, c.id) : [],
        };
    }

    /** Access token válido da conta (renova quando está perto de vencer). */
    private static async token(dono: DonoConta, forcarRenovacao = false): Promise<string> {
        const c = await prisma.melhorEnvioConta.findFirst({ where: whereDono(dono) });
        const reconectar = new ValidationError('A autorização do Melhor Envio venceu ou foi retirada — conecte a conta de novo em Configurações');
        if (!c) throw new ValidationError('Conecte a conta do Melhor Envio em Configurações para usar a etiqueta');
        if (!forcarRenovacao && c.access_expira_em.getTime() - Date.now() > RENOVAR_ANTES_MS) {
            return decifrar(c.access_token_cifrado);
        }
        if (c.refresh_expira_em.getTime() < Date.now()) throw reconectar;
        try {
            const novos = await this.pedirToken({ grant_type: 'refresh_token', refresh_token: decifrar(c.refresh_token_cifrado) });
            await prisma.melhorEnvioConta.update({ where: { id: c.id }, data: novos });
            return decifrar(novos.access_token_cifrado);
        } catch (e) {
            const status = (e as AxiosError)?.response?.status;
            // 400/401 = refresh recusado (revogado ou vencido). Erro de rede não
            // derruba a conexão: o token atual ainda pode valer.
            if (status === 400 || status === 401) throw reconectar;
            if (c.access_expira_em.getTime() > Date.now()) return decifrar(c.access_token_cifrado);
            throw reconectar;
        }
    }

    /** Chamada autenticada; num 401 renova o token uma vez e repete. */
    private static async chamar<T = any>(dono: DonoConta, metodo: 'get' | 'post' | 'delete', caminho: string, corpo?: unknown): Promise<T> {
        const fazer = async (token: string) =>
            (await axios.request<T>({ method: metodo, url: `${this.baseUrl()}${caminho}`, data: corpo, headers: this.headers(token), timeout: 20000 })).data;
        try {
            return await fazer(await this.token(dono));
        } catch (e) {
            if ((e as AxiosError)?.response?.status !== 401) throw e;
            return await fazer(await this.token(dono, true));
        }
    }

    // ── Cotação ──────────────────────────────────────────────────────────────

    /**
     * Serviços disponíveis para o trecho, já com o preço da CONTA conectada
     * (`custom_price`: é o que a pessoa paga ao comprar a etiqueta). Serviços
     * que a API devolve com erro (não atende o trecho, fora dos limites) ficam
     * de fora. `seguro` = valorSegurado dos produtos. Lança em falha de rede/autorização — quem chama decide o plano B.
     */
    static async cotar(dono: DonoConta, cepOrigem: string, cepDestino: string, pacote: PacoteME, seguro: number): Promise<ServicoCotado[]> {
        const data = await this.chamar<any[]>(dono, 'post', '/api/v2/me/shipment/calculate', {
            from: { postal_code: soDigitos(cepOrigem) },
            to: { postal_code: soDigitos(cepDestino) },
            package: pacoteParaApi(pacote),
            // O mesmo valor segurado que a etiqueta vai levar (valorSegurado).
            options: { insurance_value: seguro, receipt: false, own_hand: false },
        });
        const out: ServicoCotado[] = [];
        for (const s of Array.isArray(data) ? data : []) {
            if (!s || s.error) continue;
            const valor = Number(s.custom_price ?? s.price);
            const id = Number(s.id);
            if (!Number.isInteger(id) || !Number.isFinite(valor) || valor <= 0) continue;
            const prazo = Number(s.custom_delivery_time ?? s.delivery_time);
            out.push({
                id,
                nome: String(s.name ?? ''),
                transportadora: String(s.company?.name ?? ''),
                // Para cima, em centavos: a falta nunca fica com quem despacha.
                valor: Math.ceil(valor * 100) / 100,
                prazo_dias: Number.isFinite(prazo) && prazo > 0 ? prazo : null,
                coleta: s.additional_services?.collect === true,
            });
        }
        return out;
    }

    /**
     * O serviço oferecido ao comprador: o mais barato entre os que buscam no
     * endereço de quem vende; não havendo nenhum com coleta, o mais barato de
     * todos. MELHOR_ENVIO_PREFERIR_COLETA=false → sempre o mais barato.
     */
    static escolher(servicos: ServicoCotado[]): ServicoCotado | null {
        if (servicos.length === 0) return null;
        const porPreco = [...servicos].sort((a, b) => a.valor - b.valor);
        if (process.env.MELHOR_ENVIO_PREFERIR_COLETA === 'false') return porPreco[0];
        return porPreco.find((s) => s.coleta) ?? porPreco[0];
    }

    // ── Etiqueta ─────────────────────────────────────────────────────────────

    /**
     * Compra a etiqueta: carrinho → pagamento com o saldo da conta conectada
     * → geração. Se o pagamento falhar (saldo insuficiente é o caso comum), o
     * item sai do carrinho e o erro volta em português para quem despacha.
     */
    static async comprarEtiqueta(dono: DonoConta, input: EtiquetaInput): Promise<{ ordemId: string; protocolo: string | null; valor: number; coleta: boolean }> {
        const comercial = !!input.notaFiscalChave;
        let item: any;
        try {
            item = await this.chamar(dono, 'post', '/api/v2/me/cart', {
                service: input.servicoId,
                from: pessoaParaApi(input.de),
                to: pessoaParaApi(input.para),
                products: input.produtos.map((p) => ({
                    name: p.nome.slice(0, 100),
                    quantity: String(p.quantidade),
                    unitary_value: p.valorUnitario.toFixed(2),
                })),
                volumes: [pacoteParaApi(input.pacote)],
                options: {
                    // Com nota o seguro é exigência do Melhor Envio, mesmo que o
                    // frete tenha sido cotado sem ele (a tela avisa antes).
                    insurance_value: comercial || input.comSeguro ? valorSegurado(input.produtos) : 0,
                    receipt: false,
                    own_hand: false,
                    reverse: false,
                    non_commercial: !comercial,
                    ...(comercial ? { invoice: { key: input.notaFiscalChave } } : {}),
                },
            });
        } catch (e) {
            if (e instanceof ValidationError) throw e;
            throw new ValidationError(`O Melhor Envio recusou os dados da etiqueta: ${mensagemDoErro(e)}`);
        }
        const ordemId = String(item?.id ?? '');
        if (ordemId.length < 36) throw new ValidationError('O Melhor Envio não devolveu a etiqueta — tente de novo');
        try {
            await this.chamar(dono, 'post', '/api/v2/me/shipment/checkout', { orders: [ordemId] });
        } catch (e) {
            await this.chamar(dono, 'delete', `/api/v2/me/cart/${ordemId}`).catch(() => undefined);
            if (e instanceof ValidationError) throw e;
            throw new ValidationError(
                `O Melhor Envio não concluiu o pagamento da etiqueta (${mensagemDoErro(e)}). ` +
                'Confira o saldo da sua carteira no Melhor Envio e tente de novo.',
            );
        }
        // Paga. Daqui em diante a etiqueta existe: uma falha na geração não
        // pode perder o id — quem chama grava e a geração é refeita ao imprimir.
        await this.gerar(dono, ordemId).catch((e) => console.error('MelhorEnvioService: etiqueta paga, geração pendente', mensagemDoErro(e)));
        const valor = Number(item?.price);
        return {
            ordemId,
            protocolo: item?.protocol ? String(item.protocol).slice(0, 40) : null,
            valor: Number.isFinite(valor) ? Math.round(valor * 100) / 100 : 0,
            coleta: item?.collect === true,
        };
    }

    static async gerar(dono: DonoConta, ordemId: string): Promise<void> {
        await this.chamar(dono, 'post', '/api/v2/me/shipment/generate', { orders: [ordemId] });
    }

    /** Link de impressão PRIVADO: só abre para quem está logado na conta dona da etiqueta. */
    static async linkDeImpressao(dono: DonoConta, ordemId: string): Promise<string> {
        const pedir = () => this.chamar<{ url?: string }>(dono, 'post', '/api/v2/me/shipment/print', { mode: 'private', orders: [ordemId] });
        let r: { url?: string };
        try {
            r = await pedir();
        } catch {
            // Etiqueta paga mas ainda não gerada (a geração falhou na compra).
            await this.gerar(dono, ordemId).catch(() => undefined);
            try { r = await pedir(); } catch (e) {
                if (e instanceof ValidationError) throw e;
                throw new ValidationError(`O Melhor Envio não liberou a impressão: ${mensagemDoErro(e)}`);
            }
        }
        if (!r?.url || !/^https:\/\//.test(r.url)) throw new ValidationError('O Melhor Envio não devolveu o link de impressão');
        return r.url;
    }

    static async rastrear(dono: DonoConta, ordemId: string): Promise<{ status: string | null; rastreio: string | null }> {
        const data = await this.chamar<Record<string, any>>(dono, 'post', '/api/v2/me/shipment/tracking', { orders: [ordemId] });
        const r = data?.[ordemId];
        // Sempre o código DO MELHOR ENVIO (pedido dela, 2026-12-20): é o que
        // o Melhor Rastreio acompanha, qualquer que seja a transportadora.
        // O da transportadora só entra se o Melhor Envio não mandar o dele.
        const codigo = String(r?.melhorenvio_tracking || r?.tracking || '').trim().toUpperCase();
        return {
            status: r?.status ? String(r.status).slice(0, 20) : null,
            // Hífen aceito (2026-12-20): o blog do Melhor Envio mostra código
            // próprio no formato "BUS-123456"; sem ele o código seria descartado.
            rastreio: /^[A-Z0-9][A-Z0-9-]{0,29}$/.test(codigo) ? codigo : null,
        };
    }

    /** Cancela a etiqueta (o valor volta para a carteira da conta, segundo o Melhor Envio, em até 12 h). */
    static async cancelar(dono: DonoConta, ordemId: string): Promise<void> {
        try {
            const pode = await this.chamar<Record<string, any>>(dono, 'post', '/api/v2/me/shipment/cancellable', { orders: [ordemId] });
            if (pode?.[ordemId]?.cancellable === false) {
                throw new ValidationError('O Melhor Envio não permite mais cancelar esta etiqueta (a transportadora já foi avisada ou o pacote já foi postado)');
            }
            await this.chamar(dono, 'post', '/api/v2/me/shipment/cancel', {
                order: { id: ordemId, reason_id: '2', description: 'Cancelado pelo vendedor' },
            });
        } catch (e) {
            if (e instanceof ValidationError) throw e;
            throw new ValidationError(`O Melhor Envio não cancelou a etiqueta: ${mensagemDoErro(e)}`);
        }
    }
}
