import { recusarDecisaoSobreSiMesma } from '../security/protecaoDeOperador';
import { ImageService } from '../content/imageService';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchOrigensUsuarios, isValidCpf, origemDoDono, municipioResolvivel, estadoDaEntrega, formaDeEntregaExigida } from './marketplaceUtils';
import { NotificacaoService, EVENTO_REATIVADA } from './notificacaoService';
import { TermsService } from '../user/termsService';
import { FiscalService } from '../fiscal/fiscalService';
import { TesteFechadoService } from './testeFechadoService';
import { VendedorContatoService } from './vendedorContatoService';
import { IdentidadeService } from '../user/identidadeService';
import { moderadores, avisarModeracao } from '../security/avisoModeracaoService';

/**
 * Fila de aprovação manual de VENDEDORES — o coração do onboarding em tiers
 * do marketplace MVP:
 *
 *   Tier 0 (anunciar)  : conta + CPF válido + termos assinados + APROVAÇÃO
 *                        MANUAL nesta fila (documentos anexados; um moderador
 *                        com grant moderacao/gerenciar aprova/rejeita/revoga).
 *   Tier 1 (receber)   : chave Pix configurada no perfil. Checada no checkout
 *                        — um vendedor aprovado sem Pix pode anunciar, mas os
 *                        compradores não conseguem fechar pedido.
 *   Sementes: sem fila própria (D177, 2026-12-27). A triagem é feita aqui, na
 *   conversa com a pessoa e, se preciso, em "Pedir documento".
 *
 * Fluxo: request → listPending → approve/
 * reject → (revoke). "Está aprovado?" = última linha por submitted_at com
 * status='aprovada'.
 *
 * Kill-switch para dev: MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=false desliga o
 * gate de criação de anúncio (a fila continua existindo).
 *
 * Retenção (2026-08-23): os documentos NÃO são mais descartados após a
 * decisão — identificar quem vende é o propósito da coleta (CDC art. 13 III
 * por analogia; Decreto 7.962; Marco Civil). Ficam no bucket privado, só a
 * moderação os vê (proxy autenticado). LGPD segue pela minimização (só o que
 * identifica) e pela base legal declarada, não pelo descarte.
 */

const OBSERVACAO_MAX = 2000;
const REJECTION_MAX = 2000;

const DOCUMENTO_PEDIDO_MAX = 120;
const MENSAGEM_PEDIDO_MAX = 1000;

const ALL_STATUS = ['pendente', 'aguardando_documento', 'aprovada', 'rejeitada', 'revogada'] as const;
type Status = (typeof ALL_STATUS)[number];
/** Em análise = ainda sem decisão: na fila da moderação, ou esperando um documento da pessoa (D95). */
const EM_ANALISE: string[] = ['pendente', 'aguardando_documento'];
/** O que aconteceu com a solicitação — cada passo vira uma linha em *_evento. */
type Acao = 'aprovada' | 'rejeitada' | 'revogada' | 'reativada' | 'documento_pedido' | 'documento_enviado';
function isStatus(s: string): s is Status {
    return (ALL_STATUS as readonly string[]).includes(s);
}

interface RequestInput {
    documentos: Array<{ imagem_id: string; descricao?: string | null }>;
    observacao?: string | null;
}

/** O que a moderação lê de quem pede para vender. CPF e WhatsApp vão inteiros:
 *  a rota é só de quem tem `moderacao / gerenciar` (requireGrant). */
export interface CadastroParaModeracao {
    nome: string | null;
    cpf: string | null;
    whatsapp: string | null;
    cidade: string | null;
    uf: string | null;
}

export async function nomeAtual(usuarioId: string): Promise<string | null> {
    const n = await prisma.usuarioNome.findFirst({
        where: { usuario_id: usuarioId },
        orderBy: { timestamp: 'desc' },
        select: { nome: true },
    });
    return n?.nome?.trim() || null;
}

