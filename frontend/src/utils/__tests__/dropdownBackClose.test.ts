import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { NSelect, NDatePicker, NDropdown } from 'naive-ui'
import { installDropdownBackClose, __resetDropdownBackClose, dropdownAberto } from '../dropdownBackClose'
import { useBackButtonClose } from '../backButtonClose'

// Botão Voltar do celular com um dropdown aberto: fecha o dropdown (e só ele),
// em vez de sair da tela ou fechar o modal que está embaixo. O mecanismo
// observa o <body> — os menus do Naive UI nascem teleportados ali — então o
// teste monta componentes de verdade com `attachTo: document.body`.

const tick = () => new Promise((r) => setTimeout(r, 10))
const back = () => window.dispatchEvent(new PopStateEvent('popstate'))

describe('dropdownBackClose — Voltar fecha o dropdown aberto', () => {
    let pushSpy: ReturnType<typeof vi.spyOn>
    beforeEach(() => {
        __resetDropdownBackClose()
        installDropdownBackClose()
        pushSpy = vi.spyOn(history, 'pushState')
    })
    afterEach(() => {
        pushSpy.mockRestore()
        __resetDropdownBackClose()
        document.body.innerHTML = ''
    })

    it('n-select aberto: empurra o marcador; o Back fecha o menu sem navegar', async () => {
        const onUpdateShow = vi.fn()
        const wrapper = mount(defineComponent({
            setup: () => () => h(NSelect, { show: true, value: null, options: [{ label: 'kg', value: 'kg' }], 'onUpdate:show': onUpdateShow }),
        }), { attachTo: document.body })
        await nextTick(); await tick()
        expect(document.body.querySelector('.n-base-select-menu')).not.toBeNull()
        expect(dropdownAberto()).toBe(true)
        expect(pushSpy).toHaveBeenCalledWith(expect.objectContaining({ dropdownOpen: true }), '')

        back()
        await nextTick(); await tick()
        expect(onUpdateShow).toHaveBeenCalledWith(false)
        wrapper.unmount()
    })

    it('dentro de um modal: um Back fecha só o select; o segundo fecha o modal', async () => {
        const modalAberto = ref(true)
        const selectAberto = ref(true)
        const wrapper = mount(defineComponent({
            setup() {
                useBackButtonClose(modalAberto)
                return () => h(NSelect, { show: selectAberto.value, value: null, options: [{ label: 'kg', value: 'kg' }], 'onUpdate:show': (v: boolean) => { selectAberto.value = v } })
            },
        }), { attachTo: document.body })
        await nextTick(); await tick()
        expect(document.body.querySelector('.n-base-select-menu')).not.toBeNull()

        back()
        await nextTick(); await tick(); await tick()
        expect(selectAberto.value).toBe(false)
        expect(modalAberto.value).toBe(true)
        await nextTick(); await tick()
        // O menu fechado fica no DOM escondido (display: none) — não conta como aberto.
        expect(dropdownAberto()).toBe(false)

        back()
        await nextTick(); await tick()
        expect(modalAberto.value).toBe(false)
        wrapper.unmount()
    })

    it('n-date-picker aberto: o Back fecha o calendário', async () => {
        const onUpdateShow = vi.fn()
        const wrapper = mount(defineComponent({
            setup: () => () => h(NDatePicker, { show: true, value: null, type: 'date', 'onUpdate:show': onUpdateShow }),
        }), { attachTo: document.body })
        await nextTick(); await tick()
        expect(document.body.querySelector('.n-date-panel')).not.toBeNull()
        back()
        await nextTick(); await tick(); await tick()
        expect(onUpdateShow).toHaveBeenCalledWith(false)
        wrapper.unmount()
    })

    it('n-dropdown aberto sobre um modal: o Back fecha o menu e o modal fica', async () => {
        const menuAberto = ref(true)
        const modalAberto = ref(true)
        const wrapper = mount(defineComponent({
            setup() {
                useBackButtonClose(modalAberto)
                return () => h(NDropdown, { show: menuAberto.value, trigger: 'manual', options: [{ label: 'Público', key: 'pub' }], 'onUpdate:show': (v: boolean) => { menuAberto.value = v } }, { default: () => h('button', 'menu') })
            },
        }), { attachTo: document.body })
        await nextTick(); await tick()
        expect(document.body.querySelector('.n-dropdown-menu')).not.toBeNull()
        back()
        await nextTick(); await tick(); await tick()
        expect(menuAberto.value).toBe(false)
        expect(modalAberto.value).toBe(true)
        wrapper.unmount()
    })

    it('sem dropdown aberto o Back segue para quem for (não marca o evento)', async () => {
        const ev = new PopStateEvent('popstate') as PopStateEvent & { __backCloseHandled?: boolean }
        window.dispatchEvent(ev)
        expect(ev.__backCloseHandled).toBeUndefined()
    })
})
