import { recusarDecisaoSobreSiMesma } from '../security/protecaoDeOperador';
import { prisma } from '../../prismaClient';
import { ModeracaoEventoService } from '../security/moderacaoEventoService';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ImageService } from '../content/imageService';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { ContaAnteriorService, type ContaAnteriorCandidata } from './contaAnteriorService';
import { avisarModeracao } from '../security/avisoModeracaoService';

/**
 * Identidade do usuário — o documento (RG/CNH, foto ou PDF) que a LENTE de
 * grupo exige: qualquer pessoa com qualquer grant num grupo só age em nome
 * dele com a identidade APROVADA pela moderação (a mesma que modera a
 * entrada de vendedores — grant moderacao/gerenciar).
 *
 * Por quê: em disputa (CDC art. 13 III por analogia; Decreto 7.962; Marco
 * Civil art. 15), a plataforma que não sabe QUEM vendeu vira o único réu
 * alcançável. O documento fica DEPOIS da aprovação — identificar é o
 * propósito — no bucket privado (pasta documentos/), servido só pelo proxy
 * autenticado (dono ou moderador). LGPD: minimização = um documento por
 * usuário (reenvio substitui), nada de dossiê.
 *
 * Ciclo: (nenhum) → enviar → 'pendente' → aprovar/'aprovada' ou
 * rejeitar/'rejeitada' (motivo) → reenviar volta a 'pendente'. O gate da
 * lente (middleware resolveGrupoContexto*) chama `exigirAprovada`.
 */
export type IdentidadeStatus = 'nenhum' | 'pendente' | 'aprovada' | 'rejeitada';

const GATE_DESLIGADO = () => process.env.IDENTIDADE_EXIGIR === 'false';

export class IdentidadeService {
    /** O gate está ligado? (IDENTIDADE_EXIGIR=false desliga — dev/teste.) */
    static exigida(): boolean {
        return !GATE_DESLIGADO();
    }