export async function cadastroParaModeracao(usuarioIds: string[]): Promise<Map<string, CadastroParaModeracao>> {
    const mapa = new Map<string, CadastroParaModeracao>();
    if (!usuarioIds.length) return mapa;
    const [usuarios, whatsapps, origens] = await Promise.all([
        prisma.usuario.findMany({ where: { id: { in: usuarioIds } }, select: { id: true, cpf: true } }),
        prisma.usuarioWhatsapp.findMany({
            where: { usuario_id: { in: usuarioIds }, deleted_at: null },
            orderBy: { added_at: 'desc' },
            select: { usuario_id: true, whatsapp_number: true },
        }),
        fetchOrigensUsuarios(usuarioIds),
    ]);
    for (const u of usuarios) {
        const origem = origens.get(u.id) ?? null;
        mapa.set(u.id, {
            nome: await nomeAtual(u.id),
            cpf: u.cpf ?? null,
            // O mais recente ainda ativo.
            whatsapp: whatsapps.find((w) => w.usuario_id === u.id)?.whatsapp_number ?? null,
            cidade: origem?.localidade ?? null,
            uf: origem?.uf ?? null,
        });
    }
    return mapa;
}

async function hydrate(rows: any[]) {
    const userIds = new Set<string>();
    for (const r of rows) {
        userIds.add(r.usuario_id);
        if (r.reviewed_by) userIds.add(r.reviewed_by);
        for (const e of r.eventos ?? []) if (e.por) userIds.add(e.por);
    }
    const profiles = await fetchUserProfiles([...userIds]);
    const cadastros = await cadastroParaModeracao([...new Set(rows.map((r) => r.usuario_id))]);
    // Moderação vê o perfil fiscal + documentos MASCARADOS do solicitante.
    const fiscais = new Map<string, Awaited<ReturnType<typeof FiscalService.resumoModeracao>>>();
    for (const id of new Set(rows.map((r) => r.usuario_id))) fiscais.set(id, await FiscalService.resumoModeracao(id));
    return rows.map((r) => ({
        id: r.id,
        usuario: profiles.get(r.usuario_id) ?? null,
        // Nome, CPF, WhatsApp e cidade de quem pede (2026-12-13): é com eles
        // que a moderação decide e chama a pessoa para conversar.
        cadastro: cadastros.get(r.usuario_id) ?? null,
        fiscal: fiscais.get(r.usuario_id) ?? null,
        status: r.status,
        observacao: r.observacao,
        submitted_at: r.submitted_at,
        reviewed_at: r.reviewed_at,
        reviewer: r.reviewed_by ? profiles.get(r.reviewed_by) ?? null : null,
        rejection_reason: r.rejection_reason,
        // D95: o documento que a moderação pediu e a mensagem dela (só em aguardando_documento).
        documento_pedido: r.documento_pedido ?? null,
        documento_pedido_mensagem: r.documento_pedido_mensagem ?? null,
        documento_pedido_em: r.documento_pedido_em ?? null,
        // Trilha completa de decisões (mais antiga primeiro) — o card da
        // moderação lista; a linha só guarda a última.
        historico: (r.eventos ?? []).map((e: any) => ({
            id: e.id,
            acao: e.acao as Acao,
            motivo: e.motivo,
            por: e.por ? profiles.get(e.por) ?? null : null,
            em: e.created_at,
        })),
        documentos: (r.documentos ?? []).map((d: any) => ({
            id: d.id,
            descricao: d.descricao,
            // Documento novo mora no bucket PRIVADO (a coluna guarda a key,
            // não uma URL) → sai pelo proxy autenticado da moderação. Legado
            // (URL pública http/data) continua direto.
            imagem_url: /^(https?:|data:)/.test(d.imagem?.imagem_url ?? '')
                ? d.imagem.imagem_url
                : d.imagem?.imagem_url ? `/auth/vendedor/autorizacao/${r.id}/documentos/${d.id}/arquivo` : null,
            uploaded_at: d.uploaded_at,
        })),
    }));
}

const fullSelect = {
    id: true,
    usuario_id: true,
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
        select: {
            id: true,
            descricao: true,
            uploaded_at: true,
            imagem: { select: { imagem_url: true } },
        },
    },
    eventos: {
        orderBy: { created_at: 'asc' },
        select: { id: true, acao: true, motivo: true, por: true, created_at: true },
    },
} as const;

// A lista de moderadoras mora em avisoModeracaoService (D143); reexportada aqui para quem já importava deste arquivo.
export { moderadores };

/** Limpa a pendência de documento da linha (decidiu, ou a pessoa enviou). */
const SEM_PENDENCIA = { documento_pedido: null, documento_pedido_mensagem: null, documento_pedido_em: null, documento_pedido_por: null } as const;

