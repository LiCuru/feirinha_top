import { nextTick } from 'vue'

/**
 * Motor único do "arrastar para o lado" (2026-10-22).
 *
 * Antes havia três cópias do mesmo gesto (TopMenu, useSubTabSwipe, Mercado),
 * todas no mesmo molde: olhar onde o dedo começou e onde soltou e, se andou
 * 50px na horizontal, trocar a rota — seco, sem nada acompanhar o dedo. Este
 * módulo é um motor só, com três camadas de fluidez por cima do mesmo
 * contrato:
 *
 *  1. **A troca desliza.** Ao trocar de sub-aba (por gesto OU por toque na
 *     faixa), o conteúdo sai para um lado e o novo entra pelo outro.
 *  2. **A tela segue o dedo.** Durante o arrasto o conteúdo acompanha o
 *     movimento em tempo real; na ponta da lista há resistência (elástico).
 *  3. **Encaixe ao soltar.** Soltar decide por distância (um quarto da
 *     largura) ou por velocidade (peteleco curto e rápido); senão a tela
 *     volta ao lugar com mola.
 *
 * Quem decide "para onde" continua sendo cada tela, pelo mesmo contrato de
 * antes (`subViews` / `current` / `onChange`), agora registrado como um
 * *pager*. Os pagers formam uma pilha: a tela registra o seu (a faixa de
 * sub-abas) por cima do do TopMenu (as abas principais, `base: true`). Um
 * gesto anda no pager mais interno que ainda pode andar naquela direção; na
 * ponta da faixa o passo sobe para o TopMenu, que cruza para a aba vizinha.
 *
 * Testes e `prefers-reduced-motion`: sem animação disponível a troca é
 * imediata e síncrona — o mesmo resultado de antes, só sem o deslize.
 */

export interface PagerDef {
    /** Lista ordenada (esquerda → direita) dos ids das sub-vistas. */
    subViews: () => readonly string[]
    /** Id da sub-vista atual; lido a cada gesto (segue a rota/estado reativo). */
    current: () => string
    /** Chamado com a próxima sub-vista e a direção (1 = foi para a direita da lista). */
    onChange: (next: string, dir: 1 | -1) => void
    /** O pager das abas principais (TopMenu): fica sempre por baixo dos das telas. */
    base?: boolean
    /**
     * A faixa de abas (raiz do `<n-tabs>`) deste pager, para o risco azul
     * acompanhar o dedo. Opcional: sem ela o risco só anda no fim, como o
     * Naive UI faz sozinho.
     */
    faixa?: () => HTMLElement | null
    /**
     * Pré-carregar a vizinha (2026-10-23): chamado uma vez por gesto e por
     * sentido, assim que o arrasto trava na horizontal — antes de soltar. O
     * TopMenu usa para puxar o módulo da tela vizinha enquanto o dedo ainda
     * anda, e a troca não espera o download no meio do deslize.
     */
    prefetch?: (next: string, dir: 1 | -1) => void
}

type Dir = 1 | -1

// ── Estado do módulo ────────────────────────────────────────────────────────
const pagers: PagerDef[] = []
let pageEl: HTMLElement | null = null
let instalado = false

// Gesto em curso
let startX = 0
let startY = 0
let startT = 0
let lastX = 0
let lastT = 0
let velocidade = 0           // px/ms, sinal = sentido do dedo
let blocked = false
let trava: 'nenhuma' | 'h' | 'v' = 'nenhuma'
let largura = 0
let deslocamento = 0         // translateX aplicado agora (px)
let animando = false
// Enquanto o motor dispara `onChange`, as telas não devem animar de novo ao
// ver o estado mudar (ver `anunciarMudanca`).
let trocaDoMotor = false
let deslizeAgendado = false
// Sentidos já pré-carregados neste gesto (ver PagerDef.prefetch).
const prefetchFeito = new Set<Dir>()

