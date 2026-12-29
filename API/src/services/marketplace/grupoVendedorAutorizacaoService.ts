import { recusarDecisaoSobreSiMesma } from '../security/protecaoDeOperador';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchGrupoRefs, isValidCpf, origemDoDono, municipioResolvivel, estadoDaEntrega } from './marketplaceUtils';
import { GrupoRepasseService } from './grupoRepasseService';
import { NotificacaoService, EVENTO_DOCUMENTO_PEDIDO, EVENTO_REATIVADA } from './notificacaoService';
import { VendedorAutorizacaoService, moderadores, nomeAtual } from './vendedorAutorizacaoService';
import { avisarModeracao } from '../security/avisoModeracaoService';
import { ImageService } from '../content/imageService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { FiscalService } from '../fiscal/fiscalService';
import { IdentidadeService, type IdentidadeStatus } from '../user/identidadeService';
import { mascararCpf } from '../fiscal/documentos';
import { TesteFechadoService } from './testeFechadoService';

/**
 * Autorização de venda do GRUPO — o análogo grupo-level da fila de vendedores
 * (usuario_vendedor_autorizacao), com o mesmo ciclo request → listPending →
 * approve/reject → (revoke):
 *
 *   • Só o DONO do grupo (created_by) solicita — é com essa pessoa que a
 *     plataforma fala, e é ela quem responde pelo grupo.
 *   • Um admin da plataforma (grant moderacao/gerenciar) aprova/rejeita/
 *     revoga na aba Grupos do /moderacao.
 *   • Só com o grupo APROVADO anúncios grupo-branded podem ser criados — e
 *     quem anuncia continua precisando da própria aprovação pessoal: as duas
 *     filas se compõem, não se substituem.
 *   • Quem solicita precisa ser uma pessoa IDENTIFICADA (2026-10-26): CPF
 *     válido no perfil + documento de identidade aprovado pela moderação (a
 *     mesma fila da lente, usuario_identidade). Checado ao solicitar E ao
 *     aprovar — a moderação vê quem pediu, o CPF mascarado, o documento e os
 *     dados fiscais do grupo antes de decidir (`solicitante_dados`,
 *     `grupo_fiscal` no hydrate).
 *
 * "Está aprovado?" = última linha por submitted_at com status='aprovada' —
 * mesmo critério da fila pessoal. Kill-switch de dev compartilhado
 * (MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=false desliga os dois gates).
 */

const OBSERVACAO_MAX = 2000;
const REJECTION_MAX = 2000;

const DOCUMENTO_PEDIDO_MAX = 120;
const MENSAGEM_PEDIDO_MAX = 1000;
// D136 (2026-12-13): `aguardando_documento` = a moderação pediu um documento
// ao grupo e espera o envio. Continua "em análise": pode ser aprovada
// (dispensando o documento) ou rejeitada.
const ALL_STATUS = ['pendente', 'aguardando_documento', 'aprovada', 'rejeitada', 'revogada'] as const;
const EM_ANALISE: string[] = ['pendente', 'aguardando_documento'];
/** Decidir ou receber o documento limpa o pedido pendente. */
const SEM_PENDENCIA = { documento_pedido: null, documento_pedido_mensagem: null, documento_pedido_em: null, documento_pedido_por: null };
type Status = (typeof ALL_STATUS)[number];
/** O que a moderação fez — cada decisão vira uma linha em *_evento. */
type Acao = 'aprovada' | 'rejeitada' | 'revogada' | 'reativada' | 'documento_pedido' | 'documento_enviado';
function isStatus(s: string): s is Status {
    return (ALL_STATUS as readonly string[]).includes(s);
}

const fullSelect = {
    id: true,
    grupo_id: true,
    requested_by: true,
    status: true,
    observacao: true,
    submitted_at: true,
    reviewed_by: true,
    reviewed_at: true,
    rejection_reason: true,
    documento_pedido: true,
    documento_pedido_mensagem: true,
    documento_pedido_em: true,
    documentos: {
        orderBy: { uploaded_at: 'desc' },
        select: { id: true, descricao: true, uploaded_at: true, enviado_por: true },
    },
    eventos: {
        orderBy: { created_at: 'asc' },
        select: { id: true, acao: true, motivo: true, por: true, created_at: true },
    },
} as const;

