import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import StepperCarrinho from '../StepperCarrinho.vue'

// Stepper do carrinho: botões "Remover − 1" (vermelho) e "Comprar + 1" (azul)
// no estilo do "Ir para o carrinho"; ±1 dentro de [min, max]; ícone do
// carrinho ao lado da quantidade.

describe('StepperCarrinho', () => {
    const montar = (props: Record<string, unknown>) => mount(StepperCarrinho, { props: { value: 2, max: 5, ...props }, global: { plugins: [naive] } })

    it('renderiza os dois botões ghost (error e info) e o ícone do carrinho', () => {
        const w = montar({})
        const remover = w.find('[data-test="stepper-remover"]')
        const comprar = w.find('[data-test="stepper-comprar"]')
        expect(remover.text()).toBe('Remover − 1')
        expect(comprar.text()).toBe('Comprar + 1')
        expect(remover.classes()).toContain('n-button--error-type')
        expect(remover.classes()).toContain('n-button--ghost')
        expect(comprar.classes()).toContain('n-button--info-type')
        expect(comprar.classes()).toContain('n-button--ghost')
        expect(w.find('.icone-aba-carrinho').exists()).toBe(true)
        expect(w.find('input').element.value).toBe('2')
    })

    it('soma e subtrai 1 dentro do limite; nos limites o botão fica desabilitado', async () => {
        const w = montar({ value: 2, max: 3 })
        await w.find('[data-test="stepper-comprar"]').trigger('click')
        expect(w.emitted('update:value')?.[0]).toEqual([3])
        await w.find('[data-test="stepper-remover"]').trigger('click')
        expect(w.emitted('update:value')?.[1]).toEqual([1])

        const noTopo = montar({ value: 3, max: 3 })
        expect((noTopo.find('[data-test="stepper-comprar"]').element as HTMLButtonElement).disabled).toBe(true)
        const noZero = montar({ value: 0, max: 3 })
        expect((noZero.find('[data-test="stepper-remover"]').element as HTMLButtonElement).disabled).toBe(true)
    })

    it('desabilitado (sem estoque) nada emite', async () => {
        const w = montar({ value: 0, max: 0, disabled: true })
        await w.find('[data-test="stepper-comprar"]').trigger('click')
        expect(w.emitted('update:value')).toBeUndefined()
    })
})
