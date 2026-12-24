import { recusarDecisaoSobreSiMesma } from '../security/protecaoDeOperador';
import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { AppError, NotFoundError, ValidationError } from '../../middleware/errorHandler';
import { isValidCpf, somenteDigitos, formatarCpf } from '../fiscal/documentos';
import { fetchUserProfiles } from '../marketplace/marketplaceUtils';
import { NotificacaoService } from '../marketplace/notificacaoService';

/**
 * Correção de CPF de quem vende (D106, 2026-11-27).
 *
 * A moderação aprova quem vende conferindo o CPF da conta (documento, CPF
 * embutido no nome do MEI), e é esse CPF que vai no pedido para a nota e a
 * declaração. Se a pessoa pudesse trocá-lo sozinha depois, a aprovação
 * passaria a valer para um CPF que ninguém conferiu.
 *
 * Regra: com pedido de venda EM ANÁLISE ou APROVADO — o da própria pessoa, ou
 * o de um grupo que ela pediu — o CPF não muda nem sai direto nas
 * Configurações. A pessoa pede a correção; a moderação aprova (o CPF troca e
 * a mudança entra no histórico fiscal) ou recusa (com motivo). Quem só
 * compra, ou teve o pedido recusado/revogado, continua editando livremente.
 */

const TRAVA_PESSOA = ['pendente', 'aguardando_documento', 'aprovada'];
const TRAVA_GRUPO = ['pendente', 'aprovada'];
const MOTIVO_MAX = 500;

export const MSG_CPF_TRAVADO =
    'Seu CPF já foi enviado para a moderação conferir. Para corrigir, peça a correção em Configurações do perfil, no campo do CPF.';

export interface CpfCorrecaoDto {
    id: string;
    cpf_anterior: string | null;
    cpf_novo: string;
    motivo: string | null;
    status: string;
    created_at: Date;
    decidido_em: Date | null;
    motivo_recusa: string | null;
}

const SELECT = { id: true, usuario_id: true, cpf_anterior: true, cpf_novo: true, motivo: true, status: true, created_at: true, decidido_por: true, decidido_em: true, motivo_recusa: true } as const;

function dto(r: { id: string; cpf_anterior: string | null; cpf_novo: string; motivo: string | null; status: string; created_at: Date; decidido_em: Date | null; motivo_recusa: string | null }): CpfCorrecaoDto {
    return {
        id: r.id,
        cpf_anterior: r.cpf_anterior ? formatarCpf(r.cpf_anterior) : null,
        cpf_novo: formatarCpf(r.cpf_novo),
        motivo: r.motivo,
        status: r.status,
        created_at: r.created_at,
        decidido_em: r.decidido_em,
        motivo_recusa: r.motivo_recusa,
    };
}

/** Contas com grant de plataforma moderacao/gerenciar (mesma régua do requireGrant). */
async function moderadores(): Promise<string[]> {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
        prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
    ]);
    if (!f || !a) return [];
    const rows = await prisma.usuarioFuncionalidadeAcesso.findMany({
        where: { funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
        select: { usuario_id: true },
    });
    return [...new Set(rows.map((r) => r.usuario_id))];
}

export class CpfCorrecaoService {
    /** A pessoa tem pedido de venda em análise ou aprovado (dela ou de um grupo que ela pediu)? */
    static async temVendaConferida(usuarioId: string): Promise<boolean> {
        const [pessoa, grupo] = await Promise.all([
            prisma.usuarioVendedorAutorizacao.findFirst({ where: { usuario_id: usuarioId, status: { in: TRAVA_PESSOA } }, select: { id: true } }),
            prisma.grupoVendedorAutorizacao.findFirst({ where: { requested_by: usuarioId, status: { in: TRAVA_GRUPO } }, select: { id: true } }),
        ]);
        return !!pessoa || !!grupo;
    }

    /**
     * Chamado pelo PUT do CPF: lança 409 se a troca de `atual` para `novo`
     * precisa passar pela moderação. Sem CPF na conta não há o que proteger.
     */
    static async exigirTrocaLivre(usuarioId: string, atual: string | null, novo: string | null): Promise<void> {
        if (!atual || atual === (novo ?? '')) return;
        if (await this.temVendaConferida(usuarioId)) throw new AppError(409, MSG_CPF_TRAVADO, 'CPF_TRAVADO');
    }