/** Uma linha no histórico da autorização. Append-only: nunca se edita. */
async function registrarEvento(autorizacaoId: string, acao: Acao, por: string, motivo: string | null) {
    await prisma.grupoVendedorAutorizacaoEvento.create({
        data: { autorizacao_id: autorizacaoId, acao, por, motivo },
    });
}

/**
 * O que a moderação precisa saber de quem pediu (2026-10-26): CPF mascarado,
 * situação do documento de identidade (com o link do arquivo, servido pelo
 * proxy da moderação) e se a pessoa já é vendedora aprovada. Nunca o CPF cru.
 */
export interface SolicitanteDados {
    cpf_mascarado: string | null;
    cpf_valido: boolean;
    /** D143: quem pede tem nome na conta? (a moderação confere o documento pelo nome) */
    nome_preenchido: boolean;
    identidade: { id: string | null; status: IdentidadeStatus; enviado_em: Date | null; reviewed_at: Date | null; arquivo_url: string | null };
    vendedor_aprovado: boolean;
}

/**
 * O que o GRUPO precisa ter para vender: endereço com cidade (é a origem da
 * venda), uma forma de entrega valendo (D133), chave Pix (o dinheiro da venda
 * do grupo entra nela), cadastro fiscal respondido e o dia do repasse (D53).
 * O cadastro fiscal e o WhatsApp (D144) travam o PEDIDO de autorização; os
 * outros travam o anúncio. O formulário pede todos de uma vez.
 */
async function requisitosDoGrupo(grupoId: string) {
    const [g, origem, entrega, whatsapp] = await Promise.all([
        prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true, perfil_fiscal: true, perfil_fiscal_em: true } }),
        origemDoDono(null, grupoId),
        estadoDaEntrega(null, grupoId),
        whatsappDoGrupo(grupoId),
    ]);
    let repasseDefinido = true;
    try { await GrupoRepasseService.exigirCicloDefinido(grupoId); } catch { repasseDefinido = false; }
    return {
        endereco_definido: municipioResolvivel(origem),
        entrega_configurada: entrega.configurada,
        despacho_sem_conta: entrega.despacho_sem_conta,
        whatsapp_cadastrado: whatsapp != null,
        pix_configurado: Boolean(g?.pix_key),
        cadastro_fiscal_respondido: FiscalService.respondido(g),
        repasse_definido: repasseDefinido,
    };
}

/** O WhatsApp do GRUPO (o primeiro cadastrado): a moderação conversa por ele antes de aprovar. */
async function whatsappDoGrupo(grupoId: string): Promise<string | null> {
    const w = await prisma.grupoWhatsapp.findFirst({
        where: { grupo_id: grupoId, deleted_at: null },
        orderBy: { added_at: 'asc' },
        select: { whatsapp_number: true },
    });
    return w?.whatsapp_number ?? null;
}

async function dadosDoSolicitante(userId: string): Promise<SolicitanteDados> {
    // Vendedora aprovada com documento: ele vale como identidade (2026-12-13).
    await IdentidadeService.aproveitarDocumentoDeVendedor(userId);
    const [u, nome, ident, vendedorAprovado] = await Promise.all([
        prisma.usuario.findUnique({ where: { id: userId }, select: { cpf: true } }),
        nomeAtual(userId),
        prisma.usuarioIdentidade.findUnique({ where: { usuario_id: userId }, select: { id: true, status: true, enviado_em: true, reviewed_at: true } }),
        VendedorAutorizacaoService.isApproved(userId),
    ]);
    return {
        cpf_mascarado: mascararCpf(u?.cpf),
        cpf_valido: isValidCpf(u?.cpf),
        nome_preenchido: Boolean(nome),
        identidade: {
            id: ident?.id ?? null,
            status: (ident?.status as IdentidadeStatus | undefined) ?? 'nenhum',
            enviado_em: ident?.enviado_em ?? null,
            reviewed_at: ident?.reviewed_at ?? null,
            arquivo_url: ident ? `/auth/moderacao/identidades/${ident.id}/arquivo` : null,
        },
        vendedor_aprovado: vendedorAprovado,
    };
}

