import { prisma } from '../../prismaClient';

/**
 * Quantas pessoas usam o app instalado (PWA).
 *
 * Não há tabela própria: o app avisa a API por duas rotas que não gravam
 * nada por conta própria, e o registro fica onde já fica toda requisição
 * autenticada — `user_activity_log` (via middleware activityLogger). Contar é
 * ler esse log pelo endereço chamado:
 *
 *   POST /auth/pwa/aberto     o app foi aberto pelo ícone (modo "standalone").
 *                             Funciona em todo navegador, inclusive iPhone; o
 *                             app manda no máximo uma vez por dia por aparelho.
 *   POST /auth/pwa/instalado  o navegador avisou que a instalação terminou
 *                             (`appinstalled`). Só Chrome/Android e desktop.
 *
 * Limites, que a tela repete: é estimativa. Não enxerga quem desinstalou, quem
 * instalou e nunca abriu pelo ícone, nem quem não estava logada. E só alcança
 * o que o log ainda guarda (SECURITY_LOG_RETENTION_DAYS, 2 anos por padrão).
 */
export const PWA_ENDPOINT_ABERTO = '/auth/pwa/aberto';
export const PWA_ENDPOINT_INSTALADO = '/auth/pwa/instalado';

export interface PwaUsoResumo {
    dias: number;
    /** Pessoas distintas que abriram o app instalado nos últimos `dias`. */
    pessoas_no_periodo: number;
    /** Pessoas distintas que abriram o app instalado em todo o log guardado. */
    pessoas_total: number;
    /** Pessoas distintas cujo navegador avisou a instalação (todo o log). */
    instalacoes_avisadas: number;
    /** Última abertura registrada, ou null se nunca houve. */
    ultima_abertura: Date | null;
}

export class PwaUsoService {
    static async resumo(dias: number): Promise<PwaUsoResumo> {
        const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
        const [linha] = await prisma.$queryRaw<{
            no_periodo: bigint; total: bigint; instalacoes: bigint; ultima: Date | null;
        }[]>`
            SELECT
                COUNT(DISTINCT usuario_id) FILTER (WHERE endpoint = ${PWA_ENDPOINT_ABERTO} AND "timestamp" >= ${desde}) AS no_periodo,
                COUNT(DISTINCT usuario_id) FILTER (WHERE endpoint = ${PWA_ENDPOINT_ABERTO})                              AS total,
                COUNT(DISTINCT usuario_id) FILTER (WHERE endpoint = ${PWA_ENDPOINT_INSTALADO})                           AS instalacoes,
                MAX("timestamp")           FILTER (WHERE endpoint = ${PWA_ENDPOINT_ABERTO})                              AS ultima
            FROM user_activity_log
            WHERE endpoint IN (${PWA_ENDPOINT_ABERTO}, ${PWA_ENDPOINT_INSTALADO})
              AND http_method = 'POST'
              AND status_code = 204
        `;
        return {
            dias,
            pessoas_no_periodo: Number(linha?.no_periodo ?? 0),
            pessoas_total: Number(linha?.total ?? 0),
            instalacoes_avisadas: Number(linha?.instalacoes ?? 0),
            ultima_abertura: linha?.ultima ?? null,
        };
    }
}
