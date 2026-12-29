import { Request, Response, NextFunction } from 'express';
import { prisma } from '../prismaClient';
import { AppError } from './errorHandler';
import { TwoFactorService } from '../services/auth/twoFactorService';
import { UserEnderecoService } from '../services/user/userEnderecoService';
import { normalizarChavePix } from '../utils/chavePix';
import { setEmailTwoFactorEnabled, getTwoFactorEnabled } from '../services/auth/twoFactorHistoryService';
import {
    CODIGO_CONFIRMACAO, estaConfirmada, gastarConfirmacaoRecente, usarConfirmacaoRecente, exigirSenhaCadastrada, metodosDaConta, vendeOuTemGrupo,
} from '../services/security/confirmacaoEmDuasEtapas';

/**
 * D165 (2026-12-25): ALTERAR uma informação já preenchida nas configurações
 * do perfil ou do grupo exige que a conta tenha a verificação em duas etapas
 * (2FA) cadastrada.
 *
 * Por quê: quem rouba uma sessão aberta (aparelho emprestado, senha vazada)
 * consegue hoje trocar o WhatsApp, o endereço ou a chave Pix por onde o
 * dinheiro e as conversas passam. Com o 2FA cadastrado, entrar na conta já
 * pediu o segundo fator; sem ele, a conta só preenche o que está vazio.
 *
 * D167 (2026-12-25): a exigência ficou só onde há dinheiro, contato ou
 * identidade em jogo — chave Pix, CPF, cadastro fiscal, CNPJ, repasse,
 * comissão, WhatsApp, redes sociais, endereços, nome e @. Descrição, foto,
 * horários, formas de entrega, vitrine pública e avisos salvam direto.
 *
 * A regra, igual para pessoa e grupo:
 *  • preencher pela PRIMEIRA vez (a informação está vazia no banco) é livre;
 *  • mudar ou apagar o que já está preenchido exige 2FA cadastrado;
 *  • salvar de novo o mesmo valor não é alteração.
 * "Preenchido" é conferido no banco de dados, nunca no que a tela manda.
 *
 * Isto é só o segundo fator. QUEM pode mexer continua decidido nos serviços:
 * no grupo, `financeiro / gerenciar` para a chave Pix, o repasse e a comissão,
 * e `perfil / gerenciar` para o resto (GrupoService, GrupoAuthService).
 *
 * D166 (2026-12-25, mesmo dia): além de ter o 2FA cadastrado, a pessoa
 * CONFIRMA com um código do segundo fator antes de alterar (a confirmação
 * vale 10 minutos na sessão; ver confirmacaoEmDuasEtapas.ts). Algumas ações
 * pedem também a senha, e outras pedem o código do e-mail em particular.
 * Este arquivo junta os portões das rotas: `doisFatoresSe` (alterações das
 * configurações), `confirmarAntes` (ações que sempre pedem confirmação),
 * `exigirSenhaPara` (só com senha cadastrada) e `ligarDoisFatoresAoConcluir`.
 *
 * `DOIS_FATORES_EXIGIR=false` desliga a exigência só em desenvolvimento e
 * teste; em produção a API não sobe com ela (configGuard).
 */

export const CODIGO_DOIS_FATORES = 'DOIS_FATORES_EXIGIDO';

export function doisFatoresExigidos(): boolean {
    if ((process.env.DOIS_FATORES_EXIGIR ?? '').trim().toLowerCase() !== 'false') return true;
    return !['development', 'test'].includes(process.env.NODE_ENV ?? '');
}

/** Vazio = ainda não preenchido: nulo, texto em branco, lista vazia ou "não" (false). */
export function preenchido(v: unknown): boolean {
    if (v === null || v === undefined || v === false) return false;
    if (typeof v === 'string') return v.trim() !== '';
    if (Array.isArray(v)) return v.length > 0;
    return true;
}

function forma(v: unknown): string {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    // Decimal do Prisma, Date etc.
    if (typeof v === 'object' && !Array.isArray(v) && typeof (v as any).toString === 'function' && !(v instanceof Date)) {
        const n = Number((v as any).toString());
        if (Number.isFinite(n)) return String(n);
    }
    return JSON.stringify(v);
}