/** Uma linha no histórico da autorização. Append-only: nunca se edita. */
async function registrarEvento(autorizacaoId: string, acao: Acao, por: string, motivo: string | null) {
    await prisma.usuarioVendedorAutorizacaoEvento.create({
        data: { autorizacao_id: autorizacaoId, acao, por, motivo },
    });
}

export class VendedorAutorizacaoService {
    /** O gate de anúncio pode ser desligado em dev (default: exigido). */
    static aprovacaoExigida(): boolean {
        return process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO !== 'false';
    }

    /**
     * Submete uma solicitação de aprovação de vendedor. Pré-requisitos checados
     * AQUI (uma vez, no lugar certo) e não a cada criação de anúncio:
     *   - CPF válido no perfil (dígitos verificadores — tipográfico, não KYC;
     *     a identidade real é verificada pelo PSP no onboarding de recebimento);
     *   - termos de uso + política de privacidade assinados;
     *   - ao menos um documento anexado (imagens do próprio usuário).
     */
    static async request(userId: string, input: RequestInput) {
        const usuario = await prisma.usuario.findUnique({
            where: { id: userId },
            select: { cpf: true },
        });
        if (!usuario) throw new NotFoundError('Usuário');
        // Teste fechado (D100): só pede quem a moderação convidou.
        await TesteFechadoService.exigirPessoaConvidada(userId);
        if (!isValidCpf(usuario.cpf)) {
            throw new ValidationError(
                'Cadastre um CPF válido no seu perfil antes de solicitar aprovação como vendedor',
            );
        }
        // Nome exigido (2026-12-13): a moderação aprova uma pessoa, e é pelo
        // nome que ela confere o documento e chama para conversar.
        if (!(await nomeAtual(userId))) {
            throw new ValidationError('Informe o seu nome antes de solicitar aprovação como vendedor');
        }
        const consent = await TermsService.getUserConsentStatus(userId);
        if (consent.consentRequired) {
            throw new ValidationError(
                'Assine os termos de uso e a política de privacidade antes de solicitar aprovação como vendedor',
            );
        }
        // Cadastro fiscal respondido ("qual destes você tem?") — é ele que
        // decide a trava da nota no pedido. Gate desligável (FISCAL_EXIGIR_CADASTRO).
        await FiscalService.exigirCadastro({ usuarioId: userId });
        if (!input.documentos || input.documentos.length === 0) {
            throw new ValidationError('Envie ao menos um documento (ex.: foto do CPF)');
        }
        if (input.documentos.length > 10) {
            throw new ValidationError('Máximo de 10 documentos por solicitação');
        }
        if (input.observacao && input.observacao.length > OBSERVACAO_MAX) {
            throw new ValidationError(`Observação muito longa (máximo ${OBSERVACAO_MAX} caracteres)`);
        }

        const pendente = await prisma.usuarioVendedorAutorizacao.findFirst({
            where: { usuario_id: userId, status: { in: EM_ANALISE } },
            select: { id: true, status: true },
        });
        if (pendente) {
            throw new ValidationError(pendente.status === 'aguardando_documento'
                ? 'Sua solicitação está esperando um documento que a moderação pediu. Envie o documento em vez de abrir outra solicitação.'
                : 'Você já tem uma solicitação aguardando revisão');
        }

        // Toda imagem anexada precisa ser do próprio usuário (mesmo gate da
        // fila de sementes) — impede vincular documento de terceiros.
        const ids = input.documentos.map((d) => d.imagem_id);
        const imagens = await prisma.imagem.findMany({
            where: { id: { in: ids }, uploaded_by: userId, deleted: false },
            select: { id: true },
        });
        const foundIds = new Set(imagens.map((i) => i.id));
        if (ids.some((id) => !foundIds.has(id))) {
            throw new ValidationError('Você só pode anexar imagens que você mesmo enviou');
        }

        const created = await prisma.$transaction(async (tx) => {
            const row = await tx.usuarioVendedorAutorizacao.create({
                data: { usuario_id: userId, observacao: input.observacao ?? null },
                select: { id: true },
            });
            await tx.vendedorDocumentoImagem.createMany({
                data: input.documentos.map((d) => ({
                    autorizacao_id: row.id,
                    imagem_id: d.imagem_id,
                    descricao: d.descricao ?? null,
                })),
            });
            return row.id;
        });

        // D143: a moderação fica sabendo na hora que há um pedido na fila.
        await avisarModeracao({
            tipo: 'moderacao_vendedor_pedido',
            titulo: 'Novo pedido para vender',
            corpo: `${(await nomeAtual(userId)) ?? 'Uma pessoa'} pediu para vender na feirinha. O pedido está na fila de Usuários vendedores.`,
            refTipo: 'usuario_vendedor_autorizacao',
            refId: created,
            createdBy: userId,
        });
        return this.getById(created, userId, { allowOwner: true });
    }