async function hydrate(rows: any[]) {
    const userIds = new Set<string>();
    const grupoIds = new Set<string>();
    for (const r of rows) {
        userIds.add(r.requested_by);
        if (r.reviewed_by) userIds.add(r.reviewed_by);
        for (const e of r.eventos ?? []) if (e.por) userIds.add(e.por);
        grupoIds.add(r.grupo_id);
    }
    const [profiles, grupos] = await Promise.all([
        fetchUserProfiles([...userIds]),
        fetchGrupoRefs([...grupoIds]),
    ]);
    // Dados fiscais do grupo (IE mascarada) e de quem pediu — um por grupo /
    // solicitante, não por linha.
    const fiscais = new Map<string, Awaited<ReturnType<typeof FiscalService.getCadastro>> | null>();
    for (const id of grupoIds) {
        try { fiscais.set(id, await FiscalService.getCadastro({ grupoId: id })); } catch { fiscais.set(id, null); }
    }
    const whatsapps = new Map<string, string | null>();
    for (const id of grupoIds) whatsapps.set(id, await whatsappDoGrupo(id));
    const solicitantes = new Map<string, SolicitanteDados>();
    for (const id of new Set(rows.map((r) => r.requested_by as string))) solicitantes.set(id, await dadosDoSolicitante(id));
    return rows.map((r) => ({
        id: r.id,
        grupo: grupos.get(r.grupo_id) ?? { id: r.grupo_id, nome: null },
        grupo_fiscal: fiscais.get(r.grupo_id) ?? null,
        grupo_whatsapp: whatsapps.get(r.grupo_id) ?? null,
        solicitante: profiles.get(r.requested_by) ?? null,
        solicitante_dados: solicitantes.get(r.requested_by) ?? null,
        status: r.status,
        observacao: r.observacao,
        submitted_at: r.submitted_at,
        reviewed_at: r.reviewed_at,
        reviewer: r.reviewed_by ? (profiles.get(r.reviewed_by) ?? null) : null,
        rejection_reason: r.rejection_reason,
        // D136: o documento que a moderação pediu e está esperando (só em aguardando_documento).
        documento_pedido: r.documento_pedido ?? null,
        documento_pedido_mensagem: r.documento_pedido_mensagem ?? null,
        documento_pedido_em: r.documento_pedido_em ?? null,
        // Documentos já enviados pelo grupo. O arquivo mora no bucket privado
        // e só abre pelo proxy da moderação (a rota exige moderacao/gerenciar).
        documentos: (r.documentos ?? []).map((d: any) => ({
            id: d.id,
            descricao: d.descricao,
            uploaded_at: d.uploaded_at,
            imagem_url: `/auth/grupo-vendedor/autorizacao/${r.id}/documentos/${d.id}/arquivo`,
        })),
        // Trilha completa de decisões (mais antiga primeiro).
        historico: (r.eventos ?? []).map((e: any) => ({
            id: e.id,
            acao: e.acao as Acao,
            motivo: e.motivo,
            por: e.por ? profiles.get(e.por) ?? null : null,
            em: e.created_at,
        })),
    }));
}

export class GrupoVendedorAutorizacaoService {
    /** Mesmo kill-switch da fila pessoal — os dois gates ligam/desligam juntos. */
    static aprovacaoExigida(): boolean {
        return VendedorAutorizacaoService.aprovacaoExigida();
    }

