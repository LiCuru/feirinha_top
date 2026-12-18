import { prisma } from '../../prismaClient';
import { NotificacaoService } from '../marketplace/notificacaoService';

/**
 * Aviso de alerta de segurança (2026-12-18, pedido da operadora).
 *
 * Antes, um alerta de segurança só era visto por quem abrisse a aba
 * Segurança. Agora, quando NASCE um alerta crítico ou de aviso, toda conta com
 * a permissão seguranca/gerenciar recebe uma notificação (sino, tempo real e
 * push), que abre a aba Segurança.
 *
 * Regras, para o aviso não virar ruído:
 *  - só alerta NOVO: um por episódio do histórico (security_alert_historico).
 *    O mesmo alerta continuar aberto não avisa de novo;
 *  - só severidade `critical` ou `warning`. Os informativos ficam na tela;
 *  - vários alertas nascendo no mesmo cálculo viram UM aviso, com a contagem;
 *  - no máximo um aviso a cada INTERVALO_MIN por pessoa enquanto o anterior
 *    não foi lido (um ataque gera alertas em rajada).
 *
 * O texto nunca traz nome, e-mail, IP nem o que aconteceu: o aviso vira push e
 * aparece na tela bloqueada do celular. Os detalhes ficam na aba.
 */
export const TIPO_AVISO_SEGURANCA = 'seguranca_alerta';
const INTERVALO_MIN = 30;

/** Contas com a permissão de plataforma seguranca/gerenciar (a mesma régua do requireAdmin). */
export async function administradorasDeSeguranca(): Promise<string[]> {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' }, select: { id: true } }),
        prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
    ]);
    if (!f || !a) return [];
    const rows = await prisma.usuarioFuncionalidadeAcesso.findMany({
        where: { funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
        select: { usuario_id: true },
    });
    return [...new Set(rows.map((r) => r.usuario_id))];
}

/** O texto do aviso: só a contagem, sem nenhum detalhe. */
export function textoDoAviso(criticos: number, avisos: number): { titulo: string; corpo: string } {
    const partes: string[] = [];
    if (criticos) partes.push(`${criticos} crítico${criticos > 1 ? 's' : ''}`);
    if (avisos) partes.push(`${avisos} aviso${avisos > 1 ? 's' : ''}`);
    const total = criticos + avisos;
    return {
        titulo: 'Alerta de segurança',
        corpo: `${total > 1 ? 'Novos alertas' : 'Novo alerta'}: ${partes.join(' e ')}. Abra a aba Segurança para ver.`,
    };
}

/**
 * Avisa quem cuida da segurança dos alertas que acabaram de nascer. Nunca
 * lança: o cálculo dos alertas não pode falhar por causa do aviso.
 * Devolve para quantas pessoas o aviso foi (serve aos testes).
 */
export async function avisarSeguranca(novos: ReadonlyArray<{ severity: string }>): Promise<number> {
    try {
        const criticos = novos.filter((n) => n.severity === 'critical').length;
        const avisos = novos.filter((n) => n.severity === 'warning').length;
        if (!criticos && !avisos) return 0;
        const { titulo, corpo } = textoDoAviso(criticos, avisos);
        const desde = new Date(Date.now() - INTERVALO_MIN * 60_000);
        let enviados = 0;
        for (const usuarioId of await administradorasDeSeguranca()) {
            const recente = await prisma.notificacao.findFirst({
                where: { usuario_id: usuarioId, tipo: TIPO_AVISO_SEGURANCA, lida: false, created_at: { gte: desde } },
                select: { id: true },
            });
            if (recente) continue;
            await NotificacaoService.emit({ usuarioId, tipo: TIPO_AVISO_SEGURANCA, titulo, corpo });
            enviados++;
        }
        return enviados;
    } catch (e) {
        console.error('avisarSeguranca falhou:', e);
        return 0;
    }
}
