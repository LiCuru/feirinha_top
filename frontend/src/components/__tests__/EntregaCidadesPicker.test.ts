import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick, defineComponent, h } from 'vue'
import naive, { NMessageProvider } from 'naive-ui'

// Voltar do celular com a lista de cidades aberta fecha a lista (não sai da tela).

const apiMock = { get: vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve([{ geocodigo: '4113700', nome: 'Londrina', uf: 'PR' }, { geocodigo: '4117107', nome: 'Nova Londrina', uf: 'PR' }]) })) }
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

describe('EntregaCidadesPicker — Voltar fecha a lista', () => {
    it('abre, empurra marcador no histórico e fecha no popstate', async () => {
        const { default: Picker } = await import('../EntregaCidadesPicker.vue')
        // useMessage exige n-message-provider acima do componente.
        const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(Picker, { modelValue: [{ cidade: 'Londrina', uf: 'PR', ibge_code: '4113700' }] }) }) })
        const w = mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
        await flushPromises()
        const antes = history.length
        await w.find('.n-base-selection').trigger('click')
        await flushPromises()
        expect(document.body.querySelector('.n-base-select-menu')).not.toBeNull()
        expect(history.state?.popoverOpen).toBe(true)
        expect(history.length).toBe(antes + 1)

        window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
        await nextTick(); await flushPromises(); await nextTick()
        // n-select com `show` controlado: o menu some (ou fica escondido) e o ref fecha
        const menu = document.body.querySelector('.n-base-select-menu') as HTMLElement | null
        expect(!menu || menu.style.display === 'none' || menu.offsetParent === null).toBe(true)
    })

    it('digitar "Londrina" e apertar Enter adiciona a cidade da lista (Londrina/PR), não a tag crua', async () => {
        const { default: Picker } = await import('../EntregaCidadesPicker.vue')
        const onUpdate = vi.fn()
        const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(Picker, { modelValue: [], 'onUpdate:modelValue': onUpdate }) }) })
        const w = mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
        await flushPromises()
        await w.find('.n-base-selection').trigger('click')
        await flushPromises()
        const input = w.find('.n-base-selection input')
        await input.setValue('Londrina')
        await new Promise((r) => setTimeout(r, 350)) // debounce da busca
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith(expect.stringContaining('municipios?q=Londrina'))
        await input.trigger('keydown', { key: 'Enter' })
        await flushPromises()
        expect(onUpdate).toHaveBeenCalled()
        const ultimo = onUpdate.mock.calls.at(-1)![0]
        expect(ultimo).toEqual([{ cidade: 'Londrina', uf: 'PR', ibge_code: '4113700' }])
    })
})
