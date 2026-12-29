import fs from 'fs';
import { bancoDoEndereco, nomesDosBancosAceitos } from './bancosAceitos';

/**
 * Configuração do "Pix conferido pelo banco" (D123, 2026-12-09).
 *
 * Tudo vem de variável de ambiente, escrita por quem faz o deploy — não há
 * tela, rota nem tabela que ligue isto, e a credencial do banco NUNCA vai
 * para o banco de dados. Sem as variáveis, o sistema fica exatamente como
 * sempre foi: Pix estático, comprovante e baixa de quem vende.
 *
 * Quantas contas quiser (D124, 2026-12-09): cada conta é um bloco de
 * variáveis com o mesmo número — PIX_BANCO_1_*, PIX_BANCO_2_*, … — e tem UM
 * dono: um grupo (PIX_BANCO_1_GRUPO_ID) ou uma pessoa que vende em nome
 * próprio (PIX_BANCO_1_USUARIO_ID). O bloco sem número (PIX_BANCO_GRUPO_ID…)
 * continua valendo como mais uma conta. Um bloco com erro não liga e não
 * derruba os outros.
 *
 * Aviso do banco (webhook, D164, 2026-12-25): opcional, por conta, ligado por
 * PIX_BANCO_<n>_WEBHOOK_SEGREDO. Ver pixBancoAvisoService.ts.
 *
 * O banco precisa falar a API Pix do Banco Central (cob imediata). O que muda
 * de banco para banco — endereços, como pedir o token, cabeçalhos — também
 * entra por variável, então não há lista de bancos no código.
 */

export interface DonoConta { tipo: 'grupo' | 'usuario'; id: string }

export interface ConfigPixBanco {
    /** Como a conta aparece no log: "PIX_BANCO_2" (nunca traz segredo). */
    rotulo: string;
    /** De quem é a conta: só os pedidos DESTE grupo/pessoa nascem nela. */
    dono: DonoConta;
    chave: string;
    /** Base da API Pix, já com a versão (ex.: https://…/v2). Sem barra no fim. */
    urlApi: string;
    urlToken: string;
    clientId: string;
    clientSecret: string;
    certificado: Buffer;
    certificadoSenha: string | null;
    /** Como o corpo do pedido de token vai: formulário (padrão OAuth2) ou JSON. */
    tokenFormato: 'form' | 'json';
    /** Onde vão Client ID/Secret: cabeçalho Basic (padrão) ou no corpo. */
    tokenCredencial: 'basic' | 'corpo';
    /** Escopos PEDIDOS ao banco no token. */
    escopos: string[];
    cabecalhos: Record<string, string>;
    simulador: boolean;
    /**
     * Tarifa que o banco cobra por Pix recebido pela API, em % (2026-12-22).
     * 0 = não informada: Finanças não mostra tarifa para esta conta.
     */
    tarifaPercentual: number;
    /**
     * Segredo do endereço de aviso (webhook) desta conta (D164). null = a conta
     * não recebe aviso; só a pergunta periódica ao banco.
     */
    webhookSegredo: string | null;
}

/** A lista é fixa no código. Nenhuma variável pode ampliá-la. */
export const ESCOPOS_NECESSARIOS = ['cob.write', 'cob.read'] as const;
export const ESCOPO_DO_WEBHOOK = 'webhook.write';

export function escoposPermitidos(webhookSegredo: string | null): string[] {
    return webhookSegredo ? [...ESCOPOS_NECESSARIOS, ESCOPO_DO_WEBHOOK] : [...ESCOPOS_NECESSARIOS];
}

/** Segredo do endereço de aviso: 32 a 128 letras, números, `-` ou `_`. */
export const WEBHOOK_SEGREDO_RE = /^[A-Za-z0-9_-]{32,128}$/;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function env(nome: string): string {
    return (process.env[nome] ?? '').trim();
}

/** Valor direto ou, com o sufixo _ARQUIVO, o conteúdo de um arquivo (docker secret). */
function envOuArquivo(nome: string): string {
    const direto = env(nome);
    if (direto) return direto;
    const caminho = env(`${nome}_ARQUIVO`);
    if (!caminho) return '';
    return fs.readFileSync(caminho, 'utf8').trim();
}

function lista(nome: string, padrao: string[]): string[] {
    const v = env(nome);
    // "nenhum": não mandar o campo (há banco cujo pedido de token não leva escopo).
    if (v.toLowerCase() === 'nenhum') return [];
    return v ? v.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean) : padrao;
}

export type LeituraConfig =
    | { estado: 'desligado' }
    | { estado: 'invalido'; problemas: string[] }
    | { estado: 'ok'; config: ConfigPixBanco };

export interface LeituraContas {
    contas: ConfigPixBanco[];
    invalidas: { rotulo: string; problemas: string[] }[];
}

const DONO_RE = /^PIX_BANCO_(?:(\d+)_)?(?:GRUPO_ID|USUARIO_ID)$/;