    /** O que a tela de Configurações precisa: se está travado, o pedido em aberto e a última decisão. */
    static async situacao(usuarioId: string) {
        const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { cpf: true } });
        if (!u) throw new NotFoundError('Usuário');
        const [travado, pendente, ultima] = await Promise.all([
            u.cpf ? this.temVendaConferida(usuarioId) : Promise.resolve(false),
            prisma.usuarioCpfCorrecao.findFirst({ where: { usuario_id: usuarioId, status: 'pendente' }, select: SELECT }),
            prisma.usuarioCpfCorrecao.findFirst({ where: { usuario_id: usuarioId, status: { in: ['aprovada', 'recusada'] } }, orderBy: { decidido_em: 'desc' }, select: SELECT }),
        ]);
        return { travado, pendente: pendente ? dto(pendente) : null, ultima: ultima ? dto(ultima) : null };
    }

    static async pedir(usuarioId: string, cpfRaw: string | null | undefined, motivoRaw?: string | null) {
        const novo = somenteDigitos(cpfRaw);
        if (!isValidCpf(novo)) throw new ValidationError('CPF inválido (confira os dígitos)');
        const motivo = (motivoRaw ?? '').trim() || null;
        if (motivo && motivo.length > MOTIVO_MAX) throw new ValidationError(`Explicação muito longa (máximo ${MOTIVO_MAX} caracteres)`);
        const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { cpf: true } });
        if (!u) throw new NotFoundError('Usuário');
        if (!u.cpf || !(await this.temVendaConferida(usuarioId))) {
            throw new ValidationError('Você pode corrigir o CPF direto no campo, sem pedir à moderação');
        }
        if (u.cpf === novo) throw new ValidationError('Este já é o CPF da sua conta');
        const dono = await prisma.usuario.findFirst({ where: { cpf: novo, id: { not: usuarioId } }, select: { id: true } });
        if (dono) throw new ValidationError('CPF já cadastrado em outra conta');
        let row;
        try {
            row = await prisma.usuarioCpfCorrecao.create({
                data: { usuario_id: usuarioId, cpf_anterior: u.cpf, cpf_novo: novo, motivo },
                select: SELECT,
            });
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ValidationError('Você já tem um pedido de correção esperando a moderação');
            }
            throw e;
        }
        const quem = (await fetchUserProfiles([usuarioId])).get(usuarioId);
        for (const modId of await moderadores()) {
            await NotificacaoService.emit({
                usuarioId: modId,
                tipo: 'cpf_correcao_pedida',
                titulo: 'Pedido de correção de CPF',
                corpo: `${quem?.nome ?? quem?.username_slug ?? 'Uma pessoa que vende'} pediu para corrigir o CPF da conta.`,
                refTipo: 'usuario_cpf_correcao',
                refId: row.id,
                createdBy: usuarioId,
            });
        }
        return dto(row);
    }

    /** A própria pessoa desiste do pedido em aberto. */
    static async cancelar(usuarioId: string) {
        const r = await prisma.usuarioCpfCorrecao.updateMany({
            where: { usuario_id: usuarioId, status: 'pendente' },
            data: { status: 'cancelada', decidido_em: new Date() },
        });
        if (r.count === 0) throw new NotFoundError('Pedido de correção');
        return { ok: true };
    }

    /** Fila da moderação: pendentes (mais antigo primeiro) ou as decididas (mais recente primeiro). */
    static async listar(args: { status?: string | null } = {}) {
        const pendentes = !args.status || args.status === 'pendente';
        const rows = await prisma.usuarioCpfCorrecao.findMany({
            where: pendentes ? { status: 'pendente' } : { status: { in: ['aprovada', 'recusada'] } },
            orderBy: pendentes ? { created_at: 'asc' } : { decidido_em: 'desc' },
            take: 100,
            select: { ...SELECT, usuario: { select: { cpf: true, email: true } } },
        });
        const perfis = await fetchUserProfiles(rows.flatMap((r) => [r.usuario_id, r.decidido_por]));
        return rows.map((r) => {
            const p = perfis.get(r.usuario_id);
            return {
                ...dto(r),
                usuario: { id: r.usuario_id, nome: p?.nome ?? null, username_slug: p?.username_slug ?? null, email: r.usuario.email },
                cpf_atual: r.usuario.cpf ? formatarCpf(r.usuario.cpf) : null,
                decidido_por_nome: r.decidido_por ? perfis.get(r.decidido_por)?.nome ?? null : null,
            };
        });
    }

    static async aprovar(id: string, moderadorId: string, ip: string | null = null) {
        const pedido = await prisma.usuarioCpfCorrecao.findUnique({ where: { id }, select: SELECT });
        if (!pedido) throw new NotFoundError('Pedido de correção');
        if (pedido.status !== 'pendente') throw new ValidationError(`Este pedido já está ${pedido.status}`);
        await recusarDecisaoSobreSiMesma(pedido.usuario_id, moderadorId, 'aprovar a correção do seu próprio CPF');
        const dono = await prisma.usuario.findFirst({ where: { cpf: pedido.cpf_novo, id: { not: pedido.usuario_id } }, select: { id: true } });
        if (dono) throw new ValidationError('O CPF novo já está cadastrado em outra conta — recuse o pedido');
        try {
            await prisma.$transaction(async (tx) => {
                const marcou = await tx.usuarioCpfCorrecao.updateMany({
                    where: { id, status: 'pendente' },
                    data: { status: 'aprovada', decidido_por: moderadorId, decidido_em: new Date() },
                });
                if (marcou.count === 0) throw new ValidationError('Este pedido já foi decidido');
                const antes = await tx.usuario.findUnique({
                    where: { id: pedido.usuario_id },
                    select: { cpf: true, cnpj: true, razao_social: true, mei: true, inscricao_estadual: true, inscricao_estadual_uf: true, perfil_fiscal: true },
                });
                if (!antes) throw new NotFoundError('Usuário');
                await tx.usuario.update({ where: { id: pedido.usuario_id }, data: { cpf: pedido.cpf_novo } });
                // A troca entra no histórico fiscal (retenção de 6 anos), com o
                // CPF que saiu — é o registro de qual CPF valia em cada época.
                await tx.cadastroFiscalHistorico.create({
                    data: {
                        usuario_id: pedido.usuario_id,
                        de_perfil: antes.perfil_fiscal,
                        para_perfil: antes.perfil_fiscal,
                        snapshot: { ...antes, cpf: pedido.cpf_novo, cpf_anterior: antes.cpf, motivo: 'correcao_de_cpf', correcao_id: id },
                        alterado_por: moderadorId,
                        ip,
                    },
                });
            });
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ValidationError('O CPF novo já está cadastrado em outra conta — recuse o pedido');
            }
            throw e;
        }
        await NotificacaoService.emit({
            usuarioId: pedido.usuario_id,
            tipo: 'cpf_correcao_aprovada',
            titulo: 'CPF corrigido',
            corpo: 'A moderação aprovou a correção do seu CPF. O CPF novo já vale para os próximos pedidos.',
            refTipo: 'usuario_cpf_correcao',
            refId: id,
            createdBy: moderadorId,
        });
        return { ok: true };
    }

    static async recusar(id: string, moderadorId: string, motivoRaw: string | null | undefined) {
        const motivo = (motivoRaw ?? '').trim();
        if (!motivo) throw new ValidationError('Diga o motivo da recusa — a pessoa vai ler');
        if (motivo.length > MOTIVO_MAX) throw new ValidationError(`Motivo muito longo (máximo ${MOTIVO_MAX} caracteres)`);
        const pedido = await prisma.usuarioCpfCorrecao.findUnique({ where: { id }, select: { usuario_id: true, status: true } });
        if (!pedido) throw new NotFoundError('Pedido de correção');
        const r = await prisma.usuarioCpfCorrecao.updateMany({
            where: { id, status: 'pendente' },
            data: { status: 'recusada', decidido_por: moderadorId, decidido_em: new Date(), motivo_recusa: motivo },
        });
        if (r.count === 0) throw new ValidationError(`Este pedido já está ${pedido.status}`);
        await NotificacaoService.emit({
            usuarioId: pedido.usuario_id,
            tipo: 'cpf_correcao_recusada',
            titulo: 'Correção de CPF recusada',
            corpo: `A moderação não aprovou a correção do seu CPF. Motivo: ${motivo}`,
            refTipo: 'usuario_cpf_correcao',
            refId: id,
            createdBy: moderadorId,
        });
        return { ok: true };
    }
}
