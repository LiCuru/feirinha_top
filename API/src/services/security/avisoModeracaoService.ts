import { prisma } from '../../prismaClient';
import { NotificacaoService } from '../marketplace/notificacaoService';

/**
 * Aviso à moderação de que chegou algo para conferir (D143, 2026-12-15).
 *
 * Antes, só o documento pedido (D95/D136) e a correção de CPF (D106)
 * avisavam quem modera; o pedido de venda, o documento de identidade, o
 * pedido de sementes e a denúncia entravam na fila em silêncio, e a
 * moderação só via ao abrir a tela. Agora cada um deles emite um aviso
 * (sino, tempo real e push) para toda conta com moderacao/gerenciar.
 *
 * O mesmo aviso é o que faz a tela da Moderação, se estiver aberta,
 * recarregar a fila certa (`views/Moderacao.vue` escuta o tipo).
 *
 * Os tipos começam com `moderacao_` e o destino de cada um está em
 * `URL_POR_TIPO` (notificacaoService.ts). O corpo nunca traz CPF, documento
 * nem o texto de uma denúncia: o aviso também vira push, que aparece na
 * tela bloqueada do celular.
 */
export type TipoAvisoModeracao =
    | 'moderacao_vendedor_pedido'
    | 'moderacao_grupo_pedido'
    | 'moderacao_identidade_enviada'
    | 'moderacao_denuncia'
    | 'moderacao_denuncia_usuario'
    // D178: entrega há 7 dias ou mais sem a nota exigida.
    | 'moderacao_nota_atrasada'
    // D179: pedido acima do teto de quem vende; pedido pago e não recebido.
    | 'moderacao_pedido_grande'
    | 'moderacao_nao_recebi';

/** Contas com grant de plataforma moderacao/gerenciar (mesma régua do requireGrant). */
export async function moderadores(): Promise<string[]> {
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

/**
 * Avisa cada moderadora. Nunca lança: o envio de quem pediu já foi gravado, e
 * uma falha no aviso não pode desfazê-lo. Quem modera e fez o próprio envio
 * não é avisada (regra geral do NotificacaoService: ninguém recebe aviso do
 * que ela mesma fez).
 */
export async function avisarModeracao(aviso: {
    tipo: TipoAvisoModeracao;
    titulo: string;
    corpo: string;
    refTipo?: string | null;
    refId?: string | null;
    /** null = o próprio sistema (rotina diária). */
    createdBy: string | null;
}): Promise<void> {
    try {
        for (const modId of await moderadores()) {
            await NotificacaoService.emit({
                usuarioId: modId,
                tipo: aviso.tipo,
                titulo: aviso.titulo,
                corpo: aviso.corpo,
                refTipo: aviso.refTipo ?? null,
                refId: aviso.refId ?? null,
                createdBy: aviso.createdBy,
            });
        }
    } catch (e) {
        console.error('avisarModeracao falhou:', e);
    }
}