// Limiares
const INICIO_TRAVA_PX = 8        // até aqui ainda não se sabe se é vertical ou horizontal
const FLICK_MIN_PX = 20
const FLICK_VELOCIDADE = 0.3     // px/ms
const FRACAO_COMMIT = 0.25       // um quarto da largura
const LEGADO_MIN_PX = 50         // sem touchmove (testes, navegadores estranhos): regra antiga
const BORDA_SISTEMA_PX = 12      // gesto de "voltar" do sistema começa na borda
const ELASTICO_MAX = 0.18        // fração da largura que o elástico alcança
const DUR_SAIDA_MS = 160
const DUR_ENTRADA_MS = 240
const DUR_MOLA_MS = 180
const EASE_SAIDA = 'cubic-bezier(.4,0,.6,1)'
const EASE_ENTRADA = 'cubic-bezier(.2,.8,.2,1)'

// ── Pilha de pagers ─────────────────────────────────────────────────────────
export function registrarPager(p: PagerDef): () => void {
    if (p.base) pagers.unshift(p)
    else pagers.push(p)
    return () => {
        const i = pagers.indexOf(p)
        if (i !== -1) pagers.splice(i, 1)
    }
}

function proximoDe(p: PagerDef, dir: Dir): string | null {
    const lista = p.subViews()
    const idx = lista.indexOf(p.current())
    if (idx === -1) return null
    return lista[idx + dir] ?? null
}

/** O pager mais interno que ainda pode andar na direção `dir`, e para onde. */
function quemAnda(dir: Dir): { pager: PagerDef; next: string } | null {
    for (let i = pagers.length - 1; i >= 0; i--) {
        const pager = pagers[i]!
        const next = proximoDe(pager, dir)
        if (next) return { pager, next }
    }
    return null
}

// ── Bloqueios (o mesmo contrato das três cópias antigas, mais alguns) ───────
function temScrollHorizontal(el: Element | null): boolean {
    while (el && el !== document.body) {
        const { overflowX } = getComputedStyle(el)
        if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true
        el = el.parentElement
    }
    return false
}

// n-carousel arrasta por transform, não por scroll — o teste acima não o vê.
// Sliders e qualquer coisa marcada com data-no-swipe também ficam com o dedo.
const SELETOR_DONO_DO_GESTO = '.n-carousel, .n-slider, input[type="range"], [data-no-swipe]'
function comecouEmDonoDoGesto(el: Element | null): boolean {
    return !!(el && typeof el.closest === 'function' && el.closest(SELETOR_DONO_DO_GESTO))
}

// Modal, gaveta, lightbox: a tela de trás não deve andar por baixo.
const SELETOR_SOBREPOSICAO = '.n-modal-mask, .n-drawer-mask, .lightbox'
function haSobreposicao(): boolean {
    return !!document.querySelector(SELETOR_SOBREPOSICAO)
}

// ── Animação ────────────────────────────────────────────────────────────────
function movimentoReduzido(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function podeAnimar(): boolean {
    return !!pageEl && typeof pageEl.animate === 'function' && !movimentoReduzido()
}

function aplicarDeslocamento(px: number): void {
    deslocamento = px
    if (!pageEl) return
    // Só o transform. O `will-change` é permanente (App.vue, `.swipe-page`):
    // ligá-lo aqui, junto com o primeiro movimento, obrigava o navegador a
    // criar a camada e pintar a página inteira no meio do gesto — a travadinha.
    const alvo = px === 0 ? '' : `translate3d(${px}px, 0, 0)`
    if (pageEl.style.transform !== alvo) pageEl.style.transform = alvo
}

function animar(de: number, ate: number, duracao: number, easing: string): Promise<void> {
    const el = pageEl
    if (!el || !podeAnimar()) { aplicarDeslocamento(ate); return Promise.resolve() }
    return new Promise((resolve) => {
        const anim = el.animate(
            [{ transform: `translate3d(${de}px, 0, 0)` }, { transform: `translate3d(${ate}px, 0, 0)` }],
            { duration: duracao, easing, fill: 'none' },
        )
        const fim = () => { aplicarDeslocamento(ate); resolve() }
        anim.onfinish = fim
        anim.oncancel = fim
    })
}

function larguraAtual(): number {
    return pageEl?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 0) || 1
}