/**
 * Todas as contas escritas no ambiente. Cada bloco é conferido sozinho; dois
 * blocos para o mesmo dono: vale o primeiro e o outro é recusado (senão não
 * daria para saber em qual conta o pedido nasce).
 */
export function lerContasPixBanco(): LeituraContas {
    const prefixos = new Set<string>();
    for (const [nome, valor] of Object.entries(process.env)) {
        const m = DONO_RE.exec(nome);
        if (m && (valor ?? '').trim()) prefixos.add(m[1] ? `PIX_BANCO_${m[1]}_` : 'PIX_BANCO_');
    }
    const ordem = (p: string) => (p === 'PIX_BANCO_' ? 0 : Number(p.slice('PIX_BANCO_'.length, -1)));
    const saida: LeituraContas = { contas: [], invalidas: [] };
    const donos = new Set<string>();
    const segredos = new Set<string>();
    for (const prefixo of [...prefixos].sort((a, b) => ordem(a) - ordem(b))) {
        const rotulo = prefixo.slice(0, -1);
        const l = lerConfigPixBanco(prefixo);
        if (l.estado === 'invalido') saida.invalidas.push({ rotulo, problemas: l.problemas });
        if (l.estado !== 'ok') continue;
        const chaveDono = `${l.config.dono.tipo}:${l.config.dono.id}`;
        if (donos.has(chaveDono)) {
            saida.invalidas.push({ rotulo, problemas: [`outro bloco já ligou uma conta para este mesmo ${l.config.dono.tipo === 'grupo' ? 'grupo' : 'usuário'}`] });
            continue;
        }
        if (l.config.webhookSegredo && segredos.has(l.config.webhookSegredo)) {
            saida.invalidas.push({ rotulo, problemas: [`${rotulo}_WEBHOOK_SEGREDO repete o segredo de outra conta: cada conta tem o seu`] });
            continue;
        }
        if (l.config.webhookSegredo) segredos.add(l.config.webhookSegredo);
        donos.add(chaveDono);
        saida.contas.push(l.config);
    }
    return saida;
}

/**
 * Lê e confere UM bloco (prefixo `PIX_BANCO_` ou `PIX_BANCO_<n>_`).
 * `desligado` = sem dono (o caso comum). `invalido` = começaram a configurar e falta ou está errado algo:
 * a confirmação NÃO liga (o grupo segue no Pix manual) e o log diz o quê.
 */
