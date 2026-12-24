import { prisma } from '../../prismaClient';
import { ForbiddenError } from '../../middleware/errorHandler';
import { AccessGrantService } from './accessGrantService';

/**
 * Quem tem papel menor não age sobre quem tem papel maior (revisão de
 * 2026-12-21, A01-8).
 *
 * Antes, a única trava da suspensão era "não suspender a si mesma": uma conta
 * só com `moderacao/gerenciar` suspendia a conta raiz, que perdia as sessões e
 * o login e não tinha como desfazer pelo painel. E entre contas raiz a
 * proteção só existia na senha provisória.
 *
 * Regra:
 *  - alvo com QUALQUER acesso de plataforma (moderação, mensalidades,
 *    conformidade, segurança) só sofre a ação se quem age for raiz;
 *  - alvo raiz não sofre a ação de OUTRA conta — nem de outra raiz.
 */
export async function temAcessoDePlataforma(usuarioId: string): Promise<boolean> {
    const grant = await prisma.usuarioFuncionalidadeAcesso.findFirst({
        where: { usuario_id: usuarioId, deleted_at: null },
        select: { id: true },
    });
    return grant !== null;
}

/** A mensagem da recusa, ou null quando a ação pode seguir (para controllers que respondem à mão). */
export async function motivoDaRecusaSeOperador(alvoId: string, atorId: string, acao: string): Promise<string | null> {
    if (alvoId === atorId) return null; // cada chamador decide o que fazer com "a própria conta"
    if (await AccessGrantService.userHasRootPermission(alvoId)) {
        return `Não é permitido ${acao} outra conta de operação de segurança.`;
    }
    if ((await temAcessoDePlataforma(alvoId)) && !(await AccessGrantService.userHasRootPermission(atorId))) {
        return `Não é permitido ${acao} uma conta com acesso de operação da plataforma.`;
    }
    return null;
}

export async function recusarSeAlvoForOperador(alvoId: string, atorId: string, acao: string): Promise<void> {
    const motivo = await motivoDaRecusaSeOperador(alvoId, atorId, acao);
    if (motivo) throw new ForbiddenError(motivo);
}

/**
 * Ninguém decide sobre si mesma (A01-7). Aprovar a própria identidade, o
 * próprio pedido de venda, a própria correção de CPF ou a própria mensalidade
 * anulava o sentido de existir uma conferência — em especial o da regra D138:
 * a moderadora só abre documentos alheios depois de OUTRA pessoa ter conferido
 * quem ela é.
 *
 * Exceção: a conta raiz (`seguranca/gerenciar`), que nasce fora do sistema
 * (script de criação) e é a âncora de confiança de uma instalação com uma só
 * operadora. Sem a exceção, a dona de uma feirinha recém-instalada não teria
 * quem aprovasse a identidade dela.
 */
export async function recusarDecisaoSobreSiMesma(alvoUsuarioId: string | null | undefined, atorId: string, oQue: string): Promise<void> {
    if (!alvoUsuarioId || alvoUsuarioId !== atorId) return;
    if (await AccessGrantService.userHasRootPermission(atorId)) return;
    throw new ForbiddenError(`Você não pode ${oQue}. Outra pessoa da moderação precisa decidir.`);
}
