import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import AdminFinanceiro from '../../views/AdminFinanceiro.vue'

// As mensalidades têm a própria suíte — aqui só a casca da tela interessa.
vi.mock('../../components/AdminAssinaturas.vue', () => ({
    default: defineComponent({ name: 'AdminAssinaturas', template: '<div data-test="assinaturas-stub" />' }),
}))

const Host = defineComponent({
    components: { NMessageProvider, AdminFinanceiro },
    template: '<n-message-provider><admin-financeiro /></n-message-provider>',
})

beforeEach(() => {
    // Alvo do Teleport do título no TopMenu — recriado por teste.
    document.getElementById('topmenu-actions-slot')?.remove()
    const slot = document.createElement('div')
    slot.id = 'topmenu-actions-slot'
    document.body.appendChild(slot)
})

describe('AdminFinanceiro', () => {
    it('explica o modelo (sem comissão, sem intermediar o dinheiro) e mostra as mensalidades', async () => {
        const wrapper = mount(Host, { global: { plugins: [naive] } })
        await flushPromises()
        expect(wrapper.find('[data-test="assinaturas-stub"]').exists()).toBe(true)
        const texto = wrapper.text()
        expect(texto).toContain('não cobra comissão sobre as vendas')
        expect(texto).toContain('não intermedeia o dinheiro')
        // A fila de repasses da plataforma saiu (2026-10-12): o dinheiro da
        // venda nunca passa pela plataforma, não há o que repassar.
        expect(texto).not.toContain('Repasses aos vendedores')
        wrapper.unmount()
    })
})
