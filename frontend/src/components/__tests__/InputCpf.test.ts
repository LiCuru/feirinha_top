import { describe, it, expect } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import InputCpf from '../InputCpf.vue'

// Máscara 000.000.000-00 enquanto se digita (2026-11-27).
const Host = defineComponent({
    components: { InputCpf },
    props: { inicial: { type: String, default: '' } },
    data() { return { cpf: this.inicial } },
    template: '<input-cpf v-model:value="cpf" data-test="cpf" />',
})

describe('InputCpf', () => {
    it('valor só com dígitos vindo de fora aparece mascarado; teclado numérico', () => {
        const w = mount(Host, { props: { inicial: '52998224725' }, global: { plugins: [naive] } })
        const el = w.find('[data-test="cpf"] input').element as HTMLInputElement
        expect(el.value).toBe('529.982.247-25')
        expect(el.getAttribute('inputmode')).toBe('numeric')
    })

    it('monta a máscara a cada dígito, ignora letra e 12º dígito, e o cursor não pula ao corrigir no meio', async () => {
        const w = mount(Host, { attachTo: document.body, global: { plugins: [naive] } })
        const input = w.find('[data-test="cpf"] input')
        const el = input.element as HTMLInputElement
        el.focus()
        for (const [digitado, esperado] of [['5299', '529.9'], ['529.9822', '529.982.2'], ['529.982.2472', '529.982.247-2'], ['529.982.247-25a9', '529.982.247-25']] as const) {
            await input.setValue(digitado)
            await nextTick()
            expect(el.value).toBe(esperado)
        }
        expect((w.vm as unknown as { cpf: string }).cpf).toBe('529.982.247-25')
        // apaga o "9" do meio (posição 2) e digita "1" no lugar
        el.value = '521.982.247-25'
        el.setSelectionRange(3, 3)
        await input.trigger('input')
        await nextTick()
        expect(el.value).toBe('521.982.247-25')
        expect(el.selectionStart).toBe(3)
        w.unmount()
    })
})