/** A entrada do conteúdo novo, vindo do lado oposto ao sentido do passo. */
async function deslizarEntrada(dir: Dir): Promise<void> {
    const w = larguraAtual()
    await nextTick()
    await new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : r()))
    await animar(dir * w, 0, DUR_ENTRADA_MS, EASE_ENTRADA)
}

/**
 * Troca efetiva: sai, chama `onChange`, entra. `deOffset` é onde o dedo
 * deixou o conteúdo (0 quando a troca veio sem arrasto).
 */
async function trocar(pager: PagerDef, next: string, dir: Dir, deOffset: number): Promise<void> {
    if (!podeAnimar()) {
        aplicarDeslocamento(0)
        chamarOnChange(pager, next, dir)
        return
    }
    animando = true
    try {
        const w = larguraAtual()
        const alvo = -dir * w
        const restante = Math.abs(alvo - deOffset) / w
        await animar(deOffset, alvo, Math.max(80, DUR_SAIDA_MS * restante), EASE_SAIDA)
        // Conteúdo novo nasce escondido do outro lado, depois entra — mas só
        // depois que a tela de fato trocou (router.push é assíncrono).
        aplicarDeslocamento(dir * w)
        trocaDoMotor = true
        pager.onChange(next, dir)
        await esperarTroca(pager, next)
        await deslizarEntrada(dir)
    } finally {
        animando = false
        aplicarDeslocamento(0)
        // Solta depois que os watchers das telas rodarem, para não animarem
        // por cima da troca que o motor acabou de fazer.
        void nextTick().then(() => { trocaDoMotor = false })
    }
}

function chamarOnChange(pager: PagerDef, next: string, dir: Dir): void {
    trocaDoMotor = true
    try { pager.onChange(next, dir) } finally {
        void nextTick().then(() => { trocaDoMotor = false })
    }
}

const ESPERA_TROCA_MAX_MS = 400
/** Espera `current()` virar `next` (rota confirmada), com teto de tempo. */
async function esperarTroca(pager: PagerDef, next: string): Promise<void> {
    const inicio = performance.now()
    while (pager.current() !== next && performance.now() - inicio < ESPERA_TROCA_MAX_MS) {
        await new Promise<void>((r) => setTimeout(r, 16))
    }
}

/**
 * Chamado pelas telas quando a sub-vista atual mudou por fora do gesto
 * (toque na faixa, deep-link, botão). Desliza a entrada na direção certa.
 * Ignorado durante uma troca do próprio motor e deduplicado por tick (o
 * TopMenu e a tela podem ver a mesma troca).
 */
export function anunciarMudanca(dir: Dir): void {
    if (trocaDoMotor || animando || deslizeAgendado) return
    if (!podeAnimar()) return
    deslizeAgendado = true
    animando = true
    void deslizarEntrada(dir).finally(() => {
        animando = false
        deslizeAgendado = false
        aplicarDeslocamento(0)
    })
}

// ── O risco da faixa acompanha o dedo ──────────────────────────────────────
// O Naive UI posiciona o risco (`.n-tabs-bar`) com `left` e `max-width`
// iguais a `offsetLeft`/`offsetWidth` da aba ativa (`[data-name]`), com uma
// transição CSS. Durante o arrasto a transição é desligada e os dois valores
// são interpolados entre a aba atual e a vizinha; ao soltar a transição volta
// e o risco termina o percurso (ou volta) junto com a tela. Depois da troca
// o próprio Naive escreve os mesmos valores finais — nada a desfazer.
// Conferido contra naive-ui 2.44.1 (tabs/src/Tabs.mjs, updateBarStyle).
export interface PosicaoRisco { left: number; width: number }
interface RiscoEmCurso { pager: PagerDef; next: string; bar: HTMLElement; de: PosicaoRisco; para: PosicaoRisco }
let risco: RiscoEmCurso | null = null