    static async getById(id: string, viewerId: string, opts: { allowOwner?: boolean } = {}) {
        const row = await prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: fullSelect,
        });
        if (!row) throw new NotFoundError('Solicitação');
        if (row.usuario_id !== viewerId && !opts.allowOwner) {
            throw new ForbiddenError('Sem permissão');
        }
        const [hydrated] = await hydrate([row]);
        return hydrated;
    }

    /** Uma solicitação, com tudo o que a moderação vê ao abrir o cartão (D140). */
    static async porId(id: string) {
        const row = await prisma.usuarioVendedorAutorizacao.findUnique({ where: { id }, select: fullSelect });
        if (!row) throw new NotFoundError('Solicitação');
        return (await hydrate([row]))[0];
    }

    static async list(opts: { status?: string | null; usuarioId?: string | null; limit?: number }) {
        const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
        const where: any = {};
        if (opts.status && isStatus(opts.status)) where.status = opts.status;
        if (opts.usuarioId) where.usuario_id = opts.usuarioId;
        const rows = await prisma.usuarioVendedorAutorizacao.findMany({
            where,
            orderBy: { submitted_at: 'desc' },
            take: limit,
            select: fullSelect,
        });
        return hydrate(rows);
    }

    /**
     * Arquivo de um documento anexado (bucket privado). A AUTORIZAÇÃO é da
     * rota (requireGrant moderacao/gerenciar) — aqui só se resolve o vínculo
     * doc → imagem, para o proxy nunca servir imagem fora da solicitação.
     */
    static async documentoArquivo(autorizacaoId: string, docId: string, moderadorId: string) {
        const doc = await prisma.vendedorDocumentoImagem.findFirst({
            where: { id: docId, autorizacao_id: autorizacaoId },
            select: { imagem_id: true, autorizacao: { select: { usuario_id: true } } },
        });
        if (!doc) throw new NotFoundError('Documento');
        // D138: quem consulta precisa estar identificada, e a consulta fica registrada.
        await IdentidadeService.registrarConsultaDeDocumento(moderadorId, {
            alvoTipo: 'usuario', alvoId: doc.autorizacao.usuario_id, usuarioId: doc.autorizacao.usuario_id, oQue: 'Documento do pedido de venda',
        });
        return ImageService.resolveArquivoPrivado(doc.imagem_id);
    }

    /** Moderador aprova; o solicitante recebe uma notificação. */
    static async approve(id: string, moderatorId: string) {
        const existing = await prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        await recusarDecisaoSobreSiMesma(existing.usuario_id, moderatorId, 'aprovar o seu próprio pedido de venda');
        // Aguardando documento também pode ser decidida: a moderação pode
        // dispensar o documento (aprovar) ou desistir de esperar (rejeitar).
        if (!EM_ANALISE.includes(existing.status)) {
            throw new ValidationError(`Solicitação já está ${existing.status}`);
        }
        // D132 (2026-12-13): ninguém é aprovado sem que a moderação tenha
        // falado com a pessoa e registrado (conversa, vídeo ou visita).
        if (!(await VendedorContatoService.temContato(existing.usuario_id))) {
            throw new ValidationError('Registre a conversa com a pessoa antes de aprovar');
        }
        await prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderatorId, reviewed_at: new Date(), ...SEM_PENDENCIA },
        });
        await registrarEvento(id, 'aprovada', moderatorId, null);
        // O documento que acabou de ser conferido vale como identidade: a
        // pessoa não é chamada a enviar de novo ao criar ou entrar num grupo.
        await IdentidadeService.aproveitarDocumentoDeVendedor(existing.usuario_id);
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_autorizado',
            titulo: 'Cadastro de vendedor aprovado',
            corpo: 'Você já pode publicar anúncios na feirinha. Configure sua chave Pix no perfil para receber pagamentos.',
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            // D151: marca a aprovação — é o que dá destino (e push) a este aviso.
            dados: { evento: 'aprovada' },
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }

    static async reject(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da rejeição é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        if (!EM_ANALISE.includes(existing.status)) {
            throw new ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: {
                status: 'rejeitada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: trimmed,
                ...SEM_PENDENCIA,
            },
        });
        await registrarEvento(id, 'rejeitada', moderatorId, trimmed);
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_autorizado',
            titulo: 'Sua solicitação de cadastro de vendedor foi rejeitada',
            corpo: trimmed,
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }

    /**
     * D95 — faltou um documento: em vez de rejeitar (e a pessoa refazer tudo),
     * a moderação diz QUAL documento falta e escreve uma mensagem. A
     * solicitação sai da fila (`aguardando_documento`) e a pessoa é avisada;
     * no formulário de vender ela vê a mensagem e o campo para enviar a foto.
     * Pedir de novo enquanto espera troca o pedido (o anterior fica no histórico).
     */
    static async pedirDocumento(id: string, moderatorId: string, documento: string, mensagem: string) {
        const doc = (documento ?? '').trim();
        const msg = (mensagem ?? '').trim();
        if (!doc) throw new ValidationError('Diga qual documento está faltando');
        if (doc.length > DOCUMENTO_PEDIDO_MAX) throw new ValidationError(`Nome do documento muito longo (máximo ${DOCUMENTO_PEDIDO_MAX} caracteres)`);
        if (!msg) throw new ValidationError('Escreva a mensagem que a pessoa vai ler');
        if (msg.length > MENSAGEM_PEDIDO_MAX) throw new ValidationError(`Mensagem muito longa (máximo ${MENSAGEM_PEDIDO_MAX} caracteres)`);
        const existing = await prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        if (!EM_ANALISE.includes(existing.status)) {
            throw new ValidationError(`Solicitação já está ${existing.status}`);
        }
        await prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: {
                status: 'aguardando_documento',
                documento_pedido: doc, documento_pedido_mensagem: msg,
                documento_pedido_em: new Date(), documento_pedido_por: moderatorId,
            },
        });
        await registrarEvento(id, 'documento_pedido', moderatorId, `${doc}: ${msg}`);
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_documento_pedido',
            titulo: `A moderação pediu um documento: ${doc}`,
            corpo: `${msg} Envie a foto ou o PDF do documento em "Quero vender".`,
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }

    /**
     * D95 — a pessoa responde ao pedido: a foto entra na solicitação como
     * mais um documento (com o nome do que foi pedido), a solicitação volta
     * para a fila da moderação e quem modera é avisado.
     */
    static async enviarDocumentoPedido(id: string, userId: string, imagens: string | string[]) {
        // D146: um documento pode ter mais de uma foto.
        const imagemIds = [...new Set(Array.isArray(imagens) ? imagens : [imagens])];
        if (imagemIds.length === 0) throw new ValidationError('Envie ao menos uma foto ou um PDF do documento');
        const existing = await prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true, documento_pedido: true },
        });
        if (!existing || existing.usuario_id !== userId) throw new NotFoundError('Solicitação');
        if (existing.status !== 'aguardando_documento') {
            throw new ValidationError('Esta solicitação não está esperando documento');
        }
        const minhas = await prisma.imagem.count({ where: { id: { in: imagemIds }, uploaded_by: userId, deleted: false } });
        if (minhas !== imagemIds.length) throw new ValidationError('Você só pode anexar imagens que você mesmo enviou');
        const pedido = existing.documento_pedido ?? 'Documento pedido pela moderação';
        // O `where` com o status segura dois envios ao mesmo tempo: só um volta a fila.
        const voltou = await prisma.$transaction(async (tx) => {
            const u = await tx.usuarioVendedorAutorizacao.updateMany({
                where: { id, status: 'aguardando_documento' },
                data: { status: 'pendente', ...SEM_PENDENCIA },
            });
            if (u.count === 0) return false;
            // Um milissegundo entre uma e outra guarda a ordem em que foram escolhidas.
            const agora = Date.now();
            await tx.vendedorDocumentoImagem.createMany({ data: imagemIds.map((imagem_id, i) => ({ autorizacao_id: id, imagem_id, descricao: pedido.slice(0, 255), uploaded_at: new Date(agora + i) })) });
            await tx.usuarioVendedorAutorizacaoEvento.create({ data: { autorizacao_id: id, acao: 'documento_enviado', por: userId, motivo: imagemIds.length > 1 ? `${pedido} (${imagemIds.length} fotos)` : pedido } });
            return true;
        });
        if (!voltou) throw new ValidationError('Esta solicitação não está esperando documento');
        const quem = (await fetchUserProfiles([userId])).get(userId);
        for (const modId of await moderadores()) {
            await NotificacaoService.emit({
                usuarioId: modId,
                tipo: 'vendedor_documento_enviado',
                titulo: 'Documento pedido chegou para conferência',
                corpo: `${quem?.nome ?? quem?.username_slug ?? 'Uma pessoa'} enviou "${pedido}". A solicitação de vendedor voltou para a fila.`,
                refTipo: 'usuario_vendedor_autorizacao',
                refId: id,
                createdBy: userId,
            });
        }
        return this.getById(id, userId, { allowOwner: true });
    }

    /** Revoga uma aprovação anterior (violação encontrada depois). */
    static async revoke(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da revogação é obrigatório');
        const existing = await prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        if (existing.status !== 'aprovada') {
            throw new ValidationError('Apenas autorizações aprovadas podem ser revogadas');
        }
        await prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: {
                status: 'revogada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: trimmed,
            },
        });
        await registrarEvento(id, 'revogada', moderatorId, trimmed);
        // A01-5 (2026-12-21): revogar tira os anúncios da pessoa do ar. Antes
        // só a linha da autorização mudava e os anúncios seguiam à venda,
        // recebendo Pix. Ficam pausados (não apagados); voltam pela mão da
        // dona depois de uma nova aprovação.
        // D178: e cancela os pedidos sem pagamento, para ninguém pagar a quem
        // perdeu a autorização.
        const vendas = await this.tirarDoAr(existing.usuario_id, moderatorId, 'autorização de venda revogada');
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_autorizado',
            titulo: 'Sua autorização de vendedor foi revogada',
            corpo: trimmed,
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            createdBy: moderatorId,
        });
        return { ...(await this.getById(id, moderatorId, { allowOwner: true }) as any), pedidos_cancelados: vendas.cancelados };
    }

    /** Pausa os anúncios em nome da pessoa e encerra as vendas dela (compraCancelamento.encerrarVendas). */
    private static async tirarDoAr(usuarioId: string, moderatorId: string, detalhe: string, contaBloqueada = false) {
        const pausados = await prisma.produtoVenda.findMany({
            where: { usuario_vendedor_id: usuarioId, grupo_vendedor_id: null, ativo: true },
            select: { id: true },
        });
        if (pausados.length > 0) {
            await prisma.produtoVenda.updateMany({ where: { id: { in: pausados.map((p) => p.id) } }, data: { ativo: false, updated_at: new Date() } });
            await prisma.produtoEvento.createMany({
                data: pausados.map((p) => ({ produto_id: p.id, tipo: 'desativado', detalhe, created_by: moderatorId })),
            });
        }
        // Require tardio: os serviços de pedido importam este.
        const { CompraService } = require('./compraService') as typeof import('./compraService');
        const vendas = await CompraService.encerrarVendas({ usuario_vendedor_id: usuarioId, grupo_vendedor_id: null }, moderatorId, { contaBloqueada });
        return { pausados: pausados.length, ...vendas };
    }

    /**
     * D178 (2026-12-27): a conta foi bloqueada PARA SEMPRE na Segurança. O
     * bloqueio só impedia de entrar; os anúncios seguiam no ar recebendo Pix.
     * Agora a venda da pessoa cai junto: autorização revogada (se havia),
     * anúncios pausados, vendas não pagas canceladas, quem já pagou avisado, e
     * as compras não pagas dela canceladas (soltam o estoque dos outros).
     * Anúncio de grupo é do grupo: sai revogando o grupo.
     */
    static async encerrarContaBloqueada(usuarioId: string, adminId: string, motivo: string) {
        // Primeiro as vendas, com o aviso próprio do bloqueio; depois a revogação.
        const vendas = await this.tirarDoAr(usuarioId, adminId, 'conta bloqueada', true);
        const aut = await prisma.usuarioVendedorAutorizacao.findFirst({
            where: { usuario_id: usuarioId, status: 'aprovada' }, orderBy: { submitted_at: 'desc' }, select: { id: true },
        });
        if (aut) await this.revoke(aut.id, adminId, motivo);
        const { CompraService } = require('./compraService') as typeof import('./compraService');
        const compras = await CompraService.cancelarPendentesDoComprador(usuarioId, 'A conta de quem comprou foi bloqueada.', 'sistema', { atorId: adminId });
        return { anuncios_pausados: vendas.pausados, vendas_canceladas: vendas.cancelados, compradores_avisados: vendas.avisados, compras_canceladas: compras, venda_revogada: !!aut };
    }

    /**
     * Reverte uma revogação: revogada → aprovada de novo, na MESMA linha
     * (a pessoa não precisa reenviar documentos — a moderação mudou de ideia
     * ou a violação foi sanada). O motivo da revogação sai da linha, mas
     * continua no histórico; a reativação entra lá com o motivo dela.
     */
    static async reactivate(id: string, moderatorId: string, reason: string) {
        const trimmed = (reason ?? '').trim();
        if (!trimmed) throw new ValidationError('Motivo da reativação é obrigatório');
        if (trimmed.length > REJECTION_MAX) {
            throw new ValidationError(`Motivo muito longo (máximo ${REJECTION_MAX} caracteres)`);
        }
        const existing = await prisma.usuarioVendedorAutorizacao.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true },
        });
        if (!existing) throw new NotFoundError('Solicitação');
        if (existing.status !== 'revogada') {
            throw new ValidationError('Só uma autorização revogada pode ser reativada');
        }
        // Se, depois da revogação, a pessoa abriu uma solicitação nova que já
        // foi aprovada, reativar esta seria redundante e confundiria "última
        // linha aprovada" — a fila resolve isso sozinha; o moderador age lá.
        const maisNova = await prisma.usuarioVendedorAutorizacao.findFirst({
            where: { usuario_id: existing.usuario_id, status: 'aprovada' },
            select: { id: true },
        });
        if (maisNova) throw new ValidationError('Esta pessoa já tem outra autorização aprovada — nada a reverter');
        await prisma.usuarioVendedorAutorizacao.update({
            where: { id },
            data: {
                status: 'aprovada',
                reviewed_by: moderatorId,
                reviewed_at: new Date(),
                rejection_reason: null,
            },
        });
        await registrarEvento(id, 'reativada', moderatorId, trimmed);
        await NotificacaoService.emit({
            usuarioId: existing.usuario_id,
            tipo: 'vendedor_autorizado',
            titulo: 'Sua autorização de vendedor foi restabelecida',
            corpo: `A revogação foi revertida pela moderação: ${trimmed}. Você já pode publicar anúncios de novo.`,
            refTipo: 'usuario_vendedor_autorizacao',
            refId: id,
            dados: { evento: EVENTO_REATIVADA },
            createdBy: moderatorId,
        });
        return this.getById(id, moderatorId, { allowOwner: true });
    }


    /** Tier 0: o usuário está atualmente aprovado como vendedor? */
    static async isApproved(userId: string): Promise<boolean> {
        const row = await prisma.usuarioVendedorAutorizacao.findFirst({
            where: { usuario_id: userId },
            orderBy: { submitted_at: 'desc' },
            select: { status: true },
        });
        return row?.status === 'aprovada';
    }

    /**
     * Checklist completo de onboarding do vendedor — alimenta a tela "Quero
     * vender" do frontend. Cada tier diz o que falta em vez de só bloquear.
     */
    static async tierStatus(userId: string) {
        const [usuario, consent, aprovado, ultimaSolicitacao, origem, testeFechado, nome, entrega] = await Promise.all([
            prisma.usuario.findUnique({
                where: { id: userId },
                select: {
                    cpf: true,
                    pix_key: true,
                    // Formas de entrega (perfil → "Forma de entrega"): pelo
                    // menos uma precisa estar ativa para o checklist do
                    // onboarding marcar o item.
                    entrega_local_valor: true,
                    envio_correios: true,
                    retirada_local: true,
                    usuario_whatsapps: { where: { deleted_at: null }, take: 1, select: { id: true } },
                    perfil_fiscal: true,
                    perfil_fiscal_em: true,
                },
            }),
            TermsService.getUserConsentStatus(userId),
            this.isApproved(userId),
            prisma.usuarioVendedorAutorizacao.findFirst({
                where: { usuario_id: userId },
                orderBy: { submitted_at: 'desc' },
                select: { id: true, status: true, submitted_at: true, rejection_reason: true, documento_pedido: true, documento_pedido_mensagem: true, documento_pedido_em: true },
            }),
            origemDoDono(userId, null),
            TesteFechadoService.estadoPessoa(userId),
            nomeAtual(userId),
            estadoDaEntrega(userId, null),
        ]);
        if (!usuario) throw new NotFoundError('Usuário');

        const cpfValido = isValidCpf(usuario.cpf);
        const termosAssinados = !consent.consentRequired;
        const pixConfigurado = Boolean(usuario.pix_key);
        const exigido = this.aprovacaoExigida();
        // Endereço com município: é ele que define a região atendida (entrega
        // local e retirada). Sem isso o anúncio nasceria invisível para todo
        // comprador localizado, então bloqueia Tier 0 junto com a aprovação.
        const enderecoDefinido = municipioResolvivel(origem);
        // Ao menos uma forma de entrega escolhida: entrega na cidade (valor
        // definido, mesmo que 0 = grátis), Correios ou retirada no local.
        // Desde 2026-12-13 bloqueia o anúncio (liberado, abaixo), e o despacho
        // só conta com a conta do Melhor Envio conectada (estadoDaEntrega).
        const entregaConfigurada = entrega.configurada;

        return {
            // Tier 0 — pode anunciar?
            anunciar: {
                // 2026-12-13: sem forma de entrega valendo também não anuncia.
                liberado: (exigido ? aprovado : true) && enderecoDefinido && (entregaConfigurada || !formaDeEntregaExigida()),
                // Anunciar PELO GRUPO não depende do cadastro de vendedora da
                // pessoa (D152, 2026-12-20): valem a venda do grupo aprovada e a
                // identidade de quem anuncia, conferidas na publicação
                // (produtoVendaService). O campo fica, sempre true, para a
                // tela antiga não abrir o "Quero vender" sob a lente.
                liberado_pelo_grupo: true,
                aprovacao_exigida: exigido,
                // Teste fechado (D100): com o modo ligado, só convidados pedem a
                // autorização. A tela troca o formulário pela mensagem de teste.
                teste_fechado: testeFechado,
                requisitos: {
                    // Exigido para PEDIR a aprovação (request); não trava quem já vende.
                    nome_preenchido: Boolean(nome),
                    cpf_valido: cpfValido,
                    termos_assinados: termosAssinados,
                    // Recomendado (contato com o comprador), não bloqueante.
                    whatsapp_cadastrado: usuario.usuario_whatsapps.length > 0,
                    aprovado_como_vendedor: aprovado,
                    // Cadastro fiscal respondido (exigido na solicitação quando o gate está ligado).
                    cadastro_fiscal_respondido: FiscalService.respondido(usuario),
                    endereco_definido: enderecoDefinido,
                    entrega_configurada: entregaConfigurada,
                    // Despacho ligado sem a conta do Melhor Envio conectada: não vale.
                    despacho_sem_conta: entrega.despacho_sem_conta,
                },
                solicitacao: ultimaSolicitacao
                    ? {
                          id: ultimaSolicitacao.id,
                          status: ultimaSolicitacao.status,
                          submitted_at: ultimaSolicitacao.submitted_at,
                          rejection_reason: ultimaSolicitacao.rejection_reason,
                          // D95: o que a moderação pediu e a mensagem dela (aguardando_documento).
                          documento_pedido: ultimaSolicitacao.documento_pedido,
                          documento_pedido_mensagem: ultimaSolicitacao.documento_pedido_mensagem,
                          documento_pedido_em: ultimaSolicitacao.documento_pedido_em,
                      }
                    : null,
            },
            // Tier 1 — pode receber?
            receber: {
                liberado: pixConfigurado,
                pix_configurado: pixConfigurado,
            },
            // Cadastro fiscal: perfil derivado + grace (banner do perfil).
            fiscal: {
                perfil_fiscal: usuario.perfil_fiscal,
                respondido: FiscalService.respondido(usuario),
                exigido: FiscalService.cadastroExigido(),
                grace_ate: FiscalService.graceAte(),
            },
        };
    }
}