/** Alteração = já havia algo no banco E o valor novo é diferente dele. */
export function mudou(atual: unknown, novo: unknown): boolean {
    if (!preenchido(atual)) return false;
    const a = forma(atual); const b = forma(novo);
    if (a === b) return false;
    const na = Number(a); const nb = Number(b);
    if (a !== '' && b !== '' && Number.isFinite(na) && Number.isFinite(nb) && na === nb) return false;
    return true;
}

/** Lança o erro que a tela reconhece, se a conta não tem 2FA cadastrado. */
export async function exigirDoisFatores(usuarioId: string, oQue: string, primeiraVezLivre = true): Promise<void> {
    if (!doisFatoresExigidos()) return;
    if (await TwoFactorService.isTwoFactorEnabled(usuarioId)) return;
    throw new AppError(
        403,
        `Para ${oQue}, ative antes a verificação em duas etapas (2FA) na sua conta, em Configurações do seu perfil → Duas etapas.${primeiraVezLivre ? ' Preencher pela primeira vez não exige; mudar o que já está preenchido, sim.' : ''}`,
        CODIGO_DOIS_FATORES,
    );
}

type Resolver = (req: Request, usuarioId: string) => Promise<boolean>;

interface OpcoesDoPortao {
    /** A confirmação tem de incluir a senha (digitada junto com o código). */
    senha?: boolean;
    /** Só o código mandado por e-mail serve. */
    soEmail?: boolean;
    /** Pede a confirmação toda vez: a janela de 10 minutos não vale. */
    todaVez?: boolean;
    /** Preencher pela primeira vez também pede (D173): muda só o texto do erro. */
    semPrimeiraVezLivre?: boolean;
    /** A conta precisa TER senha (a senha em si é pedida em outro passo da rota). */
    senhaCadastrada?: boolean | ((req: Request) => boolean);
    /**
     * D165/D167: a conta precisa ter o 2FA LIGADO para passar.
     *  • 'sempre': configurações do grupo;
     *  • 'quemVende': configurações da pessoa — quem vende ou tem grupo
     *    precisa do 2FA ligado; quem só compra e não tem 2FA confirma com um
     *    código mandado ao e-mail (não é obrigada a ligar o 2FA).
     */
    exigeDoisFatoresLigados?: 'sempre' | 'quemVende';
}

const idDe = (req: Request): string | null => ((req as any).user?.id ? String((req as any).user.id) : null);

function responder(res: Response, e: unknown, next: NextFunction): void {
    if (e instanceof AppError) { res.status(e.statusCode).json({ error: e.message, code: e.code }); return; }
    next(e);
}

/** O miolo dos portões: senha cadastrada → 2FA ligado → confirmação na sessão. */
async function passarPeloPortao(req: Request, res: Response, usuarioId: string, oQue: string, o: OpcoesDoPortao, primeiraVezLivre = false): Promise<boolean> {
    const pedeSenhaCadastrada = typeof o.senhaCadastrada === 'function' ? o.senhaCadastrada(req) : !!o.senhaCadastrada;
    if (o.senha || pedeSenhaCadastrada) await exigirSenhaCadastrada(usuarioId, oQue);
    if (o.exigeDoisFatoresLigados === 'sempre' || (o.exigeDoisFatoresLigados === 'quemVende' && (await vendeOuTemGrupo(usuarioId)))) {
        await exigirDoisFatores(usuarioId, oQue, primeiraVezLivre);
    }
    const sessao = (req as any).sessionId;
    const pede = { soEmail: o.soEmail, senha: o.senha };
    if (o.todaVez) {
        if (usarConfirmacaoRecente(sessao, usuarioId, pede)) return true;
    } else if (estaConfirmada(sessao, usuarioId, pede)) {
        gastarConfirmacaoRecente(sessao);
        return true;
    }
    res.status(403).json({
        error: `Para ${oQue}, confirme que é você com um código da verificação em duas etapas.`,
        code: CODIGO_CONFIRMACAO,
        confirmacao: { o_que: oQue, metodos: await metodosDaConta(usuarioId, !!o.soEmail), pede_senha: !!o.senha, so_email: !!o.soEmail, toda_vez: !!o.todaVez },
    });
    return false;
}

/**
 * Middleware das configurações: roda `ehAlteracao` (que consulta o banco) e,
 * se for mesmo uma alteração, exige o 2FA ligado e a confirmação por código.
 * Vem depois da sessão e da validação do corpo.
 */