    /** Envia (ou reenvia) o documento — upload já feito no bucket privado. */
    static async enviar(usuarioId: string, imagemId: string) {
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
        if (!img || img.deleted) throw new NotFoundError('Imagem');
        if (img.uploaded_by !== usuarioId) throw new ForbiddenError('A imagem não é um upload seu');
        const atual = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } });
        if (atual?.status === 'aprovada') {
            throw new ValidationError('Sua identidade já foi aprovada — não há o que reenviar');
        }
        const linha = await prisma.usuarioIdentidade.upsert({
            where: { usuario_id: usuarioId },
            create: { usuario_id: usuarioId, imagem_id: imagemId },
            update: { imagem_id: imagemId, status: 'pendente', enviado_em: new Date(), reviewed_by: null, reviewed_at: null, rejection_reason: null },
            select: { id: true },
        });
        // D81: o reenvio sobrescreve a linha; a trilha guarda cada envio (e cada rejeição anterior).
        await ModeracaoEventoService.registrar({ alvoTipo: 'identidade', alvoId: linha.id, acao: 'identidade_enviada', usuarioId, por: usuarioId });
        // D143: a moderação fica sabendo na hora que há um documento para conferir.
        const quem = (await fetchUserProfiles([usuarioId])).get(usuarioId);
        await avisarModeracao({
            tipo: 'moderacao_identidade_enviada',
            titulo: 'Documento de identidade para conferir',
            corpo: `${quem?.nome ?? quem?.username_slug ?? 'Uma pessoa'} enviou o documento de identidade. Ele está na fila de Identidades.`,
            refTipo: 'usuario_identidade',
            refId: linha.id,
            createdBy: usuarioId,
        });
        return this.status(usuarioId);
    }

    /**
     * O documento do pedido de venda vale como identidade (2026-12-13).
     *
     * Quem pede para vender já envia um documento com foto, e a moderação só
     * aprova depois de conferir (e, desde a D132, de conversar com a pessoa).
     * Pedir o mesmo documento outra vez, quando ela cria ou entra num grupo,
     * era trabalho dobrado para ela e para a moderação. Se a autorização de
     * venda mais recente está APROVADA e tem documento, a identidade passa a
     * constar como aprovada, apontando para aquele mesmo arquivo e para quem
     * aprovou a venda.
     *
     * Não mexe em identidade já aprovada, nem em REJEITADA (a moderação disse
     * não àquele documento de propósito; a pessoa reenvia). Chamado na
     * aprovação da venda e, para quem foi aprovada antes desta data, na
     * primeira vez que a identidade é consultada. Devolve se aproveitou.
     */
    static async aproveitarDocumentoDeVendedor(usuarioId: string): Promise<boolean> {
        const atual = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } });
        if (atual?.status === 'aprovada' || atual?.status === 'rejeitada') return false;
        const venda = await prisma.usuarioVendedorAutorizacao.findFirst({
            where: { usuario_id: usuarioId },
            orderBy: { submitted_at: 'desc' },
            select: {
                status: true, reviewed_by: true, reviewed_at: true,
                documentos: { orderBy: { uploaded_at: 'asc' }, take: 1, select: { imagem_id: true } },
            },
        });
        const imagemId = venda?.documentos[0]?.imagem_id;
        if (venda?.status !== 'aprovada' || !imagemId) return false;
        const dados = { imagem_id: imagemId, status: 'aprovada', reviewed_by: venda.reviewed_by, reviewed_at: venda.reviewed_at ?? new Date(), rejection_reason: null };
        const linha = await prisma.usuarioIdentidade.upsert({
            where: { usuario_id: usuarioId },
            create: { usuario_id: usuarioId, ...dados },
            update: dados,
            select: { id: true },
        });
        await ModeracaoEventoService.registrar({
            alvoTipo: 'identidade', alvoId: linha.id, acao: 'identidade_aprovada', usuarioId,
            por: venda.reviewed_by ?? usuarioId, motivo: 'Documento do pedido de venda aprovado: vale como identidade',
        });
        return true;
    }

    /**
     * O grupo VENDE pela feirinha? (D137, 2026-12-14)
     *
     * A identidade deixou de ser exigida de todo grupo: criar um grupo e usar
     * as outras partes dele (produção, finanças) não pede documento. Quando a
     * moderação APROVA a venda do grupo, a lente dele passa a exigir a
     * identidade aprovada de cada membro. A última solicitação decide, como
     * em GrupoVendedorAutorizacaoService.isApproved (repetido aqui para este
     * serviço não importar aquele, que já importa este).
     */
    static async grupoVende(grupoId: string): Promise<boolean> {
        const ultima = await prisma.grupoVendedorAutorizacao.findFirst({
            where: { grupo_id: grupoId },
            orderBy: { submitted_at: 'desc' },
            select: { status: true },
        });
        return ultima?.status === 'aprovada';
    }

    /**
     * Estado do próprio usuário — o que o modal da lente lê. Com `grupoId`,
     * `exigida` diz se a lente DAQUELE grupo pede a identidade (só grupo que
     * vende); sem ele, diz só se o gate está ligado.
     */
    static async status(usuarioId: string, grupoId: string | null = null): Promise<{ status: IdentidadeStatus; enviado_em: Date | null; motivo: string | null; exigida: boolean }> {
        await this.aproveitarDocumentoDeVendedor(usuarioId);
        const exigida = !GATE_DESLIGADO() && (grupoId ? await this.grupoVende(grupoId) : true);
        const r = await prisma.usuarioIdentidade.findUnique({
            where: { usuario_id: usuarioId },
            select: { status: true, enviado_em: true, rejection_reason: true },
        });
        if (!r) return { status: 'nenhum', enviado_em: null, motivo: null, exigida };
        return { status: r.status as IdentidadeStatus, enviado_em: r.enviado_em, motivo: r.rejection_reason, exigida };
    }

    /**
     * Gate da lente: num grupo que VENDE, sem identidade aprovada não há ação
     * em nome do grupo (D137). Num grupo que não vende, passa. Sem `grupoId`
     * a exigência vale sempre (uso fora de grupo).
     */
    static async exigirAprovada(usuarioId: string, grupoId: string | null = null): Promise<void> {
        if (GATE_DESLIGADO()) return;
        if (grupoId && !(await this.grupoVende(grupoId))) return;
        let r = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } });
        if (r?.status === 'aprovada') return;
        // Vendedora já aprovada com documento: ele vale como identidade.
        if (await this.aproveitarDocumentoDeVendedor(usuarioId)) return;
        r = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } });
        // Mensagem estável — o frontend NÃO parseia isto (ele lê GET
        // /auth/identidade), mas quem bater na API crua entende o porquê.
        throw new ForbiddenError(
            r?.status === 'pendente'
                ? 'Sua identidade está em análise — aguarde a aprovação para agir por um grupo que vende'
                : 'Envie seu documento de identidade para agir em nome de um grupo que vende',
        );
    }

    /** Fila da moderação: pendentes primeiro, depois decididas recentes. */
    static async listar(status: 'pendente' | 'aprovada' | 'rejeitada' = 'pendente', limit = 50, busca: string | null = null) {
        // Busca pelo nome ou pelo @ da pessoa (2026-12-13). Com busca, olha
        // todas as identidades daquele estado, não só as 50 mais recentes.
        const termo = (busca ?? '').trim().replace(/^@+/, '').slice(0, 100);
        let idsDaBusca: string[] | null = null;
        if (termo) {
            const [porArroba, porNome] = await Promise.all([
                prisma.usuario.findMany({ where: { username_slug: { contains: termo, mode: 'insensitive' } }, select: { id: true }, take: 300 }),
                prisma.usuarioNome.findMany({ where: { nome: { contains: termo, mode: 'insensitive' } }, select: { usuario_id: true }, take: 300 }),
            ]);
            idsDaBusca = [...new Set([...porArroba.map((u) => u.id), ...porNome.map((n) => n.usuario_id)])];
            if (idsDaBusca.length === 0) return [];
        }
        const rows = await prisma.usuarioIdentidade.findMany({
            where: { status, ...(idsDaBusca ? { usuario_id: { in: idsDaBusca } } : {}) },
            orderBy: { enviado_em: status === 'pendente' ? 'asc' : 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: { id: true, usuario_id: true, status: true, enviado_em: true, reviewed_at: true, rejection_reason: true },
        });
        return this.montar(rows);
    }

    /** Uma identidade, com tudo o que a moderação vê ao abrir o cartão (D140). */
    static async detalhe(id: string) {
        const row = await prisma.usuarioIdentidade.findUnique({
            where: { id },
            select: { id: true, usuario_id: true, status: true, enviado_em: true, reviewed_at: true, rejection_reason: true },
        });
        if (!row) throw new NotFoundError('Identidade');
        return (await this.montar([row]))[0];
    }

    private static async montar(rows: Array<{ id: string; usuario_id: string; status: string; enviado_em: Date; reviewed_at: Date | null; rejection_reason: string | null }>) {
        const perfis = await fetchUserProfiles(rows.map((r) => r.usuario_id));
        // Conta apagada com o mesmo CPF/CNPJ (D57): a moderação decide, depois
        // de aprovar o documento, se liga o histórico à conta nova.
        const vinculos = await prisma.usuario.findMany({
            where: { id: { in: rows.map((r) => r.usuario_id) } },
            select: { id: true, cpf: true, conta_anterior_id: true, conta_anterior_vinculada_em: true },
        });
        const vinculoPor = new Map(vinculos.map((v) => [v.id, v]));
        const candidatas = new Map<string, ContaAnteriorCandidata | null>();
        for (const r of rows) {
            if (r.status === 'rejeitada') continue;
            candidatas.set(r.usuario_id, await ContaAnteriorService.candidata(r.usuario_id));
        }
        return rows.map((r) => ({
            id: r.id,
            usuario: perfis.get(r.usuario_id) ?? { id: r.usuario_id, nome: null },
            status: r.status,
            enviado_em: r.enviado_em,
            reviewed_at: r.reviewed_at,
            rejection_reason: r.rejection_reason,
            // CPF cadastrado na conta, para conferir com o do documento (D125:
            // o entregador informa o CPF; pode faltar em conta antiga).
            cpf: vinculoPor.get(r.usuario_id)?.cpf ?? null,
            arquivo_url: `/auth/moderacao/identidades/${r.id}/arquivo`,
            conta_anterior_candidata: candidatas.get(r.usuario_id) ?? null,
            conta_anterior_vinculada_em: vinculoPor.get(r.usuario_id)?.conta_anterior_vinculada_em ?? null,
        }));
    }

    /** Liga a conta nova à apagada (D57). O service de conta anterior exige identidade aprovada. */
    static async vincularContaAnterior(id: string, moderadorId: string, ip: string | null) {
        const r = await prisma.usuarioIdentidade.findUnique({ where: { id }, select: { usuario_id: true } });
        if (!r) throw new NotFoundError('Identidade');
        return ContaAnteriorService.vincular(r.usuario_id, moderadorId, ip);
    }

    static async aprovar(id: string, moderadorId: string) {
        const r = await prisma.usuarioIdentidade.findUnique({ where: { id }, select: { usuario_id: true, status: true } });
        if (!r) throw new NotFoundError('Identidade');
        if (r.status === 'aprovada') return { ok: true };
        await recusarDecisaoSobreSiMesma(r.usuario_id, moderadorId, 'aprovar a sua própria identidade');
        await prisma.usuarioIdentidade.update({
            where: { id },
            data: { status: 'aprovada', reviewed_by: moderadorId, reviewed_at: new Date(), rejection_reason: null },
        });
        await ModeracaoEventoService.registrar({ alvoTipo: 'identidade', alvoId: id, acao: 'identidade_aprovada', usuarioId: r.usuario_id, por: moderadorId });
        await NotificacaoService.emit({
            usuarioId: r.usuario_id,
            tipo: 'identidade_aprovada',
            titulo: 'Identidade aprovada',
            corpo: 'Seu documento de identidade foi aprovado. Você já pode agir em nome dos seus grupos e pedir corridas como entregador.',
            refTipo: 'usuario_identidade', refId: id, createdBy: moderadorId,
        });
        return { ok: true };
    }

    static async rejeitar(id: string, moderadorId: string, motivo: string) {
        const limpo = (motivo ?? '').trim();
        if (!limpo) throw new ValidationError('Informe o motivo da rejeição — a pessoa precisa saber o que corrigir');
        const r = await prisma.usuarioIdentidade.findUnique({ where: { id }, select: { usuario_id: true } });
        if (!r) throw new NotFoundError('Identidade');
        await prisma.usuarioIdentidade.update({
            where: { id },
            data: { status: 'rejeitada', reviewed_by: moderadorId, reviewed_at: new Date(), rejection_reason: limpo.slice(0, 500) },
        });
        await ModeracaoEventoService.registrar({ alvoTipo: 'identidade', alvoId: id, acao: 'identidade_rejeitada', usuarioId: r.usuario_id, por: moderadorId, motivo: limpo });
        await NotificacaoService.emit({
            usuarioId: r.usuario_id,
            tipo: 'identidade_rejeitada',
            titulo: 'Documento não aceito',
            corpo: `Seu documento de identidade não foi aceito: ${limpo.slice(0, 200)}. Toque neste aviso para enviar outro.`,
            refTipo: 'usuario_identidade', refId: id, createdBy: moderadorId,
        });
        return { ok: true };
    }

    /**
     * Arquivo do documento (bucket privado) — dono ou moderador. `id` é a
     * linha de usuario_identidade, nunca a imagem direto: a autorização é
     * daqui.
     */
    static async arquivo(id: string, viewerId: string) {
        const r = await prisma.usuarioIdentidade.findUnique({ where: { id }, select: { usuario_id: true, imagem_id: true } });
        if (!r) throw new NotFoundError('Identidade');
        if (r.usuario_id === viewerId) return ImageService.resolveArquivoPrivado(r.imagem_id);
        if (!(await this.ehModerador(viewerId))) {
            throw new ForbiddenError('Só a própria pessoa ou a moderação vê este documento');
        }
        await this.registrarConsultaDeDocumento(viewerId, { alvoTipo: 'identidade', alvoId: id, usuarioId: r.usuario_id, oQue: 'Documento de identidade' });
        return ImageService.resolveArquivoPrivado(r.imagem_id);
    }

    /** A própria pessoa que modera já se identificou? (identidade aprovada) */
    static async moderadorIdentificado(moderadorId: string): Promise<boolean> {
        if (GATE_DESLIGADO()) return true;
        const r = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: moderadorId }, select: { status: true } });
        if (r?.status === 'aprovada') return true;
        return this.aproveitarDocumentoDeVendedor(moderadorId);
    }

    /**
     * Consulta de documento alheio pela moderação (D138, 2026-12-14).
     *
     * Duas travas, nesta ordem: (1) quem consulta precisa estar IDENTIFICADA,
     * com a própria identidade aprovada, para que cada consulta tenha um
     * nome e um documento por trás; (2) a consulta é REGISTRADA na trilha da
     * moderação antes de o arquivo sair. Se o registro falhar, o arquivo não
     * é entregue. Vale para a identidade, para os documentos do pedido de
     * venda da pessoa e para os do grupo.
     */
    static async registrarConsultaDeDocumento(
        moderadorId: string,
        alvo: { alvoTipo: 'identidade' | 'usuario' | 'grupo_documento'; alvoId: string; usuarioId: string | null; oQue: string },
    ): Promise<void> {
        if (!(await this.moderadorIdentificado(moderadorId))) {
            throw new ForbiddenError('Para consultar documentos de outras pessoas, primeiro envie o seu próprio documento de identidade e aguarde a aprovação. Cada consulta fica registrada no seu nome.');
        }
        // 2026-12-26: `registrar` engolia a falha e o arquivo saía sem
        // registro. Aqui a gravação tem de dar certo, senão a consulta para.
        try {
            await ModeracaoEventoService.registrarOuFalhar({
                alvoTipo: alvo.alvoTipo, alvoId: alvo.alvoId, acao: 'documento_consultado',
                usuarioId: alvo.usuarioId, por: moderadorId, motivo: alvo.oQue,
            });
        } catch (err) {
            console.error('[Identidade] consulta de documento NÃO registrada; arquivo não entregue:', (err as Error)?.message);
            throw new Error('Não foi possível registrar esta consulta. O documento não foi aberto. Tente de novo.');
        }
    }

    /** Grant de plataforma moderacao/gerenciar (mesma régua do requireGrant). */
    private static async ehModerador(userId: string): Promise<boolean> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        if (!f || !a) return false;
        const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: { usuario_id: userId, funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
            select: { id: true },
        });
        return !!grant;
    }
}
