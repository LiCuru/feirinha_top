import { describe, it, expect, afterEach, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useBackButtonClose } from '../backButtonClose'

// 2026-12-13: sair da tela com uma gaveta/janela ABERTA.
// O helper empurra uma entrada no histórico quando algo abre, para o Voltar do
// celular fechar aquilo. Ao desmontar com a coisa ainda aberta ele tira a
// própria entrada (history.back()). Mas se a tela está saindo porque a pessoa
// tocou num link de dentro da gaveta, a rota nova já está por cima: voltar ali
// desfazia a navegação (o título do item, no card de entregas pendentes,
// devolvia a pessoa ao Mercado).

function montarAberto() {
    const aberto = ref(false)
    const Comp = defineComponent({ setup() { useBackButtonClose(aberto); return () => h('div') } })
    const wrapper = mount(Comp)
    return { aberto, wrapper }
}

describe('useBackButtonClose — desmontar com a gaveta aberta', () => {
    afterEach(() => { vi.restoreAllMocks(); history.replaceState(null, '') })

    it('sem navegação por cima (ex.: logout): tira a própria entrada do histórico', async () => {
        const back = vi.spyOn(history, 'back').mockImplementation(() => undefined)
        const { aberto, wrapper } = montarAberto()
        aberto.value = true
        await nextTick()
        expect(history.state?.popoverOpen).toBe(true)
        wrapper.unmount()
        expect(back).toHaveBeenCalledTimes(1)
    })

    it('a pessoa tocou num link de dentro da gaveta (rota nova já empilhada): NÃO volta, a navegação fica', async () => {
        const back = vi.spyOn(history, 'back').mockImplementation(() => undefined)
        const { aberto, wrapper } = montarAberto()
        aberto.value = true
        await nextTick()
        // O que o vue-router faz num push: entrada nova, com o estado dele.
        history.pushState({ back: '/mercado', current: '/produto/p1', position: 3 }, '', '/produto/p1')
        wrapper.unmount()
        expect(back).not.toHaveBeenCalled()
        expect(location.pathname).toBe('/produto/p1')
    })

    it('gaveta já fechada ao desmontar: não mexe no histórico (como antes)', async () => {
        const back = vi.spyOn(history, 'back').mockImplementation(() => undefined)
        const { aberto, wrapper } = montarAberto()
        aberto.value = true
        await nextTick()
        aberto.value = false
        await nextTick()
        wrapper.unmount()
        expect(back).not.toHaveBeenCalled()
    })
})