export function doisFatoresSe(oQue: string, ehAlteracao: Resolver, opcoes: OpcoesDoPortao = {}) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const usuarioId = idDe(req);
            if (!usuarioId || !doisFatoresExigidos()) { next(); return; } // sem sessão: a rota já recusa
            if (!(await ehAlteracao(req, usuarioId))) { next(); return; }
            if (await passarPeloPortao(req, res, usuarioId, `alterar ${oQue}`, { exigeDoisFatoresLigados: 'quemVende', ...opcoes }, !opcoes.semPrimeiraVezLivre)) next();
        } catch (e) { responder(res, e, next); }
    };
}

/**
 * Ação que SEMPRE pede confirmação (trocar a senha, pedir a exclusão da
 * conta, ligar o 2FA de aplicativo, cadastrar a primeira senha). `se`
 * restringe a quem a regra vale (ex.: só quem vende).
 */
export function confirmarAntes(oQue: string, opcoes: OpcoesDoPortao & { se?: Resolver } = {}) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const usuarioId = idDe(req);
            if (!usuarioId || !doisFatoresExigidos()) { next(); return; }
            if (opcoes.se && !(await opcoes.se(req, usuarioId))) { next(); return; }
            if (await passarPeloPortao(req, res, usuarioId, oQue, opcoes)) next();
        } catch (e) { responder(res, e, next); }
    };
}

/** Só segue quem tem senha cadastrada (pedir para vender, criar grupo). */
export function exigirSenhaPara(paraQue: string) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const usuarioId = idDe(req);
            if (usuarioId && doisFatoresExigidos()) await exigirSenhaCadastrada(usuarioId, paraQue);
            next();
        } catch (e) { responder(res, e, next); }
    };
}

/** Cabeçalho com que a resposta avisa a tela: "o 2FA desta conta foi ligado agora". */
export const CABECALHO_2FA_LIGADO = 'x-dois-fatores-ligado';

/**
 * Quem pede para vender ou cria um grupo passa a ter mais responsabilidade
 * (dinheiro e dados de outras pessoas), então o sistema liga o 2FA da conta
 * sozinho, por e-mail, quando o pedido dá certo — se ela ainda não tinha
 * nenhum. A resposta leva o cabeçalho acima (`pessoa` ou `grupo`) e a tela
 * mostra o aviso.
 */
export function ligarDoisFatoresAoConcluir(motivo: 'pessoa' | 'grupo') {
    return (req: Request, res: Response, next: NextFunction): void => {
        const usuarioId = idDe(req);
        if (!usuarioId || !doisFatoresExigidos()) { next(); return; }
        const enviar = res.json.bind(res);
        (res as any).json = (corpo: unknown) => {
            if (res.statusCode < 200 || res.statusCode >= 300) return enviar(corpo);
            void (async () => {
                try {
                    if (!(await getTwoFactorEnabled(usuarioId))) {
                        await setEmailTwoFactorEnabled(usuarioId, true, usuarioId);
                        if (!res.headersSent) res.setHeader(CABECALHO_2FA_LIGADO, motivo);
                    }
                } catch (e) {
                    console.error('[2FA] não consegui ligar o 2FA automático da conta', usuarioId, (e as Error).message);
                }
                enviar(corpo);
            })();
            return res;
        };
        next();
    };
}

/** Quem vende ou tem grupo (para as regras que só valem "depois de virar vendedor"). */
export const soQuemVende: Resolver = async (_req, u) => vendeOuTemGrupo(u);

const sempre: Resolver = async () => true;
const gid = (req: Request) => String(req.params.grupoId ?? '');
const ehUuid = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

/**
 * A chave Pix que ficaria gravada é diferente da de hoje? A PRIMEIRA chave
 * também conta (D173, 2026-12-27): é para onde o dinheiro das vendas vai.
 * Salvar a mesma chave de novo não é mudança.
 */
function pixMudou(atual: { pix_key: string | null; pix_key_type: string | null } | null, body: any): boolean {
    if (!atual || !body) return false;
    if (body.pix_key === undefined && body.pix_key_type === undefined) return false;
    const tipo = body.pix_key_type !== undefined ? (typeof body.pix_key_type === 'string' ? body.pix_key_type.trim().toLowerCase() || null : null) : atual.pix_key_type;
    const chaveCrua = body.pix_key !== undefined ? (typeof body.pix_key === 'string' ? body.pix_key.trim() || null : null) : atual.pix_key;
    let chave: string | null = chaveCrua;
    try { chave = normalizarChavePix(chaveCrua, tipo); } catch { /* o serviço recusa */ }
    return forma(atual.pix_key) !== forma(chave) || (body.pix_key_type !== undefined && forma(atual.pix_key_type) !== forma(tipo));
}

