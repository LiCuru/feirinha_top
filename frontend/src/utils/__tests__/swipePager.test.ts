import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import {
    instalarSwipePager,
    registrarPager,
    anunciarMudanca,
    posicaoDoRisco,
    __resetSwipePagerParaTestes,
    type PagerDef,
} from '../swipePager'

// Eventos de toque "à mão": o happy-dom não constrói TouchEvent com touches,
// então um Event comum ganha as listas como propriedades. O motor só lê
// touches/changedTouches[0].clientX/Y, target, cancelable, timeStamp.
function toque(tipo: string, x: number, y: number, _alvo: Element, t: number, cancelable = true): Event {
    const e = new Event(tipo, { bubbles: true, cancelable })
    const ponto = [{ clientX: x, clientY: y }]
    Object.defineProperty(e, 'touches', { value: tipo === 'touchend' ? [] : ponto })
    Object.defineProperty(e, 'changedTouches', { value: ponto })
    Object.defineProperty(e, 'timeStamp', { value: t })
    return e
}

const LARGURA = 400
let pagina: HTMLElement
let alvo: HTMLElement
let animacoes: Array<{ de: string; ate: string; fim: () => void }>

function pagerDe(lista: string[], atual: { v: string }, base = false): PagerDef & { onChange: ReturnType<typeof vi.fn> } {
    const onChange = vi.fn((next: string) => { atual.v = next })
    return { base, subViews: () => lista, current: () => atual.v, onChange }
}

function gesto(pontos: Array<[number, number, number]>, soltarEm?: [number, number, number]) {
    const [x0, y0, t0] = pontos[0]!
    alvo.dispatchEvent(toque('touchstart', x0, y0, alvo, t0))
    const moves: Event[] = []
    for (const [x, y, t] of pontos.slice(1)) {
        const e = toque('touchmove', x, y, alvo, t)
        alvo.dispatchEvent(e)
        moves.push(e)
    }
    const [xf, yf, tf] = soltarEm ?? pontos[pontos.length - 1]!
    alvo.dispatchEvent(toque('touchend', xf, yf, alvo, tf))
    return moves
}

beforeEach(() => {
    __resetSwipePagerParaTestes()
    document.body.innerHTML = '<div id="pagina"><div id="alvo">conteúdo</div></div>'
    pagina = document.getElementById('pagina')!
    alvo = document.getElementById('alvo')!
    Object.defineProperty(pagina, 'clientWidth', { value: LARGURA, configurable: true })
    // O happy-dom 21 passou a ter `Element.animate`; o padrão destes testes é
    // "sem animação disponível" (troca imediata) — quem quer animação chama
    // comAnimacao().
    ;(pagina as unknown as { animate: unknown }).animate = undefined
    animacoes = []
})
afterEach(() => __resetSwipePagerParaTestes())

/** Dá ao elemento um `animate` falso que termina quando o teste manda. */
function comAnimacao() {
    ;(pagina as unknown as { animate: unknown }).animate = (frames: Array<{ transform: string }>) => {
        const reg = { de: frames[0]!.transform, ate: frames[1]!.transform, fim: () => {} }
        const anim = { onfinish: null as null | (() => void), oncancel: null as null | (() => void) }
        reg.fim = () => anim.onfinish?.()
        animacoes.push(reg)
        return anim
    }
}
async function terminarAnimacoes(): Promise<void> {
    // Cada fase pode agendar a seguinte depois de nextTick + rAF.
    for (let i = 0; i < 6; i++) {
        while (animacoes.length) animacoes.shift()!.fim()
        await nextTick()
        await new Promise((r) => setTimeout(r, 0))
    }
}

