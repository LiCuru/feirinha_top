import { onMounted, onBeforeUnmount, watch } from 'vue'
import { registrarPager, anunciarMudanca, type PagerDef } from './swipePager'

/**
 * Arrastar para o lado entre as sub-abas de uma tela (MinhasPlantas,
 * AtualizarPerfil, AtualizarGrupo, Mercado) — e, com `base: true`, entre as
 * abas principais (TopMenu).
 *
 * Desde 2026-10-22 isto é só o registro no motor único (`swipePager.ts`):
 * quem segue o dedo, encaixa ao soltar e desliza a troca é o motor; a tela
 * continua dona de "qual é a lista", "onde estou" e "o que fazer ao trocar".
 * O contrato (`subViews` / `current` / `onChange`) é o mesmo de antes;
 * `onChange` ganhou a direção como segundo argumento.
 *
 * Além do gesto, este composable observa `current()`: quando a sub-aba muda
 * por toque na faixa (ou deep-link), avisa o motor para deslizar a entrada na
 * direção certa — a camada 1 vale para o toque também, não só para o dedo.
 */
export type UseSubTabSwipeOptions = PagerDef

/**
 * A faixa de sub-abas das telas é sempre o `<n-tabs>` teleportado para
 * `#topmenu-actions-slot`. Quando há mais de um lá (o Mercado tem um por
 * modo), vale o que contém a aba atual. O TopMenu passa a sua própria.
 */
function faixaTeleportada(current: () => string): HTMLElement | null {
    const faixas = document.querySelectorAll<HTMLElement>('#topmenu-actions-slot .n-tabs')
    for (const f of faixas) if (f.querySelector(`[data-name="${current()}"]`)) return f
    return faixas[0] ?? null
}

export function useSubTabSwipe(opts: UseSubTabSwipeOptions): void {
    let soltar: (() => void) | null = null
    const pager: PagerDef = opts.faixa || opts.base
        ? opts
        : { ...opts, faixa: () => faixaTeleportada(opts.current) }

    onMounted(() => {
        soltar = registrarPager(pager)
    })

    watch(
        () => opts.current(),
        (novo, antigo) => {
            if (!soltar || novo === antigo) return
            const lista = opts.subViews()
            const de = lista.indexOf(antigo)
            const para = lista.indexOf(novo)
            if (de === -1 || para === -1 || de === para) return
            anunciarMudanca(para > de ? 1 : -1)
        },
    )

    onBeforeUnmount(() => {
        soltar?.()
        soltar = null
    })
}