const fiscalRespondido = (r: { perfil_fiscal_em?: Date | null } | null) => !!r?.perfil_fiscal_em;

// ── Pessoa ───────────────────────────────────────────────────────────────────

export const doisFatoresPerfil = {
    nome: doisFatoresSe('o seu nome', async (req, u) => {
        const r = await prisma.usuarioNome.findFirst({ where: { usuario_id: u }, orderBy: { timestamp: 'desc' }, select: { nome: true } });
        return mudou(r?.nome, req.body?.nome);
    }),
    slug: doisFatoresSe('o seu @', async (req, u) => {
        const r = await prisma.usuario.findUnique({ where: { id: u }, select: { username_slug: true } });
        return mudou(r?.username_slug, typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : req.body?.slug);
    }),
    cpf: doisFatoresSe('o CPF', async (req, u) => {
        if (req.body?.cpf === undefined) return false;
        const r = await prisma.usuario.findUnique({ where: { id: u }, select: { cpf: true } });
        return mudou(r?.cpf, String(req.body.cpf ?? '').replace(/\D/g, ''));
    }, { senha: true }),
    // Chave Pix: código e senha na MESMA janela (D167). Com a sessão
    // confirmada assim, o serviço não pede a senha de novo.
    pix: doisFatoresSe('a chave Pix', async (req, u) =>
        pixMudou(await prisma.usuario.findUnique({ where: { id: u }, select: { pix_key: true, pix_key_type: true } }), req.body), { senha: true, semPrimeiraVezLivre: true }),
    // D173 (2026-12-27): o resto da seção "Pix e vendas". O PRIMEIRO CPF segue
    // livre: a mesma rota atende quem compra, no fim da compra.
    corrigirCpf: confirmarAntes('mexer no pedido de correção do CPF', { senha: true, exigeDoisFatoresLigados: 'quemVende' }),
    // Não exige o 2FA já ligado: quem não tem confirma pelo e-mail, e o pedido o liga.
    pedirVenda: confirmarAntes('pedir para vender', { senha: true }),
    cadastroFiscal: doisFatoresSe('o cadastro fiscal', async (_req, u) =>
        fiscalRespondido(await prisma.usuario.findUnique({ where: { id: u }, select: { perfil_fiscal_em: true } })), { senha: true }),
    enderecoNovo: doisFatoresSe('os seus endereços', async (_req, u) => (await UserEnderecoService.listEnderecos(u)).length > 0),
    whatsappNovo: doisFatoresSe('o seu WhatsApp', async (_req, u) => (await prisma.usuarioWhatsapp.count({ where: { usuario_id: u, deleted_at: null } })) > 0),
    socialNovo: doisFatoresSe('as suas redes sociais', async (_req, u) => (await prisma.usuarioSocialProfile.count({ where: { usuario_id: u, deleted_at: null } })) > 0),
    endereco: doisFatoresSe('os seus endereços', sempre),
    whatsapp: doisFatoresSe('o seu WhatsApp', sempre),
    social: doisFatoresSe('as suas redes sociais', sempre),
};

// ── Grupo ────────────────────────────────────────────────────────────────────

const grupoSe = (oQue: string, r: (req: Request, grupoId: string) => Promise<boolean>, opcoes: OpcoesDoPortao = {}) =>
    doisFatoresSe(oQue, async (req) => { const g = gid(req); return ehUuid(g) ? r(req, g) : false; }, { exigeDoisFatoresLigados: 'sempre', ...opcoes });

