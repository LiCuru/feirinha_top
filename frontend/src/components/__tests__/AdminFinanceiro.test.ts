import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import AdminFinanceiro from '../../views/AdminFinanceiro.vue'

// ── api mock ─────────────────────────────────────────────────────────────────
const { apiMock } = vi.hoisted(() => ({
    apiMock: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
    },
}))
vi.mock('../../utils/api', () => ({ api: apiMock }))
// As mensalidades têm a própria suíte — aqui só os repasses interessam.
vi.mock('../../components/AdminAssinaturas.vue', () => ({
    default: defineComponent({ name: 'AdminAssinaturas', template: '<div data-test="assinaturas-stub" />' }),
}))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const fail = (body: unknown = {}) => ({ ok: false, status: 500, json: async () => body })

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// ── fixtures ─────────────────────────────────────────────────────────────────
const LIB_COM_CHAVE = {
    compra_id: 'aaaaaaaa-0000-0000-0000-000000000001', favorecido_tipo: 'produtor', favorecido_id: 'p1',
    favorecido_nome: 'Maria Produtora', pix_key: 'maria@pix.com', valor: 120.5,
    entregue_em: '2026-08-10T10:00:00.000Z', liberado_em: '2026-08-10T10:00:00.000Z',
}
const LIB_SEM_CHAVE = {
    compra_id: 'bbbbbbbb-0000-0000-0000-000000000002', favorecido_tipo: 'grupo', favorecido_id: 'g1',
    favorecido_nome: 'Associação Sem Chave', pix_key: null, valor: 30,
    entregue_em: '2026-08-11T10:00:00.000Z', liberado_em: '2026-08-11T10:00:00.000Z',
}
const AGUARDANDO = {
    compra_id: 'cccccccc-0000-0000-0000-000000000003', favorecido_tipo: 'produtor', favorecido_id: 'p2',
    favorecido_nome: 'João Aguardando', pix_key: 'joao@pix.com', valor: 45.25,
    entregue_em: '2026-08-20T10:00:00.000Z', liberado_em: '2026-08-27T10:00:00.000Z',
}
const HIST_1 = {
    id: 'h1', compra_id: 'dddddddd-0000-0000-0000-000000000004', favorecido: 'Maria Produtora', valor: 80,
    pix_key: 'maria@pix.com', metodo: 'efi_envio', e2e_id: 'E0001', pago_em: '2026-08-01T10:00:00.000Z', pago_por: 'admin',
}
const HIST_2 = {
    id: 'h2', compra_id: 'eeeeeeee-0000-0000-0000-000000000005', favorecido: 'Pedro Antigo', valor: 20,
    pix_key: null, metodo: 'manual', e2e_id: null, pago_em: '2026-07-15T10:00:00.000Z', pago_por: 'admin',
}
const REPASSES = {
    liberados: [LIB_COM_CHAVE, LIB_SEM_CHAVE],
    aguardando: [AGUARDANDO],
    historico: [HIST_1, HIST_2],
    envio_automatico: true,
    simulado: false,
}

const Host = defineComponent({
    components: { NMessageProvider, AdminFinanceiro },
    template: '<n-message-provider><admin-financeiro /></n-message-provider>',
})

async function mountFinanceiro(): Promise<{ wrapper: VueWrapper; state: any }> {
    const wrapper = mount(Host, { global: { plugins: [naive] } })
    await flushPromises()
    const state = (wrapper.findComponent(AdminFinanceiro).vm as any).$.setupState
    return { wrapper, state }
}

/** O modal do Naive é teleportado para o body, não para o wrapper. */
const bodyTexto = () => document.body.textContent ?? ''

beforeEach(() => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/financeiro/repasses')) return ok(REPASSES)
        return fail({})
    })
    apiMock.post.mockResolvedValue(ok({}))
    // Alvo do Teleport do título no TopMenu — recriado por teste.
    document.getElementById('topmenu-actions-slot')?.remove()
    const slot = document.createElement('div')
    slot.id = 'topmenu-actions-slot'
    document.body.appendChild(slot)
    document.body.querySelectorAll('.n-modal-container').forEach((el) => el.remove())
})