/** Interpolação linear entre duas posições do risco; `f` em [0, 1]. */
export function posicaoDoRisco(de: PosicaoRisco, para: PosicaoRisco, f: number): PosicaoRisco {
    const t = Math.min(1, Math.max(0, f))
    return { left: de.left + (para.left - de.left) * t, width: de.width + (para.width - de.width) * t }
}

function abaDe(faixa: HTMLElement, nome: string): HTMLElement | null {
    return faixa.querySelector<HTMLElement>(`[data-name="${nome}"]`)
}

function prepararRisco(pager: PagerDef, next: string): RiscoEmCurso | null {
    const faixa = pager.faixa?.()
    if (!faixa) return null
    const bar = faixa.querySelector<HTMLElement>('.n-tabs-bar')
    const atual = abaDe(faixa, pager.current())
    const proxima = abaDe(faixa, next)
    if (!bar || !atual || !proxima) return null
    return {
        pager, next, bar,
        de: { left: atual.offsetLeft, width: atual.offsetWidth },
        para: { left: proxima.offsetLeft, width: proxima.offsetWidth },
    }
}

function pintarRisco(r: RiscoEmCurso, pos: PosicaoRisco): void {
    r.bar.style.left = `${pos.left}px`
    r.bar.style.maxWidth = `${pos.width}px`
}

function arrastarRisco(alvo: { pager: PagerDef; next: string } | null, fracao: number): void {
    if (!alvo) return
    if (!risco || risco.pager !== alvo.pager || risco.next !== alvo.next) {
        if (risco) pintarRisco(risco, risco.de)
        risco = prepararRisco(alvo.pager, alvo.next)
        if (!risco) return
        risco.bar.style.transition = 'none'
    }
    pintarRisco(risco, posicaoDoRisco(risco.de, risco.para, fracao))
}

/** Solta o risco: transição de volta e destino final (a vizinha ou a de origem). */
function soltarRisco(trocou: boolean): void {
    if (!risco) return
    const r = risco
    risco = null
    r.bar.style.transition = ''
    pintarRisco(r, trocou ? r.para : r.de)
}

// ── Toque ───────────────────────────────────────────────────────────────────
function pontoDe(e: TouchEvent, lista: 'touches' | 'changedTouches'): { x: number; y: number } | null {
    const t = e[lista]?.[0]
    return t ? { x: t.clientX, y: t.clientY } : null
}

function agora(e: Event): number {
    return typeof e.timeStamp === 'number' && e.timeStamp > 0 ? e.timeStamp : performance.now()
}

function onStart(e: TouchEvent): void {
    const p = pontoDe(e, 'touches')
    if (!p) return
    if ((e.touches?.length ?? 1) > 1) { blocked = true; return }
    startX = lastX = p.x
    startY = p.y
    startT = lastT = agora(e)
    velocidade = 0
    trava = 'nenhuma'
    prefetchFeito.clear()
    largura = larguraAtual()
    const target = e.target as Element | null
    blocked =
        animando ||
        pagers.length === 0 ||
        p.x < BORDA_SISTEMA_PX ||
        p.x > largura - BORDA_SISTEMA_PX ||
        temScrollHorizontal(target) ||
        comecouEmDonoDoGesto(target) ||
        haSobreposicao()
}

function elastico(dx: number): number {
    // Resistência crescente: nunca passa de ELASTICO_MAX da largura.
    const max = largura * ELASTICO_MAX
    const s = Math.sign(dx)
    const a = Math.abs(dx)
    return s * max * (1 - Math.exp(-a / max))
}

function onMove(e: TouchEvent): void {
    if (blocked || trava === 'v') return
    const p = pontoDe(e, 'touches')
    if (!p) return
    const dx = p.x - startX
    const dy = p.y - startY
    if (trava === 'nenhuma') {
        if (Math.abs(dx) < INICIO_TRAVA_PX && Math.abs(dy) < INICIO_TRAVA_PX) return
        if (Math.abs(dy) > Math.abs(dx)) { trava = 'v'; return }
        trava = 'h'
    }
    // Horizontal travado: o scroll vertical não entra mais neste gesto.
    if (e.cancelable) e.preventDefault()
    const t = agora(e)
    if (t > lastT) velocidade = (p.x - lastX) / (t - lastT)
    lastX = p.x
    lastT = t
    const dir: Dir = dx < 0 ? 1 : -1
    const alvo = quemAnda(dir)
    if (alvo && !prefetchFeito.has(dir)) {
        prefetchFeito.add(dir)
        try { alvo.pager.prefetch?.(alvo.next, dir) } catch { /* pré-carga é só otimização */ }
    }
    arrastarRisco(alvo, Math.abs(dx) / largura)
    if (!pageEl) return
    aplicarDeslocamento(alvo ? dx : elastico(dx))
}