    /**
     * Quem pede pelo grupo precisa estar identificado: nome e CPF válido na
     * conta e documento de identidade (gate desligável só junto com o da
     * lente, IDENTIDADE_EXIGIR=false).
     *
     * D143 (2026-12-15): ao SOLICITAR basta o documento ter sido ENVIADO
     * (identidade pendente). Antes era preciso esperar a aprovação da
     * identidade para só então mandar o pedido do grupo, o que obrigava a
     * pessoa a voltar ao formulário outro dia. Agora ela preenche tudo de uma
     * vez e os dois vão juntos para a moderação. Ao APROVAR nada mudou: a
     * venda do grupo só é aprovada com a identidade de quem pediu aprovada.
     */
    static async exigirSolicitanteIdentificado(userId: string, momento: 'solicitar' | 'aprovar'): Promise<void> {
        const d = await dadosDoSolicitante(userId);
        const quem = momento === 'aprovar' ? 'Quem solicitou' : 'Você';
        if (!d.cpf_valido) {
            throw new ValidationError(
                momento === 'aprovar'
                    ? 'Quem solicitou ainda não tem CPF válido no perfil — não dá para aprovar a venda pelo grupo'
                    : 'Informe o seu CPF antes de solicitar a venda pelo grupo',
            );
        }
        if (momento === 'solicitar' && !d.nome_preenchido) {
            throw new ValidationError('Informe o seu nome antes de solicitar a venda pelo grupo');
        }
        if (!IdentidadeService.exigida()) return;
        if (d.identidade.status === 'aprovada') return;
        if (momento === 'solicitar' && d.identidade.status === 'pendente') return;
        if (momento === 'solicitar') {
            throw new ValidationError(d.identidade.status === 'rejeitada'
                ? 'O seu documento de identidade não foi aceito: envie outro antes de solicitar a venda pelo grupo'
                : 'Envie o seu documento de identidade antes de solicitar a venda pelo grupo');
        }
        throw new ValidationError(
            d.identidade.status === 'pendente'
                ? `${quem} ainda tem o documento de identidade em análise pela moderação — aprove a identidade primeiro`
                : `${quem} precisa enviar o documento de identidade e ter a identidade aprovada pela moderação antes da venda pelo grupo`,
        );
    }

