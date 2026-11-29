import { prisma } from '../../prismaClient';
import { computeDeviceFingerprint } from '../auth/sessionServiceSecure';

/**
 * Unifica as linhas de `device_detail` gravadas pela regra ANTIGA do
 * identificador (User-Agent inteiro, com a versão do navegador) sob a regra
 * de 2026-11-28 (tipo do navegador + sistema, tipo de aparelho, tela sem
 * orientação, cor — ver generateDeviceFingerprint).
 *
 * Para cada linha recalcula o identificador a partir do que ela mesma guarda.
 * Linhas que chegam ao mesmo identificador são o mesmo aparelho visto em
 * versões diferentes do navegador: fica a mais antiga, tudo o que apontava
 * para as outras passa a apontar para ela (sessões, tentativas de login,
 * registro de atividade, aparelhos confiáveis e proibidos…), e as outras são
 * apagadas. A linha que fica guarda o navegador e a tela vistos por último.
 *
 * Roda uma vez por banco, pelo script `scripts/unificar-aparelhos.js`. Pode
 * rodar de novo: sem nada a unificar, não muda nada. Sem `aplicar`, só conta.
 * Linhas sem User-Agent (aparelho que não se identificou) ficam como estão.
 */

/** Toda coluna que aponta para device_detail.id. O teste confere esta lista contra o banco. */
export const COLUNAS_DE_APARELHO: ReadonlyArray<readonly [tabela: string, coluna: string]> = [
    ['auto_action_log', 'device_detail_id'],
    ['forbidden_device', 'device_detail_id'],
    ['login_attempt', 'device_detail_id'],
    ['password_reset_attempt', 'device_detail_asking_id'],
    ['password_reset_attempt', 'device_detail_confirmation_id'],
    ['sessao', 'device_detail_id'],
    ['sessao_detail', 'device_detail_id'],
    ['sessao_detail', 'suspicious_device_id'],
    ['suspicious_activity_log', 'device_detail_id'],
    ['two_factor_attempt', 'device_detail_id'],
    ['user_activity_log', 'device_detail_id'],
    ['usuario_aparelho_conhecido', 'device_detail_id'],
    ['usuario_forbidden_device', 'device_detail_id'],
    ['usuario_lockout', 'device_detail_id'],
    ['usuario_password', 'device_detail_id'],
    ['usuario_trusted_device', 'device_detail_id'],
];

export interface ResultadoUnificacao {
    linhas_antes: number;
    linhas_depois: number;
    /** Linhas apagadas por serem o mesmo aparelho de outra. */
    unificadas: number;
    /** Linhas que só tiveram o identificador recalculado. */
    recalculadas: number;
    aplicado: boolean;
}

export class DeviceUnificacaoService {
    static async unificar(opts: { aplicar: boolean; ids?: string[] } = { aplicar: false }): Promise<ResultadoUnificacao> {
        const linhas = await prisma.deviceDetail.findMany({
            where: opts.ids ? { id: { in: opts.ids } } : undefined,
            orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
        });

        // Agrupa pelo identificador novo; a primeira de cada grupo (a mais antiga) fica.
        const grupos = new Map<string, typeof linhas>();
        for (const l of linhas) {
            const novo = computeDeviceFingerprint({
                userAgent: l.user_agent, deviceType: l.device_type,
                screenResolution: l.screen_resolution, screenColorDepth: l.screen_color_depth,
            }) ?? l.fingerprint_hash ?? `sem-identificador:${l.id}`;
            const g = grupos.get(novo);
            if (g) g.push(l); else grupos.set(novo, [l]);
        }

        let unificadas = 0;
        let recalculadas = 0;
        for (const [novo, grupo] of grupos) {
            const [fica, ...saem] = grupo;
            const ultima = grupo[grupo.length - 1];
            const mudaHash = fica.fingerprint_hash !== novo && !novo.startsWith('sem-identificador:');
            if (!saem.length && !mudaHash) continue;
            unificadas += saem.length;
            if (mudaHash && !saem.length) recalculadas++;
            if (!opts.aplicar) continue;

            await prisma.$transaction(async (tx) => {
                for (const sai of saem) {
                    for (const [tabela, coluna] of COLUNAS_DE_APARELHO) {
                        // Nomes de tabela e coluna vêm da lista fixa acima; os ids vão como parâmetros.
                        await tx.$executeRawUnsafe(
                            `UPDATE "${tabela}" SET "${coluna}" = $1::uuid WHERE "${coluna}" = $2::uuid`, fica.id, sai.id);
                    }
                    await tx.deviceDetail.delete({ where: { id: sai.id } });
                }
                await tx.deviceDetail.update({
                    where: { id: fica.id },
                    data: {
                        ...(mudaHash ? { fingerprint_hash: novo } : {}),
                        user_agent: ultima.user_agent ?? fica.user_agent,
                        screen_resolution: ultima.screen_resolution ?? fica.screen_resolution,
                    },
                });
            });
        }

        return {
            linhas_antes: linhas.length, linhas_depois: linhas.length - unificadas,
            unificadas, recalculadas, aplicado: opts.aplicar,
        };
    }
}