export function lerConfigPixBanco(P: string = 'PIX_BANCO_'): LeituraConfig {
    const rotulo = P.slice(0, -1);
    const grupoId = env(`${P}GRUPO_ID`);
    const usuarioId = env(`${P}USUARIO_ID`);
    if (!grupoId && !usuarioId) return { estado: 'desligado' };

    const problemas: string[] = [];
    if (grupoId && usuarioId) problemas.push(`${P}GRUPO_ID e ${P}USUARIO_ID no mesmo bloco: cada conta tem um dono só (use outro número para a outra conta)`);
    if (grupoId && !UUID_RE.test(grupoId)) problemas.push(`${P}GRUPO_ID não é o id (UUID) de um grupo`);
    if (usuarioId && !UUID_RE.test(usuarioId)) problemas.push(`${P}USUARIO_ID não é o id (UUID) de um usuário`);
    const dono: DonoConta = grupoId ? { tipo: 'grupo', id: grupoId.toLowerCase() } : { tipo: 'usuario', id: usuarioId.toLowerCase() };

    const simulador = (env(`${P}SIMULADOR`) || env('PIX_BANCO_SIMULADOR')) === 'true';
    if (simulador && !['development', 'test'].includes(process.env.NODE_ENV ?? '')) {
        problemas.push('PIX_BANCO_SIMULADOR=true só vale em desenvolvimento e teste (o banco de mentira não recebe dinheiro)');
    }

    // Tarifa do banco por Pix recebido, em % (ex.: 1,19 ou 1.19). Opcional.
    let tarifaPercentual = 0;
    const brutoTarifa = env(`${P}TARIFA_PERCENTUAL`).replace('%', '').replace(',', '.').trim();
    if (brutoTarifa) {
        const n = Number(brutoTarifa);
        if (!Number.isFinite(n) || n < 0 || n > 20) problemas.push(`${P}TARIFA_PERCENTUAL precisa ser um número entre 0 e 20 (ex.: 1,19)`);
        else tarifaPercentual = n;
    }

    // Aviso do banco (webhook): o segredo vai no endereço que o banco chama.
    let webhookSegredo: string | null = null;
    try { webhookSegredo = envOuArquivo(`${P}WEBHOOK_SEGREDO`) || null; }
    catch (e) { problemas.push(`não consegui ler ${P}WEBHOOK_SEGREDO_ARQUIVO (${(e as Error).message})`); }
    if (webhookSegredo && !WEBHOOK_SEGREDO_RE.test(webhookSegredo)) {
        problemas.push(`${P}WEBHOOK_SEGREDO precisa ter de 32 a 128 letras, números, "-" ou "_" (gere com: openssl rand -hex 32)`);
    }
    const permitidos = escoposPermitidos(webhookSegredo);
    const escopos = simulador ? permitidos : lista(`${P}ESCOPOS`, permitidos);
    if (escopos.some((e) => !permitidos.includes(e))) {
        problemas.push(`${P}ESCOPOS só pode pedir ${permitidos.join(', ')}`);
    }

    const chave = env(`${P}CHAVE`);
    if (!chave) problemas.push(`falta ${P}CHAVE (a chave Pix da conta do grupo no banco)`);

    if (simulador) {
        if (problemas.length) return { estado: 'invalido', problemas };
        return {
            estado: 'ok',
            config: {
                rotulo, dono, chave, simulador: true, tarifaPercentual, webhookSegredo,
                urlApi: 'simulador://banco/v2', urlToken: 'simulador://banco/oauth/token',
                clientId: env(`${P}CLIENT_ID`) || 'feirinha-dev', clientSecret: env(`${P}CLIENT_SECRET`) || 'segredo-dev',
                certificado: Buffer.alloc(0), certificadoSenha: null,
                tokenFormato: 'form', tokenCredencial: 'basic',
                escopos, cabecalhos: {},
            },
        };
    }

    const urlApi = env(`${P}URL_API`).replace(/\/+$/, '');
    const urlToken = env(`${P}URL_TOKEN`);
    for (const [nome, v] of [[`${P}URL_API`, urlApi], [`${P}URL_TOKEN`, urlToken]] as const) {
        if (!v) problemas.push(`falta ${nome}`);
        else if (!/^https:\/\//i.test(v)) problemas.push(`${nome} precisa começar com https://`);
        // 2026-12-26: o endereço tem de ser de um banco da lista fixa do
        // código. Só o arquivo de ambiente não aponta a conta para outro lugar.
        else if (!bancoDoEndereco(v)) problemas.push(`${nome} não é de um banco da lista aceita (${nomesDosBancosAceitos()}); a lista fica em API/src/services/marketplace/pixBanco/bancosAceitos.ts`);
    }
    if (urlApi && urlToken && bancoDoEndereco(urlApi) && bancoDoEndereco(urlToken) && bancoDoEndereco(urlApi) !== bancoDoEndereco(urlToken)) {
        problemas.push(`${P}URL_API e ${P}URL_TOKEN são de bancos diferentes`);
    }

    const clientId = env(`${P}CLIENT_ID`);
    if (!clientId) problemas.push(`falta ${P}CLIENT_ID`);
    let clientSecret = '';
    try { clientSecret = envOuArquivo(`${P}CLIENT_SECRET`); }
    catch (e) { problemas.push(`não consegui ler ${P}CLIENT_SECRET_ARQUIVO (${(e as Error).message})`); }

    let certificado: Buffer = Buffer.alloc(0);
    const certArquivo = env(`${P}CERTIFICADO_ARQUIVO`);
    if (certArquivo) {
        try { certificado = fs.readFileSync(certArquivo); }
        catch (e) { problemas.push(`não consegui ler ${P}CERTIFICADO_ARQUIVO (${(e as Error).message})`); }
    }

    const tokenFormato = env(`${P}TOKEN_FORMATO`) || 'form';
    if (tokenFormato !== 'form' && tokenFormato !== 'json') problemas.push(`${P}TOKEN_FORMATO aceita "form" ou "json"`);
    const tokenCredencial = env(`${P}TOKEN_CREDENCIAL`) || 'basic';
    if (tokenCredencial !== 'basic' && tokenCredencial !== 'corpo') problemas.push(`${P}TOKEN_CREDENCIAL aceita "basic" ou "corpo"`);
    if (tokenCredencial === 'basic' && !clientSecret) problemas.push(`falta ${P}CLIENT_SECRET (ou ${P}CLIENT_SECRET_ARQUIVO)`);

    let cabecalhos: Record<string, string> = {};
    const brutoCab = env(`${P}CABECALHOS`);
    if (brutoCab) {
        try {
            const j = JSON.parse(brutoCab);
            if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('não é um objeto');
            cabecalhos = Object.fromEntries(Object.entries(j).map(([k, v]) => [k, String(v)]));
        } catch (e) { problemas.push(`${P}CABECALHOS não é um JSON de objeto (${(e as Error).message})`); }
    }

    if (problemas.length) return { estado: 'invalido', problemas };
    return {
        estado: 'ok',
        config: {
            rotulo, dono, chave, simulador: false, tarifaPercentual, webhookSegredo, urlApi, urlToken, clientId, clientSecret,
            certificado, certificadoSenha: env(`${P}CERTIFICADO_SENHA`) || null,
            tokenFormato: tokenFormato as 'form' | 'json',
            tokenCredencial: tokenCredencial as 'basic' | 'corpo',
            escopos, cabecalhos,
        },
    };
}