    /** Última linha decide: grupo autorizado a vender? */
    static async isApproved(grupoId: string): Promise<boolean> {
        const ultima = await prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { submitted_at: 'desc' },
            select: { status: true },
        });
        return ultima?.status === 'aprovada';
    }

    /**
     * D173 (2026-12-27): o próprio grupo parou de vender? A autorização da
     * moderação continua valendo; quem administra liga de novo sem outro pedido.
     */
    static async vendaDesligada(grupoId: string): Promise<boolean> {
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { is_vendedor: true } });
        return !!g && !g.is_vendedor && (await this.isApproved(grupoId));
    }

    static async exigirVendaLigada(grupoId: string): Promise<void> {
        if (!(await this.vendaDesligada(grupoId))) return;
        throw new ForbiddenError('O grupo parou de vender. Para voltar, ligue "Vender pelo grupo" em Configurações do grupo → Pix e vendas.');
    }

    /** Status corrente (última solicitação) — alimenta a tela do grupo. */
    static async statusDoGrupo(grupoId: string, viewerId: string) {
        // Members only — the review trail (who asked, rejection reasons) is the
        // grupo's business, not a public fact keyed by id.
        await GrupoAuthService.assertCanView(viewerId, grupoId);
        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: { id: true, created_by: true },
        });
        if (!grupo) throw new NotFoundError('Grupo');
        const ultima = await prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { submitted_at: 'desc' },
            select: fullSelect,
        });
        const podeSolicitar = await GrupoAuthService.canManage(viewerId, grupoId);
        // O que falta a QUEM ESTÁ VENDO para poder pedir (CPF + identidade):
        // a tela do grupo mostra os passos em vez de só o erro.
        const meus = podeSolicitar ? await dadosDoSolicitante(viewerId) : null;
        return {
            grupo_id: grupoId,
            // O que falta AO GRUPO para vender (2026-12-13): o formulário
            // "Vender pelo grupo" mostra e resolve cada item no mesmo lugar.
            requisitos_grupo: await requisitosDoGrupo(grupoId),
            // 2026-10-22: quem administra o grupo pede, não só quem o criou.
            pode_solicitar: podeSolicitar,
            requisitos_solicitante: meus ? {
                nome_preenchido: meus.nome_preenchido,
                cpf_valido: meus.cpf_valido,
                identidade: meus.identidade.status,
                identidade_exigida: IdentidadeService.exigida(),
                identidade_motivo: meus.identidade.status === 'rejeitada' ? (await IdentidadeService.status(viewerId)).motivo : null,
            } : null,
            autorizado: ultima?.status === 'aprovada',
            // Teste fechado (D100): só grupos convidados pedem a autorização.
            teste_fechado: await TesteFechadoService.estadoGrupo(grupoId),
            ultima: ultima ? (await hydrate([ultima]))[0] : null,
        };
    }

    /**
     * O DONO do grupo solicita a autorização de venda. Sem documentos: o dono
     * já passa (ou passará) pela fila pessoal com documentos — aqui o que se
     * avalia é o grupo (nome, propósito, quem responde por ele).
     */
    static async request(grupoId: string, userId: string, observacao?: string | null) {
        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: { id: true, created_by: true },
        });
        if (!grupo) throw new NotFoundError('Grupo');
        if (!(await GrupoAuthService.canManage(userId, grupoId))) {
            throw new ForbiddenError('Só quem administra o grupo pode solicitar a autorização de venda');
        }
        // Teste fechado (D100): só pede o grupo que a moderação convidou.
        await TesteFechadoService.exigirGrupoConvidado(grupoId);
        if (observacao && observacao.length > OBSERVACAO_MAX) {
            throw new ValidationError(`Observação muito longa (máximo ${OBSERVACAO_MAX} caracteres)`);
        }
        // Cadastro fiscal do grupo respondido — venda grupo-branded usa o perfil do grupo.
        await FiscalService.exigirCadastro({ grupoId });
        // Quem pede responde pelo grupo: CPF + identidade aprovada (2026-10-26).
        await this.exigirSolicitanteIdentificado(userId, 'solicitar');
        // D144 (2026-12-16): é pelo WhatsApp do grupo que a moderação conversa antes de aprovar.
        if (!(await whatsappDoGrupo(grupoId))) {
            throw new ValidationError('Informe o WhatsApp do grupo antes de solicitar a venda pelo grupo');
        }
        const atual = await prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: grupoId, status: { in: [...EM_ANALISE, 'aprovada'] } },
            orderBy: { submitted_at: 'desc' },
            select: { status: true },
        });
        if (atual?.status === 'aguardando_documento') {
            throw new ValidationError('A moderação pediu um documento ao grupo: envie o documento em "Vender pelo grupo" em vez de fazer outro pedido');
        }
        if (atual?.status === 'pendente') {
            throw new ValidationError('O grupo já tem uma solicitação aguardando revisão');
        }
        if (atual?.status === 'aprovada') {
            throw new ValidationError('O grupo já está autorizado a vender');
        }
        const row = await prisma.grupoVendedorAutorizacao.create({
            data: { grupo_id: grupoId, requested_by: userId, observacao: observacao ?? null },
            select: fullSelect,
        });
        // D143: a moderação fica sabendo na hora que há um pedido na fila.
        const grupoRef = (await fetchGrupoRefs([grupoId])).get(grupoId);
        await avisarModeracao({
            tipo: 'moderacao_grupo_pedido',
            titulo: 'Novo pedido de venda por grupo',
            corpo: `O grupo ${grupoRef?.nome ?? 'sem nome'} pediu para vender na feirinha. O pedido está na fila de Grupos vendedores.`,
            refTipo: 'grupo_vendedor_autorizacao',
            refId: row.id,
            createdBy: userId,
        });
        return (await hydrate([row]))[0];
    }

    /**
     * Aprovação e pedido de documento vão a todas as gestoras do grupo
     * (2026-12-27; antes só a quem fez o pedido): qualquer uma pode enviar o
     * documento e começar a vender. Sem gestora viva, a quem pediu.
     */
    private static async avisarGestoras(
        pedido: { grupo_id: string; requested_by: string },
        aviso: Omit<Parameters<typeof NotificacaoService.emit>[0], 'usuarioId' | 'grupoId'>,
    ): Promise<void> {
        const gestoras = await GrupoAuthService.gestores(pedido.grupo_id);
        for (const usuarioId of gestoras.length ? gestoras : [pedido.requested_by]) {
            await NotificacaoService.emit({ ...aviso, usuarioId, grupoId: pedido.grupo_id });
        }
    }

    /** Uma solicitação de grupo, com tudo o que a moderação vê ao abrir o cartão (D140). */
    static async porId(id: string) {
        const row = await prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect });
        if (!row) throw new NotFoundError('Solicitação');
        return (await hydrate([row]))[0];
    }

    static async list(opts: { status?: string | null; limit?: number }) {
        const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
        const where: any = {};
        if (opts.status && isStatus(opts.status)) where.status = opts.status;
        const rows = await prisma.grupoVendedorAutorizacao.findMany({
            where,
            orderBy: { submitted_at: 'desc' },
            take: limit,
            select: fullSelect,
        });
        return hydrate(rows);
    }

    private static async getRaw(id: string) {
        const row = await prisma.grupoVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, grupo_id: true, requested_by: true, status: true },
        });
        if (!row) throw new NotFoundError('Solicitação');
        return row;
    }

    /** Admin aprova; o dono do grupo é notificado. */
    static async approve(id: string, moderatorId: string) {
        const existing = await this.getRaw(id);
        // Aguardando documento também pode ser decidida: a moderação pode
        // dispensar o documento (aprovar) ou desistir de esperar (rejeitar).
        if (!EM_ANALISE.includes(existing.status)) {
            throw new ValidationError(`Solicitação já está ${existing.status}`);
        }
        await recusarDecisaoSobreSiMesma(existing.requested_by, moderatorId, 'aprovar o pedido de venda que você mesma fez para o grupo');
        // Só se aprova grupo pedido por pessoa identificada (2026-10-26).
        await this.exigirSolicitanteIdentificado(existing.requested_by, 'aprovar');
        await prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderatorId, reviewed_at: new Date(), ...SEM_PENDENCIA },
        });
        await registrarEvento(id, 'aprovada', moderatorId, null);
        // An authorized grupo IS a seller: keep the self-declared profile flag
        // in step, so "Não vendedor" can never sit next to "autorizado a vender".
        await prisma.grupo.update({ where: { id: existing.grupo_id }, data: { is_vendedor: true } });
        await this.avisarGestoras(existing, {
            tipo: 'grupo_vendedor_autorizado',
            titulo: 'Venda pelo grupo aprovada',
            corpo: 'O grupo já pode publicar anúncios na feirinha. Configure a chave Pix do grupo para receber pagamentos.',
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            // D151: marca a aprovação — é o que dá destino (e push) a este aviso.
            dados: { evento: 'aprovada' },
            createdBy: moderatorId,
        });
        return (await hydrate([await prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]))[0];
    }

    static async reject(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da rejeição é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await this.getRaw(id);
        if (!EM_ANALISE.includes(existing.status)) {
            throw new ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: { status: 'rejeitada', reviewed_by: moderatorId, reviewed_at: new Date(), rejection_reason: trimmed, ...SEM_PENDENCIA },
        });
        await registrarEvento(id, 'rejeitada', moderatorId, trimmed);
        await NotificacaoService.emit({
            usuarioId: existing.requested_by,
            tipo: 'grupo_vendedor_autorizado',
            titulo: 'A solicitação de venda do grupo foi rejeitada',
            corpo: trimmed,
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            grupoId: existing.grupo_id,
            createdBy: moderatorId,
        });
        return (await hydrate([await prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]))[0];
    }

    /**
     * D136 (2026-12-13): falta um documento do grupo (contrato social, cartão
     * do CNPJ, ata…). A moderação diz QUAL e escreve a mensagem; o pedido sai
     * da fila (`aguardando_documento`) e quem pediu é avisado. Pode ser pedido
     * de novo enquanto o grupo não enviar (corrige o pedido anterior).
     */
    static async pedirDocumento(id: string, moderatorId: string, documento: string, mensagem: string) {
        const doc = (documento ?? '').trim();
        const msg = (mensagem ?? '').trim();
        if (!doc) throw new ValidationError('Diga qual documento está faltando');
        if (doc.length > DOCUMENTO_PEDIDO_MAX) throw new ValidationError(`Nome do documento muito longo (máximo ${DOCUMENTO_PEDIDO_MAX} caracteres)`);
        if (!msg) throw new ValidationError('Escreva a mensagem que o grupo vai ler');
        if (msg.length > MENSAGEM_PEDIDO_MAX) throw new ValidationError(`Mensagem muito longa (máximo ${MENSAGEM_PEDIDO_MAX} caracteres)`);
        const existing = await this.getRaw(id);
        if (!EM_ANALISE.includes(existing.status)) {
            throw new ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: {
                status: 'aguardando_documento',
                documento_pedido: doc, documento_pedido_mensagem: msg,
                documento_pedido_em: new Date(), documento_pedido_por: moderatorId,
            },
        });
        await registrarEvento(id, 'documento_pedido', moderatorId, `${doc}: ${msg}`);
        await this.avisarGestoras(existing, {
            tipo: 'grupo_vendedor_autorizado',
            titulo: `A moderação pediu um documento do grupo: ${doc}`,
            corpo: `${msg} Envie a foto ou o PDF do documento em "Vender pelo grupo".`,
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            // D163: marca o pedido de documento — dá destino (e push) ao aviso:
            // o toque abre o "Vender pelo grupo", onde se envia a foto.
            dados: { evento: EVENTO_DOCUMENTO_PEDIDO },
            createdBy: moderatorId,
        });
        return (await hydrate([await prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]))[0];
    }

    /**
     * Quem ADMINISTRA o grupo responde ao pedido de documento (não só quem
     * fez o pedido de venda: a pessoa pode estar fora). O anexo entra no
     * pedido e ele volta para a fila; a moderação é avisada.
     */
    static async enviarDocumentoPedido(id: string, userId: string, imagens: string | string[]) {
        // D146: um documento pode ter mais de uma foto.
        const imagemIds = [...new Set(Array.isArray(imagens) ? imagens : [imagens])];
        if (imagemIds.length === 0) throw new ValidationError('Envie ao menos uma foto ou um PDF do documento');
        const existing = await prisma.grupoVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, grupo_id: true, status: true, documento_pedido: true },
        });
        if (!existing || !(await GrupoAuthService.canManage(userId, existing.grupo_id))) throw new NotFoundError('Solicitação');
        if (existing.status !== 'aguardando_documento') {
            throw new ValidationError('Esta solicitação não está esperando documento');
        }
        const minhas = await prisma.imagem.count({ where: { id: { in: imagemIds }, uploaded_by: userId, deleted: false } });
        if (minhas !== imagemIds.length) throw new ValidationError('Você só pode anexar imagens que você mesmo enviou');
        const pedido = existing.documento_pedido ?? 'Documento pedido pela moderação';
        // O `where` com o status segura dois envios ao mesmo tempo: só um volta a fila.
        const voltou = await prisma.$transaction(async (tx) => {
            const u = await tx.grupoVendedorAutorizacao.updateMany({
                where: { id, status: 'aguardando_documento' },
                data: { status: 'pendente', ...SEM_PENDENCIA },
            });
            if (u.count === 0) return false;
            // Um milissegundo entre uma e outra guarda a ordem em que foram escolhidas.
            const agora = Date.now();
            await tx.grupoVendedorDocumentoImagem.createMany({ data: imagemIds.map((imagem_id, i) => ({ autorizacao_id: id, imagem_id, descricao: pedido.slice(0, 255), uploaded_at: new Date(agora + i), enviado_por: userId })) });
            await tx.grupoVendedorAutorizacaoEvento.create({ data: { autorizacao_id: id, acao: 'documento_enviado', por: userId, motivo: imagemIds.length > 1 ? `${pedido} (${imagemIds.length} fotos)` : pedido } });
            return true;
        });
        if (!voltou) throw new ValidationError('Esta solicitação não está esperando documento');
        const grupo = (await fetchGrupoRefs([existing.grupo_id])).get(existing.grupo_id);
        for (const modId of await moderadores()) {
            await NotificacaoService.emit({
                usuarioId: modId,
                tipo: 'vendedor_documento_enviado',
                titulo: 'Documento pedido ao grupo chegou para conferência',
                corpo: `O grupo ${grupo?.nome ?? 'sem nome'} enviou "${pedido}". O pedido de venda do grupo voltou para a fila.`,
                refTipo: 'grupo_vendedor_autorizacao',
                refId: id,
                createdBy: userId,
            });
        }
        return { id, status: 'pendente' as const };
    }

    /**
     * Arquivo de um documento do grupo (bucket privado). A AUTORIZAÇÃO é da
     * rota (requireGrant moderacao/gerenciar); aqui só se confere o vínculo
     * documento → pedido, para o proxy nunca servir imagem de fora dele.
     */
    static async documentoArquivo(autorizacaoId: string, docId: string, moderadorId: string) {
        const doc = await prisma.grupoVendedorDocumentoImagem.findFirst({
            where: { id: docId, autorizacao_id: autorizacaoId },
            select: { imagem_id: true, autorizacao: { select: { requested_by: true } } },
        });
        if (!doc) throw new NotFoundError('Documento');
        // D138: quem consulta precisa estar identificada, e a consulta fica registrada.
        await IdentidadeService.registrarConsultaDeDocumento(moderadorId, {
            alvoTipo: 'grupo_documento', alvoId: autorizacaoId, usuarioId: doc.autorizacao.requested_by, oQue: 'Documento do pedido de venda do grupo',
        });
        return ImageService.resolveArquivoPrivado(doc.imagem_id);
    }

    /** Revoga uma aprovação anterior (violação encontrada depois). */
    static async revoke(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da revogação é obrigatório');
        const existing = await this.getRaw(id);
        if (existing.status !== 'aprovada') {
            throw new ValidationError('Apenas autorizações aprovadas podem ser revogadas');
        }
        await prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: { status: 'revogada', reviewed_by: moderatorId, reviewed_at: new Date(), rejection_reason: trimmed },
        });
        await registrarEvento(id, 'revogada', moderatorId, trimmed);
        // A01-5 (2026-12-21): revogar tira os anúncios do grupo do ar (pausados).
        const pausados = await prisma.produtoVenda.findMany({
            where: { grupo_vendedor_id: existing.grupo_id, ativo: true },
            select: { id: true },
        });
        if (pausados.length > 0) {
            await prisma.produtoVenda.updateMany({ where: { id: { in: pausados.map((p) => p.id) } }, data: { ativo: false, updated_at: new Date() } });
            await prisma.produtoEvento.createMany({
                data: pausados.map((p) => ({ produto_id: p.id, tipo: 'desativado', detalhe: 'autorização de venda do grupo revogada', created_by: moderatorId })),
            });
        }
        // D178: e cancela os pedidos sem pagamento do grupo.
        // Require tardio: os serviços de pedido importam este.
        const { CompraService } = require('./compraService') as typeof import('./compraService');
        const vendas = await CompraService.encerrarVendas({ grupo_vendedor_id: existing.grupo_id }, moderatorId);
        await NotificacaoService.emit({
            usuarioId: existing.requested_by,
            tipo: 'grupo_vendedor_autorizado',
            titulo: 'A autorização de venda do grupo foi revogada',
            corpo: trimmed,
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            grupoId: existing.grupo_id,
            createdBy: moderatorId,
        });
        const [linha] = await hydrate([await prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]);
        return { ...(linha as any), pedidos_cancelados: vendas.cancelados };
    }

    /**
     * Reverte uma revogação: revogada → aprovada de novo, na MESMA linha (o
     * dono não precisa pedir de novo). O motivo da revogação sai da linha
     * mas fica no histórico; a reativação entra lá com o motivo dela. A flag
     * is_vendedor do grupo volta a true, como em approve.
     */
    static async reactivate(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da reativação é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await this.getRaw(id);
        if (existing.status !== 'revogada') {
            throw new ValidationError('Só uma autorização revogada pode ser reativada');
        }
        const maisNova = await prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: existing.grupo_id, status: 'aprovada' },
            select: { id: true },
        });
        if (maisNova) throw new ValidationError('Este grupo já tem outra autorização aprovada — nada a reverter');
        await prisma.grupoVendedorAutorizacao.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderatorId, reviewed_at: new Date(), rejection_reason: null },
        });
        await registrarEvento(id, 'reativada', moderatorId, trimmed);
        await prisma.grupo.update({ where: { id: existing.grupo_id }, data: { is_vendedor: true } });
        await this.avisarGestoras(existing, {
            tipo: 'grupo_vendedor_autorizado',
            titulo: 'A autorização de venda do grupo foi restabelecida',
            corpo: `A revogação foi revertida pela moderação: ${trimmed}. O grupo já pode publicar anúncios de novo.`,
            refTipo: 'grupo_vendedor_autorizacao',
            refId: id,
            dados: { evento: EVENTO_REATIVADA },
            createdBy: moderatorId,
        });
        return (await hydrate([await prisma.grupoVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect })]))[0];
    }
}
