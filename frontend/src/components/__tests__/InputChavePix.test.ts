import { describe, it, expect } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import InputChavePix from '../InputChavePix.vue'
import { mascararChavePix } from '../../utils/chavePixMascara'

// Chave Pix com teclado e máscara conforme o tipo (2026-11-27).

describe('mascararChavePix', () => {
    it('CPF e CNPJ com a máscara de cada um; e-mail e aleatória ficam como estão', () => {
        expect(mascararChavePix('cpf', '52998224725')).toBe('529.982.247-25')
        expect(mascararChavePix('cnpj', '11222333000181')).toBe('11.222.333/0001-81')
        expect(mascararChavePix('email', 'Maria@Exemplo.com')).toBe('Maria@Exemplo.com')
        expect(mascararChavePix('aleatoria', '123e4567-e89b-12d3-a456-426614174000')).toBe('123e4567-e89b-12d3-a456-426614174000')
        expect(mascararChavePix(null, '43 99999')).toBe('43 99999')
    })

    it('telefone: tira o +55 do valor salvo e do colado; DDD 55 digitado não perde o DDD', () => {
        expect(mascararChavePix('telefone', '+5543999990000')).toBe('(43) 99999-0000')
        expect(mascararChavePix('telefone', '+554333334444')).toBe('(43) 3333-4444')
        expect(mascararChavePix('telefone', '5543999990000')).toBe('(43) 99999-0000') // colado sem o +
        expect(mascararChavePix('telefone', '439')).toBe('(43) 9')
        // número de DDD 55 já completo + um 12º dígito digitado: ignora o dígito, mantém o DDD
        expect(mascararChavePix('telefone', '(55) 99999-00001', '(55) 99999-0000')).toBe('(55) 99999-0000')
    })
})

const Host = defineComponent({
    components: { InputChavePix },
    props: { inicial: { type: String, default: '' }, tipoInicial: { type: String, default: null } },
    data() { return { chave: this.inicial, tipo: this.tipoInicial as string | null } },
    template: '<input-chave-pix v-model:value="chave" :tipo="tipo" placeholder="Sua chave" data-test="pix" />',
})
type Vm = { chave: string; tipo: string | null }

function montar(props: Record<string, unknown> = {}) {
    const w = mount(Host, { props, attachTo: document.body, global: { plugins: [naive] } })
    const input = w.find('[data-test="pix"] input')
    return { w, input, el: input.element as HTMLInputElement, vm: w.vm as unknown as Vm }
}

describe('InputChavePix', () => {
    it('valor salvo cru aparece mascarado sem ser alterado (o botão Salvar não acende sozinho)', () => {
        const { w, el, vm } = montar({ inicial: '+5543999990000', tipoInicial: 'telefone' })
        expect(el.value).toBe('(43) 99999-0000')
        expect(vm.chave).toBe('+5543999990000')
        expect(el.getAttribute('inputmode')).toBe('tel')
        w.unmount()
    })

    it('trocar o tipo troca teclado, exemplo e máscara', async () => {
        const { w, input, el, vm } = montar()
        expect(el.getAttribute('inputmode')).toBe('text')
        expect(el.getAttribute('placeholder')).toBe('Sua chave')
        vm.tipo = 'cpf'
        await nextTick()
        expect(el.getAttribute('inputmode')).toBe('numeric')
        expect(el.getAttribute('placeholder')).toBe('000.000.000-00')
        await input.setValue('52998224725')
        expect(el.value).toBe('529.982.247-25')
        expect(vm.chave).toBe('529.982.247-25')
        vm.tipo = 'cnpj'
        vm.chave = ''
        await nextTick()
        await input.setValue('112223330001')
        expect(el.value).toBe('11.222.333/0001')
        vm.tipo = 'telefone'
        vm.chave = ''
        await nextTick()
        await input.setValue('43999990000')
        expect(el.value).toBe('(43) 99999-0000')
        vm.tipo = 'email'
        vm.chave = ''
        await nextTick()
        expect(el.getAttribute('inputmode')).toBe('email')
        await input.setValue('maria@exemplo.com')
        expect(vm.chave).toBe('maria@exemplo.com') // e-mail não é mexido
        w.unmount()
    })

    it('CPF: letra não entra e o cursor não pula ao corrigir um dígito no meio', async () => {
        const { w, input, el } = montar({ tipoInicial: 'cpf' })
        el.focus()
        await input.setValue('529.982.247-25x')
        await nextTick()
        expect(el.value).toBe('529.982.247-25')
        el.value = '521.982.247-25'
        el.setSelectionRange(3, 3)
        await input.trigger('input')
        await nextTick()
        expect(el.value).toBe('521.982.247-25')
        expect(el.selectionStart).toBe(3)
        w.unmount()
    })
})