describe('AdminFinanceiro — repasses', () => {
    it('totalizadores somam liberados, aguardando e pagos', async () => {
        const { wrapper } = await mountFinanceiro()
        expect(wrapper.find('[data-test="assinaturas-stub"]').exists()).toBe(true)

        const totais = wrapper.find('[data-test="rep-totais"]')
        expect(totais.exists()).toBe(true)
        const valores = totais.findAll('strong').map((s) => s.text())
        expect(valores).toEqual([brl(150.5), brl(45.25), brl(100)])
        const contagens = totais.findAll('small').map((s) => s.text())
        expect(contagens).toEqual(['2 repasse(s)', '1', '2'])
        wrapper.unmount()
    })

    it('favorecido sem chave Pix ganha aviso e o Pix automático fica desabilitado', async () => {
        const { wrapper } = await mountFinanceiro()
        const linhas = wrapper.findAll('.rep-linha')
        expect(linhas).toHaveLength(2)

        const comChave = linhas[0]!
        expect(comChave.find('[data-test="sem-chave"]').exists()).toBe(false)
        const pixOk = comChave.findAll('button').find((b) => b.text().includes('Pagar via Pix'))
        expect(pixOk).toBeDefined()
        expect(pixOk!.attributes('disabled')).toBeUndefined()

        const semChave = linhas[1]!
        expect(semChave.find('[data-test="sem-chave"]').exists()).toBe(true)
        expect(semChave.text()).toContain('sem chave Pix')
        const pixTravado = semChave.findAll('button').find((b) => b.text().includes('Pagar via Pix'))
        expect(pixTravado).toBeDefined()
        expect(pixTravado!.attributes('disabled')).toBeDefined()
        // O manual continua disponível.
        expect(semChave.find('[data-test="rep-manual"]').exists()).toBe(true)
        wrapper.unmount()
    })

    it('o filtro de texto reduz a lista (favorecido ou nº do pedido)', async () => {
        const { wrapper, state } = await mountFinanceiro()
        expect(wrapper.findAll('.rep-linha')).toHaveLength(2)

        const input = wrapper.find('.fin-filtros input')
        expect(input.exists()).toBe(true)
        await input.setValue('maria')
        await flushPromises()
        expect(state.filtroTexto).toBe('maria')

        const linhas = wrapper.findAll('.rep-linha')
        expect(linhas).toHaveLength(1)
        expect(linhas[0]!.text()).toContain('Maria Produtora')
        // O histórico segue o mesmo filtro — só a Maria fica e o total pago acompanha.
        const historico = wrapper.findAll('.fin-historico-linha').filter((l) => l.text().includes('Pix automático') || l.text().includes('pago manualmente'))
        expect(historico).toHaveLength(1)
        expect(wrapper.find('[data-test="rep-totais"]').findAll('strong')[2]!.text()).toBe(brl(80))

        // Nº do pedido também bate.
        await input.setValue('bbbbbbbb')
        await flushPromises()
        expect(wrapper.findAll('.rep-linha')).toHaveLength(1)
        expect(wrapper.find('.rep-linha').text()).toContain('Associação Sem Chave')
        wrapper.unmount()
    })

    it('"Marcar pago manualmente" abre o modal e confirma com automatico: false', async () => {
        const { wrapper, state } = await mountFinanceiro()
        expect(bodyTexto()).not.toContain('Registrar repasse pago por fora')

        const manual = wrapper.findAll('.rep-linha')[1]!.find('[data-test="rep-manual"]')
        await manual.trigger('click')
        await flushPromises()

        expect(state.showManual).toBe(true)
        expect(bodyTexto()).toContain('Registrar repasse pago por fora')
        expect(bodyTexto()).toContain('Associação Sem Chave')

        const modal = document.body.querySelector('.n-modal-container, .n-modal') as HTMLElement
        expect(modal).not.toBeNull()
        const e2e = modal.querySelector('input') as HTMLInputElement
        const obs = modal.querySelector('textarea') as HTMLTextAreaElement
        e2e.value = 'E9999'
        e2e.dispatchEvent(new Event('input'))
        obs.value = 'pago na feira'
        obs.dispatchEvent(new Event('input'))
        await flushPromises()
        expect(state.manualE2e).toBe('E9999')
        expect(state.manualObs).toBe('pago na feira')

        const confirmar = document.body.querySelector('[data-test="rep-manual-confirmar"]') as HTMLButtonElement
        expect(confirmar).not.toBeNull()
        confirmar.click()
        await flushPromises()

        expect(apiMock.post).toHaveBeenCalledWith('/auth/financeiro/repasses/pagar', {
            compra_id: LIB_SEM_CHAVE.compra_id,
            favorecido_tipo: 'grupo',
            favorecido_id: 'g1',
            automatico: false,
            e2e_id: 'E9999',
            observacao: 'pago na feira',
        })
        expect(state.showManual).toBe(false)
        // Recarrega a fila depois de pagar.
        expect(apiMock.get.mock.calls.filter(([u]) => u === '/auth/financeiro/repasses')).toHaveLength(2)
        wrapper.unmount()
    })
})
