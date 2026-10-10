import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError, ValidationError } from '../../middleware/errorHandler';
import { AdminActionLogService } from '../security/adminActionLogService';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { ContaExclusaoHistoricoService } from './contaExclusaoHistoricoService';

/**
 * Recuperação do histórico de uma conta apagada (D57, parte 2).
 *
 * Ao apagar a conta, o retrato fiscal vai para cadastro_fiscal_historico
 * (motivo 'exclusao_de_conta') e os pedidos ficam com "Conta removida". Uma
 * conta NOVA com o mesmo CPF/CNPJ não é ligada a nada disso por si só: quem
 * sabe o CPF de alguém não pode "herdar" o histórico dessa pessoa. O vínculo
 * (usuario.conta_anterior_id) só nasce por ato da moderação, depois de
 * aprovar o documento de identidade da conta nova, e fica na auditoria.
 */
export interface ContaAnteriorCandidata {
    usuario_id: string;
    apagada_em: Date | null;
    documento: 'cpf' | 'cnpj';
}

export class ContaAnteriorService {
    /** Conta apagada cujo retrato final bate com o CPF/CNPJ atual desta conta. */
    static async candidata(usuarioId: string): Promise<ContaAnteriorCandidata | null> {
        const u = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { cpf: true, cnpj: true, conta_anterior_id: true },
        });
        if (!u || u.conta_anterior_id) return null;
        const docs: Array<['cpf' | 'cnpj', string]> = [];
        if (u.cpf) docs.push(['cpf', u.cpf]);
        if (u.cnpj) docs.push(['cnpj', u.cnpj]);
        for (const [campo, valor] of docs) {
            const hist = await prisma.cadastroFiscalHistorico.findFirst({
                where: {
                    usuario_id: { not: usuarioId },
                    AND: [
                        { snapshot: { path: ['motivo'], equals: 'exclusao_de_conta' } },
                        { snapshot: { path: [campo], equals: valor } },
                    ],
                    usuario: { deleted: true },
                },
                orderBy: { criado_em: 'desc' },
                select: { usuario_id: true, usuario: { select: { deleted_at: true } } },
            });
            if (!hist?.usuario_id) continue;
            // Já recuperada por outra conta? Então não é candidata para esta.
            const jaVinculada = await prisma.usuario.findFirst({ where: { conta_anterior_id: hist.usuario_id }, select: { id: true } });
            if (jaVinculada) continue;
            return { usuario_id: hist.usuario_id, apagada_em: hist.usuario?.deleted_at ?? null, documento: campo };
        }
        return null;
    }

    /** Moderação liga a conta nova à apagada. Exige identidade aprovada. */
    static async vincular(usuarioId: string, moderadorId: string, ip: string | null = null) {
        const ident = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: usuarioId }, select: { status: true } });
        if (ident?.status !== 'aprovada') {
            throw new ForbiddenError('Só depois de aprovar o documento de identidade desta conta');
        }
        const cand = await ContaAnteriorService.candidata(usuarioId);
        if (!cand) throw new ValidationError('Nenhuma conta apagada com o mesmo CPF/CNPJ para recuperar');
        await prisma.usuario.update({
            where: { id: usuarioId },
            data: { conta_anterior_id: cand.usuario_id, conta_anterior_vinculada_em: new Date(), conta_anterior_vinculada_por: moderadorId },
            select: { id: true },
        });
        await AdminActionLogService.record({
            adminId: moderadorId,
            action: 'conta_anterior_vinculada',
            targetType: 'usuario',
            targetId: usuarioId,
            reason: `documento de identidade aprovado; ${cand.documento} bate com a conta apagada ${cand.usuario_id}`,
            metadata: { conta_anterior_id: cand.usuario_id, documento: cand.documento },
            ipAddress: ip,
        });
        await ContaExclusaoHistoricoService.registrar({
            usuarioId, evento: 'conta_anterior_vinculada', atorId: moderadorId, contaRelacionadaId: cand.usuario_id, ip,
            detalhe: `Documento de identidade aprovado; o ${cand.documento.toUpperCase()} da conta nova bate com o retrato fiscal retido da conta apagada.`,
            metadata: { documento: cand.documento },
        });
        await ContaExclusaoHistoricoService.registrar({
            usuarioId: cand.usuario_id, evento: 'historico_recuperado_por', atorId: moderadorId, contaRelacionadaId: usuarioId, ip,
            detalhe: 'Cadastro fiscal e pedidos desta conta apagada passaram a ser vistos pela conta nova.',
        });
        await NotificacaoService.emit({
            usuarioId,
            tipo: 'conta_anterior_vinculada',
            titulo: 'Histórico da sua conta anterior recuperado',
            corpo: 'A moderação ligou esta conta à sua conta apagada. O cadastro fiscal e os pedidos antigos aparecem em Perfil e em "Baixar meus dados".',
            refTipo: 'usuario', refId: usuarioId, createdBy: moderadorId,
        });
        return { ok: true, conta_anterior_id: cand.usuario_id };
    }

    /** O que a conta nova passa a enxergar da antiga, depois do vínculo. */
    static async dadosRecuperados(usuarioId: string) {
        const u = await prisma.usuario.findUnique({
            where: { id: usuarioId },
            select: { conta_anterior_id: true, conta_anterior_vinculada_em: true },
        });
        if (!u?.conta_anterior_id) return null;
        const antigaId = u.conta_anterior_id;
        const [antiga, cadastroFiscalHistorico, compras, vendas] = await Promise.all([
            prisma.usuario.findUnique({ where: { id: antigaId }, select: { created_at: true, deleted_at: true } }),
            prisma.cadastroFiscalHistorico.findMany({
                where: { usuario_id: antigaId },
                orderBy: { criado_em: 'asc' },
                select: { de_perfil: true, para_perfil: true, snapshot: true, criado_em: true },
            }),
            prisma.compra.findMany({
                where: { usuario_comprador_id: antigaId },
                orderBy: { timestamp: 'desc' },
                select: { id: true, status: true, total_amount: true, timestamp: true, vendedor_documento: true, comprador_documento: true, nota_fiscal_chave: true },
            }),
            prisma.compra.findMany({
                where: { usuario_vendedor_id: antigaId },
                orderBy: { timestamp: 'desc' },
                select: { id: true, status: true, total_amount: true, timestamp: true, vendedor_documento: true, comprador_documento: true, nota_fiscal_chave: true },
            }),
        ]);
        return {
            conta_anterior_id: antigaId,
            criada_em: antiga?.created_at ?? null,
            apagada_em: antiga?.deleted_at ?? null,
            vinculada_em: u.conta_anterior_vinculada_em,
            cadastro_fiscal_historico: cadastroFiscalHistorico as Array<{ de_perfil: string | null; para_perfil: string; snapshot: Prisma.JsonValue; criado_em: Date }>,
            compras,
            vendas,
        };
    }
}