function onEnd(e: TouchEvent): void {
    if (blocked) return
    const p = pontoDe(e, 'changedTouches')
    if (!p) return
    const dx = p.x - startX
    const dy = p.y - startY

    // Sem touchmove nenhum (testes; navegadores que não entregam o move):
    // a regra antiga de 50px na horizontal, troca imediata.
    if (trava === 'nenhuma') {
        if (Math.abs(dx) < LEGADO_MIN_PX || Math.abs(dx) < Math.abs(dy)) return
        const dir: Dir = dx < 0 ? 1 : -1
        const alvo = quemAnda(dir)
        if (!alvo) return
        e.stopPropagation()
        void trocar(alvo.pager, alvo.next, dir, 0)
        return
    }
    if (trava === 'v') return

    const dir: Dir = dx < 0 ? 1 : -1
    const duracaoTotal = agora(e) - startT
    const vel = duracaoTotal > 0 && velocidade === 0 ? dx / duracaoTotal : velocidade
    const peteleco = Math.abs(dx) >= FLICK_MIN_PX && Math.abs(vel) >= FLICK_VELOCIDADE && Math.sign(vel) === Math.sign(dx)
    const longe = Math.abs(dx) >= largura * FRACAO_COMMIT
    const alvo = (peteleco || longe) ? quemAnda(dir) : null

    e.stopPropagation()
    soltarRisco(!!alvo)
    if (alvo) void trocar(alvo.pager, alvo.next, dir, deslocamento)
    else mola()
}

/** Volta ao lugar sem trocar. */
function mola(): void {
    if (deslocamento === 0) return
    if (!podeAnimar()) { aplicarDeslocamento(0); return }
    animando = true
    void animar(deslocamento, 0, DUR_MOLA_MS, EASE_ENTRADA).finally(() => { animando = false; aplicarDeslocamento(0) })
}

function onCancel(): void {
    if (blocked) return
    soltarRisco(false)
    mola()
    trava = 'v'
}

// ── Instalação (App.vue) ────────────────────────────────────────────────────
/**
 * Liga o motor ao documento e diz qual elemento desliza (o invólucro do
 * RouterView dentro de #app-scroll). Chamar uma vez; devolve o desligamento.
 */
export function instalarSwipePager(el: HTMLElement | null): () => void {
    pageEl = el
    if (instalado) return desinstalar
    instalado = true
    document.addEventListener('touchstart', onStart, { passive: true, capture: true })
    document.addEventListener('touchmove', onMove, { passive: false, capture: true })
    document.addEventListener('touchend', onEnd, { passive: true, capture: true })
    document.addEventListener('touchcancel', onCancel, { passive: true, capture: true })
    return desinstalar
}

function desinstalar(): void {
    if (!instalado) return
    instalado = false
    document.removeEventListener('touchstart', onStart, { capture: true })
    document.removeEventListener('touchmove', onMove, { capture: true })
    document.removeEventListener('touchend', onEnd, { capture: true })
    document.removeEventListener('touchcancel', onCancel, { capture: true })
    aplicarDeslocamento(0)
    pageEl = null
}

/** Só para testes: zera a pilha e o estado do gesto. */
export function __resetSwipePagerParaTestes(): void {
    desinstalar()
    pagers.splice(0, pagers.length)
    animando = false
    trocaDoMotor = false
    deslizeAgendado = false
    blocked = false
    trava = 'nenhuma'
    deslocamento = 0
    risco = null
}