describe('swipePager — sem animação (testes, reduced-motion): troca imediata', () => {
    it('um peteleco sem touchmove de 50px troca no pager da tela, não no de base', () => {
        instalarSwipePager(pagina)
        const base = pagerDe(['perfil', 'plantas', 'mercado'], { v: 'plantas' }, true)
        const tela = pagerDe(['zarc', 'plantas', 'gastos'], { v: 'plantas' })
        registrarPager(base); registrarPager(tela)

        gesto([[200, 100, 0]], [120, 110, 80])
        expect(tela.onChange).toHaveBeenCalledWith('gastos', 1)
        expect(base.onChange).not.toHaveBeenCalled()
    })

    it('na ponta da faixa o passo sobe para o pager de base, com a direção', () => {
        instalarSwipePager(pagina)
        const base = pagerDe(['perfil', 'plantas', 'mercado'], { v: 'plantas' }, true)
        const tela = pagerDe(['zarc', 'plantas', 'gastos'], { v: 'gastos' })
        registrarPager(base); registrarPager(tela)

        gesto([[200, 100, 0]], [120, 100, 80])
        expect(tela.onChange).not.toHaveBeenCalled()
        expect(base.onChange).toHaveBeenCalledWith('mercado', 1)

        // De volta para a esquerda: a faixa da tela ainda tem para onde ir,
        // então é ela que anda (e o TopMenu fica quieto).
        gesto([[100, 100, 200]], [300, 100, 280])
        expect(tela.onChange).toHaveBeenCalledWith('plantas', -1)
        expect(base.onChange).toHaveBeenCalledTimes(1)
    })

    it('ordem de registro não importa: base fica sempre por baixo', () => {
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b'], { v: 'a' })
        const base = pagerDe(['perfil', 'plantas'], { v: 'perfil' }, true)
        registrarPager(tela); registrarPager(base)
        gesto([[200, 100, 0]], [100, 100, 50])
        expect(tela.onChange).toHaveBeenCalledWith('b', 1)
        expect(base.onChange).not.toHaveBeenCalled()
    })

    it('gesto vertical, curto ou com modal aberto não troca nada', () => {
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b'], { v: 'a' })
        registrarPager(tela)

        gesto([[200, 100, 0]], [140, 300, 80])          // vertical domina
        gesto([[200, 100, 0]], [170, 100, 80])          // 30px: curto
        document.body.insertAdjacentHTML('beforeend', '<div class="n-modal-mask"></div>')
        gesto([[200, 100, 0]], [100, 100, 80])          // modal
        expect(tela.onChange).not.toHaveBeenCalled()
    })

    it('arrasto com touchmove: um quarto da largura encaixa; menos que isso volta', () => {
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b', 'c'], { v: 'b' })
        registrarPager(tela)

        // Lento e curto (60px = 15%): volta ao lugar.
        gesto([[200, 100, 0], [190, 100, 100], [170, 100, 300], [140, 100, 600]])
        expect(tela.onChange).not.toHaveBeenCalled()
        expect(pagina.style.transform).toBe('')

        // Lento e longo (120px = 30%): encaixa no próximo.
        gesto([[200, 100, 1000], [190, 100, 1100], [140, 100, 1400], [80, 100, 1800]])
        expect(tela.onChange).toHaveBeenCalledWith('c', 1)
    })

    it('peteleco rápido e curto encaixa pela velocidade', () => {
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b', 'c'], { v: 'b' })
        registrarPager(tela)
        // 40px em 60ms ≈ 0,67 px/ms, para a esquerda do dedo → volta para 'a'.
        gesto([[100, 100, 0], [110, 100, 20], [140, 100, 60]])
        expect(tela.onChange).toHaveBeenCalledWith('a', -1)
    })

    it('enquanto arrasta, o conteúdo segue o dedo e o touchmove é cancelado', () => {
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b', 'c'], { v: 'b' })
        registrarPager(tela)
        alvo.dispatchEvent(toque('touchstart', 200, 100, alvo, 0))
        const m1 = toque('touchmove', 195, 102, alvo, 20)   // antes da trava: nada
        alvo.dispatchEvent(m1)
        expect(m1.defaultPrevented).toBe(false)
        expect(pagina.style.transform).toBe('')
        const m2 = toque('touchmove', 150, 104, alvo, 60)   // travou na horizontal
        alvo.dispatchEvent(m2)
        expect(m2.defaultPrevented).toBe(true)
        expect(pagina.style.transform).toBe('translate3d(-50px, 0, 0)')
        alvo.dispatchEvent(toque('touchend', 150, 104, alvo, 80))
    })

    it('na ponta de tudo o conteúdo faz elástico (anda menos que o dedo) e volta', () => {
        instalarSwipePager(pagina)
        const base = pagerDe(['perfil', 'plantas'], { v: 'perfil' }, true)
        const tela = pagerDe(['a', 'b'], { v: 'a' })
        registrarPager(base); registrarPager(tela)
        alvo.dispatchEvent(toque('touchstart', 100, 100, alvo, 0))
        alvo.dispatchEvent(toque('touchmove', 200, 100, alvo, 100))   // +100px para a direita: ninguém anda
        const m = /translate3d\((-?[\d.]+)px/.exec(pagina.style.transform)
        expect(m).not.toBeNull()
        const px = Number(m![1])
        expect(px).toBeGreaterThan(0)
        expect(px).toBeLessThan(100 * 0.75)
        expect(px).toBeLessThanOrEqual(LARGURA * 0.18)
        alvo.dispatchEvent(toque('touchend', 200, 100, alvo, 150))
        expect(base.onChange).not.toHaveBeenCalled()
        expect(tela.onChange).not.toHaveBeenCalled()
        expect(pagina.style.transform).toBe('')
    })

    it('começar em carrossel, slider, data-no-swipe ou scroll horizontal deixa o gesto com eles', () => {
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b'], { v: 'a' })
        registrarPager(tela)
        for (const html of [
            '<div class="n-carousel"><span id="x">f</span></div>',
            '<div class="n-slider"><span id="x">f</span></div>',
            '<div data-no-swipe><span id="x">f</span></div>',
        ]) {
            pagina.innerHTML = html
            const x = document.getElementById('x')!
            x.dispatchEvent(toque('touchstart', 200, 100, x, 0))
            x.dispatchEvent(toque('touchend', 60, 100, x, 80))
        }
        expect(tela.onChange).not.toHaveBeenCalled()
    })

    it('gesto que começa na borda (voltar do sistema) é ignorado', () => {
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b'], { v: 'b' })
        registrarPager(tela)
        gesto([[5, 100, 0]], [200, 100, 80])
        expect(tela.onChange).not.toHaveBeenCalled()
    })
})

describe('swipePager — com animação', () => {
    it('a troca por gesto sai para um lado, chama onChange e entra pelo outro', async () => {
        comAnimacao()
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b', 'c'], { v: 'b' })
        registrarPager(tela)

        gesto([[200, 100, 0], [190, 100, 50], [60, 100, 300]])
        // Saída em andamento: ainda não trocou.
        expect(animacoes).toHaveLength(1)
        expect(animacoes[0]!.de).toBe('translate3d(-140px, 0, 0)')
        expect(animacoes[0]!.ate).toBe(`translate3d(-${LARGURA}px, 0, 0)`)
        expect(tela.onChange).not.toHaveBeenCalled()

        animacoes.shift()!.fim()
        await nextTick()
        expect(tela.onChange).toHaveBeenCalledWith('c', 1)
        // Conteúdo novo escondido à direita até a entrada começar.
        expect(pagina.style.transform).toBe(`translate3d(${LARGURA}px, 0, 0)`)

        await terminarAnimacoes()
        expect(animacoes).toHaveLength(0)
        expect(pagina.style.transform).toBe('')
    })

    it('anunciarMudanca (toque na faixa) só faz a entrada, vinda do lado certo', async () => {
        comAnimacao()
        instalarSwipePager(pagina)
        anunciarMudanca(-1)
        await nextTick()
        await new Promise((r) => setTimeout(r, 0))
        expect(animacoes).toHaveLength(1)
        expect(animacoes[0]!.de).toBe(`translate3d(-${LARGURA}px, 0, 0)`)
        expect(animacoes[0]!.ate).toBe('translate3d(0px, 0, 0)')
        // Uma segunda chamada no mesmo tick é ignorada (TopMenu + tela veem a mesma troca).
        anunciarMudanca(1)
        await nextTick()
        await new Promise((r) => setTimeout(r, 0))
        expect(animacoes).toHaveLength(1)
        await terminarAnimacoes()
    })

    it('gesto durante uma animação é ignorado', async () => {
        comAnimacao()
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b', 'c'], { v: 'b' })
        registrarPager(tela)
        gesto([[200, 100, 0], [190, 100, 50], [60, 100, 300]])
        expect(animacoes).toHaveLength(1)
        gesto([[200, 100, 400], [190, 100, 450], [60, 100, 700]])
        await terminarAnimacoes()
        expect(tela.onChange).toHaveBeenCalledTimes(1)
    })
})

describe('swipePager — o risco da faixa acompanha o dedo', () => {
    function faixaFalsa(nomes: string[], largAba = 100): HTMLElement {
        const faixa = document.createElement('div')
        faixa.className = 'n-tabs'
        const bar = document.createElement('div')
        bar.className = 'n-tabs-bar'
        faixa.appendChild(bar)
        nomes.forEach((n, i) => {
            const aba = document.createElement('div')
            aba.className = 'n-tabs-tab'
            aba.setAttribute('data-name', n)
            Object.defineProperty(aba, 'offsetLeft', { value: i * largAba })
            Object.defineProperty(aba, 'offsetWidth', { value: largAba })
            faixa.appendChild(aba)
        })
        document.body.appendChild(faixa)
        return faixa
    }

    it('posicaoDoRisco interpola e prende a fração em [0, 1]', () => {
        const de = { left: 0, width: 100 }, para = { left: 200, width: 60 }
        expect(posicaoDoRisco(de, para, 0)).toEqual(de)
        expect(posicaoDoRisco(de, para, 0.5)).toEqual({ left: 100, width: 80 })
        expect(posicaoDoRisco(de, para, 1)).toEqual(para)
        expect(posicaoDoRisco(de, para, 1.7)).toEqual(para)
        expect(posicaoDoRisco(de, para, -1)).toEqual(de)
    })

    it('durante o arrasto o risco anda proporcional ao dedo, sem transição; ao encaixar vai para a vizinha', () => {
        instalarSwipePager(pagina)
        const faixa = faixaFalsa(['a', 'b', 'c'])
        const bar = faixa.querySelector<HTMLElement>('.n-tabs-bar')!
        const tela = { ...pagerDe(['a', 'b', 'c'], { v: 'b' }), faixa: () => faixa }
        registrarPager(tela)

        alvo.dispatchEvent(toque('touchstart', 300, 100, alvo, 0))
        alvo.dispatchEvent(toque('touchmove', 200, 100, alvo, 100))   // -100px = 25% → 'c'
        expect(bar.style.transition).toBe('none')
        expect(bar.style.left).toBe('125px')                            // de 100 para 200, um quarto
        expect(bar.style.maxWidth).toBe('100px')
        alvo.dispatchEvent(toque('touchend', 200, 100, alvo, 150))
        expect(bar.style.transition).toBe('')
        expect(bar.style.left).toBe('200px')
        expect(tela.onChange).toHaveBeenCalledWith('c', 1)
    })

    it('se o gesto desiste, o risco volta para a aba de origem', () => {
        instalarSwipePager(pagina)
        const faixa = faixaFalsa(['a', 'b', 'c'])
        const bar = faixa.querySelector<HTMLElement>('.n-tabs-bar')!
        const tela = { ...pagerDe(['a', 'b', 'c'], { v: 'b' }), faixa: () => faixa }
        registrarPager(tela)

        alvo.dispatchEvent(toque('touchstart', 300, 100, alvo, 0))
        alvo.dispatchEvent(toque('touchmove', 280, 100, alvo, 200))
        alvo.dispatchEvent(toque('touchmove', 260, 100, alvo, 600))   // 40px lento = 10%
        expect(bar.style.left).toBe('110px')
        alvo.dispatchEvent(toque('touchend', 260, 100, alvo, 900))
        expect(bar.style.left).toBe('100px')
        expect(bar.style.transition).toBe('')
        expect(tela.onChange).not.toHaveBeenCalled()
    })

    it('na ponta da faixa é o risco das abas principais que anda', () => {
        instalarSwipePager(pagina)
        const faixaBase = faixaFalsa(['perfil', 'plantas', 'mercado'])
        const faixaTela = faixaFalsa(['zarc', 'plantas', 'gastos'])
        const base = { ...pagerDe(['perfil', 'plantas', 'mercado'], { v: 'plantas' }, true), faixa: () => faixaBase }
        const tela = { ...pagerDe(['zarc', 'plantas', 'gastos'], { v: 'zarc' }), faixa: () => faixaTela }
        registrarPager(base); registrarPager(tela)

        alvo.dispatchEvent(toque('touchstart', 100, 100, alvo, 0))
        alvo.dispatchEvent(toque('touchmove', 200, 100, alvo, 100))   // para a direita: ZARC é a ponta
        expect(faixaTela.querySelector<HTMLElement>('.n-tabs-bar')!.style.left).toBe('')
        expect(faixaBase.querySelector<HTMLElement>('.n-tabs-bar')!.style.left).toBe('75px') // de 100 para 0, um quarto
        alvo.dispatchEvent(toque('touchend', 200, 100, alvo, 150))
        expect(base.onChange).toHaveBeenCalledWith('perfil', -1)
    })

    it('sem faixa registrada nada quebra', () => {
        instalarSwipePager(pagina)
        const tela = pagerDe(['a', 'b'], { v: 'a' })
        registrarPager(tela)
        gesto([[300, 100, 0], [250, 100, 50], [150, 100, 200]])
        expect(tela.onChange).toHaveBeenCalledWith('b', 1)
    })
})
