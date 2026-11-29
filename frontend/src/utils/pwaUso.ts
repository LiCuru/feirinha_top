/**
 * Avisa a API que o app instalado (PWA) está em uso, para a operadora saber
 * quantas pessoas instalaram. A API não guarda nada além do registro normal
 * de requisição (user_activity_log) — ver API/src/services/security/pwaUsoService.ts.
 *
 * Dois avisos, os dois só com a pessoa logada:
 *   - "aberto": o app foi aberto pelo ícone (modo standalone). No máximo uma
 *     vez por dia por conta neste aparelho, para não encher o log.
 *   - "instalado": o navegador avisou que a instalação terminou.
 *
 * Nada aqui pode atrapalhar a tela: qualquer falha é engolida em silêncio.
 */
import { api } from './api'

const CHAVE_DIA = 'pwaAbertoDia'

/** Já roda como app instalado (Android/desktop ou iOS standalone). */
export function emStandalone(): boolean {
    return (
        window.matchMedia?.('(display-mode: standalone)').matches === true ||
        (navigator as { standalone?: boolean }).standalone === true
    )
}

function hoje(): string {
    return new Date().toISOString().slice(0, 10)
}

/** Chamar quando há sessão. Sem efeito fora do app instalado. */
export async function registrarAppAberto(usuarioId: string): Promise<void> {
    try {
        if (!usuarioId || !emStandalone()) return
        const marca = `${usuarioId}:${hoje()}`
        try { if (localStorage.getItem(CHAVE_DIA) === marca) return } catch { /* sem storage: avisa mesmo assim */ }
        const res = await api.post('/auth/pwa/aberto')
        if (!res.ok) return
        try { localStorage.setItem(CHAVE_DIA, marca) } catch { /* idem */ }
    } catch { /* silêncio */ }
}

/** Chamar no `appinstalled`, só se houver sessão. */
export async function registrarAppInstalado(): Promise<void> {
    try { await api.post('/auth/pwa/instalado') } catch { /* silêncio */ }
}