export const doisFatoresGrupo = {
    dados: grupoSe('os dados do grupo', async (req, g) => {
        const b = req.body ?? {};
        const r = await prisma.grupo.findUnique({
            where: { id: g },
            select: { username_slug: true, cnpj: true, repasse_ciclo: true, repasse_dia: true },
        });
        if (!r) return false;
        if (b.slug !== undefined && mudou(r.username_slug, typeof b.slug === 'string' ? b.slug.trim().toLowerCase() : null)) return true;
        if (b.cnpj !== undefined && mudou(r.cnpj, typeof b.cnpj === 'string' ? b.cnpj.replace(/\D/g, '') : null)) return true;
        if (b.repasse_ciclo !== undefined && mudou(r.repasse_ciclo, b.repasse_ciclo)) return true;
        if (b.repasse_dia !== undefined && mudou(r.repasse_dia, b.repasse_dia)) return true;
        return false;
    }),
    // Chave Pix do grupo: código e senha na mesma janela (D167).
    pix: grupoSe('a chave Pix do grupo', async (req, g) =>
        pixMudou(await prisma.grupo.findUnique({ where: { id: g }, select: { pix_key: true, pix_key_type: true } }), req.body), { senha: true, semPrimeiraVezLivre: true }),
    // D173: ligar e desligar "Vender pelo grupo" pede senha e código TODA VEZ.
    vender: grupoSe('a venda pelo grupo', async (req, g) => {
        if (typeof req.body?.is_vendedor !== 'boolean') return false;
        const r = await prisma.grupo.findUnique({ where: { id: g }, select: { is_vendedor: true } });
        return !!r && r.is_vendedor !== req.body.is_vendedor;
    }, { senha: true, todaVez: true, semPrimeiraVezLivre: true }),
    pedirVenda: confirmarAntes('pedir para o grupo vender', { senha: true }),
    nome: grupoSe('o nome do grupo', async (req, g) => {
        const r = await prisma.grupoNome.findFirst({ where: { grupo_id: g }, orderBy: { created_at: 'desc' }, select: { nome: true } });
        return mudou(r?.nome, req.body?.nome);
    }),
    comissao: grupoSe('a comissão e o repasse do grupo', async (req, g) => {
        // D172: o repasse vem junto; trocar o que já está marcado também pede.
        const b = req.body ?? {};
        if (b.repasse_ciclo !== undefined) {
            const atual = await prisma.grupo.findUnique({ where: { id: g }, select: { repasse_ciclo: true, repasse_dia: true } });
            if (atual?.repasse_ciclo && (mudou(atual.repasse_ciclo, b.repasse_ciclo) || (atual.repasse_dia ?? null) !== (b.repasse_dia ?? null))) return true;
        }
        const r = await prisma.grupoCommission.findFirst({ where: { grupo_id: g }, orderBy: { created_at: 'desc' }, select: { commission_percent: true } });
        // Sem linha nenhuma, a comissão nunca foi definida (vale 0): primeira vez.
        if (!r) return false;
        return Number(r.commission_percent) !== Number(req.body?.percentual_grupo);
    }, { senha: true }),
    cadastroFiscal: grupoSe('o cadastro fiscal do grupo', async (_req, g) =>
        fiscalRespondido(await prisma.grupo.findUnique({ where: { id: g }, select: { perfil_fiscal_em: true } })), { senha: true }),
    enderecoNovo: grupoSe('os endereços do grupo', async (_req, g) => (await prisma.grupoEndereco.count({ where: { grupo_id: g, deleted: false } })) > 0),
    whatsappNovo: grupoSe('o WhatsApp do grupo', async (_req, g) => (await prisma.grupoWhatsapp.count({ where: { grupo_id: g, deleted_at: null } })) > 0),
    socialNovo: grupoSe('as redes sociais do grupo', async (_req, g) => (await prisma.grupoSocialProfile.count({ where: { grupo_id: g, deleted_at: null } })) > 0),
    endereco: doisFatoresSe('os endereços do grupo', sempre, { exigeDoisFatoresLigados: 'sempre' }),
    whatsapp: doisFatoresSe('o WhatsApp do grupo', sempre, { exigeDoisFatoresLigados: 'sempre' }),
    social: doisFatoresSe('as redes sociais do grupo', sempre, { exigeDoisFatoresLigados: 'sempre' }),
    // D170 (2026-12-26): gerenciar membros pede SEMPRE senha e código, até no
    // primeiro convite: dar um acesso é entregar a outra conta o que o grupo
    // tem (finanças, anúncios, pedidos), e a pessoa do grupo tem chave Pix.
    // Aceitar ou recusar convite, sair e pedir acesso não passam por aqui.
    membros: confirmarAntes('gerenciar os membros do grupo', { senha: true, exigeDoisFatoresLigados: 'sempre' }),
    // Tirar um acesso (ou cancelar um convite) pede TODA VEZ, mesmo logo depois
    // de outra confirmação (pedido dela, 2026-12-26).
    tirarAcesso: confirmarAntes('tirar o acesso desta pessoa', { senha: true, exigeDoisFatoresLigados: 'sempre', todaVez: true }),
};
