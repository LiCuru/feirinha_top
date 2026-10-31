import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NSelect } from 'naive-ui'
import ResponsavelSelect from '../ResponsavelSelect.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'
import { invalidarPessoas } from '../../stores/GrupoPessoas'

// "De quem é" (D42): seletor de pessoa do grupo. Só existe sob a lente;
// opção vazia = "do grupo"; emite null ao limpar.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const PESSOAS = [
    { id: 'p-cida', nome: 'Dona Cida', sem_conta: true, usuario_id: null, usuario: null, produtora_autorizada: true },
    { id: 'p-maria', nome: 'Maria Gestora', sem_conta: false, usuario_id: 'u1', usuario: { id: 'u1', username_slug: 'maria', nome: 'Maria Gestora', avatar_url: null }, produtora_autorizada: false },
]

describe('ResponsavelSelect', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        invalidarPessoas()
        apiMock.get.mockImplementation(async (url: string) => (url === '/auth/grupos/g1/pessoas' ? ok(PESSOAS) : ok([])))
    })

    it('sem lente não renderiza nada nem consulta a API', async () => {
        setGrupoContexto(null)
        const w = mount(ResponsavelSelect, { props: { modelValue: null }, global: { plugins: [naive] } })
        await flushPromises()
        expect(w.find('[data-test="responsavel-select"]').exists()).toBe(false)
        expect(apiMock.get).not.toHaveBeenCalled()
    })

    it('sob a lente carrega as pessoas do grupo: "Do grupo" + uma opção por pessoa (sem conta marcada)', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação' })
            const w = mount(ResponsavelSelect, { props: { modelValue: null }, global: { plugins: [naive] } })
            await flushPromises()
            expect(apiMock.get).toHaveBeenCalledWith('/auth/grupos/g1/pessoas')
            const select = w.findComponent(NSelect)
            const labels = (select.props('options') as { label: string; value: string }[]).map((o) => o.label)
            expect(labels).toEqual(['Do grupo (sem responsável)', 'Dona Cida · sem conta', 'Maria Gestora'])
            // Escolher uma pessoa emite o id; escolher "Do grupo" emite null.
            select.vm.$emit('update:value', 'p-cida')
            select.vm.$emit('update:value', '')
            expect(w.emitted('update:modelValue')).toEqual([['p-cida'], [null]])
        } finally {
            setGrupoContexto(null)
        }
    })

    it('no anúncio (so-produtoras) só entram as pessoas marcadas como produtoras', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação' })
            const w = mount(ResponsavelSelect, { props: { modelValue: null, grupoOpcao: true, soProdutoras: true }, global: { plugins: [naive] } })
            await flushPromises()
            const labels = (w.findComponent(NSelect).props('options') as { label: string }[]).map((o) => o.label)
            expect(labels).toEqual(['Do grupo (sem responsável)', 'Do grupo (sem produtor)', 'Dona Cida · sem conta'])
        } finally {
            setGrupoContexto(null)
        }
    })
})
