import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import RepassesGrupo from '../RepassesGrupo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// D42 — Repasses por pessoa: a face do grupo mostra a tabela por favorecido
// (pessoa com ou sem conta, ou quem publicou no legado); a pendência de uma
// pessoa paga por `pessoa_id`; a de entrega continua pela conta.

const { apiMock, uploadMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
    uploadMock: vi.fn(),
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/comprovante', () => ({ enviarComprovanteRepasseArquivo: uploadMock }))

const ok = (body: unknown = {}, status = 200) => ({ ok: true, status, json: async () => body })
const PERMISSOES_GESTOR = { can_manage: true, is_creator: true, permissoes: [] }

const PEND_CIDA = {
    produtor: { id: null, nome: 'Dona Cida' }, produtor_id: null, pessoa_id: 'p-cida', sem_conta: true, nome: 'Dona Cida',
    papel: 'produtor', pix_key: 'cida@pix', total: 10, compras: [{ compra_id: 'c1', valor: 10, liberado_em: '2026-09-01T12:00:00.000Z' }],
    copia_cola: '000201pix', qr_code_base64: null,
}
const PEND_JOANA = {
    produtor: { id: 'u-joana', nome: 'Joana' }, produtor_id: 'u-joana', pessoa_id: 'p-joana', sem_conta: false, nome: 'Joana',
    papel: 'produtor', pix_key: 'joana@pix', total: 20, compras: [{ compra_id: 'c1', valor: 20 }], copia_cola: 'x', qr_code_base64: null,
}
const PEND_ENTREGA = {
    produtor: { id: 'u-carlos', nome: 'Carlos' }, produtor_id: 'u-carlos', pessoa_id: null, sem_conta: false, nome: 'Carlos',
    papel: 'entrega', pix_key: null, total: 5, compras: [{ compra_id: 'c2', valor: 5 }], copia_cola: null, qr_code_base64: null,
}
const POR_PESSOA = [
    { favorecido: { pessoa_id: 'p-cida', usuario_id: null, nome: 'Dona Cida', username_slug: null, sem_conta: true }, vendido: 10, quinhao: 10, repassado: 0, pendente: 10, compras: 1 },
    { favorecido: { pessoa_id: 'p-joana', usuario_id: 'u-joana', nome: 'Joana', username_slug: 'joana', sem_conta: false }, vendido: 20, quinhao: 20, repassado: 20, pendente: 0, compras: 1 },
]
const LOTE_CIDA = {
    id: 'l1', grupo: { id: 'g1', nome: 'Associação' }, produtor: null, pessoa: { id: 'p-cida', nome: 'Dona Cida', sem_conta: true }, favorecido_nome: 'Dona Cida',
    valor: 10, pago_por: { id: 'u-maria', nome: 'Maria' }, pago_em: '2026-09-02T12:00:00.000Z', confirmado_em: null, papel: 'produtor', compras: [], comprovantes: [],
}

function mockApi(pendencias: unknown[] = [PEND_CIDA, PEND_JOANA, PEND_ENTREGA], lotes: unknown[] = [], porPessoa: unknown[] = POR_PESSOA) {
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
        if (url.includes('/repasses/pendencias')) return ok(pendencias)
        if (url.includes('/repasses/por-pessoa')) return ok(porPessoa)
        if (url.endsWith('/repasses')) return ok(lotes)
        return ok([])
    })
}

const Host = defineComponent({
    components: { NMessageProvider, RepassesGrupo },
    template: '<n-message-provider><repasses-grupo /></n-message-provider>',
})

async function mountRepasses() {
    const wrapper = mount(Host, { global: { plugins: [naive] } })
    await flushPromises()
    return { wrapper, vm: wrapper.findComponent(RepassesGrupo).vm as any }
}

function eventoArquivo() {
    const input = document.createElement('input')
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'pix.png', { type: 'image/png' })] })
    return { target: input } as unknown as Event
}

describe('RepassesGrupo — por pessoa (D42)', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        document.getElementById('app-bottom-slot')?.remove()
        const slot = document.createElement('div'); slot.id = 'app-bottom-slot'; document.body.appendChild(slot)
        apiMock.post.mockResolvedValue(ok({ id: 'lote-novo' }))
        uploadMock.mockResolvedValue(ok({}))
        // O store de permissões consulta a API no instante em que a lente muda —
        // o mock precisa existir ANTES, senão ele falha fechado e a tela cai em "meus".
        mockApi()
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
    })

    it('mostra a tabela "Por pessoa" no mesmo recorte e marca quem não tem conta', async () => {
        const { wrapper } = await mountRepasses()
        expect(apiMock.get.mock.calls.some(([u]) => String(u).startsWith('/auth/grupos/g1/repasses/por-pessoa?desde='))).toBe(true)
        const linhas = wrapper.findAll('[data-test="por-pessoa-linha"]')
        expect(linhas.length).toBe(2)
        expect(linhas[0]!.text()).toContain('Dona Cida')
        expect(linhas[0]!.text()).toContain('sem conta')
        expect(linhas[0]!.text()).toContain('R$ 10,00')
        expect(linhas[1]!.text()).not.toContain('sem conta')
        // Pendência da Cida também leva a tag.
        const cards = wrapper.findAll('[data-test="pendencia"]')
        expect(cards.length).toBe(3)
        expect(cards[0]!.text()).toContain('sem conta')
        setGrupoContexto(null)
    })

    it('pagar: pessoa vai por pessoa_id (com ou sem conta); entrega vai pela conta', async () => {
        const { vm } = await mountRepasses()
        await vm.enviarComprovantePendencia(PEND_CIDA, eventoArquivo())
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g1/repasses', { pessoa_id: 'p-cida', papel: 'produtor', compra_ids: ['c1'] })
        expect(uploadMock).toHaveBeenCalledWith('lote-novo', expect.any(File))
        await vm.enviarComprovantePendencia(PEND_JOANA, eventoArquivo())
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g1/repasses', { pessoa_id: 'p-joana', papel: 'produtor', compra_ids: ['c1'] })
        await vm.enviarComprovantePendencia(PEND_ENTREGA, eventoArquivo())
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g1/repasses', { produtor_id: 'u-carlos', papel: 'entrega', compra_ids: ['c2'] })
        setGrupoContexto(null)
    })

    it('lote de pessoa sem conta: nome dela e "sem confirmação no app" no lugar de "aguardando"', async () => {
        mockApi([], [LOTE_CIDA], [])
        setGrupoContexto(null)
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
        const { wrapper } = await mountRepasses()
        await nextTick()
        const lote = wrapper.find('[data-test="lote"]')
        expect(lote.text()).toContain('Dona Cida')
        expect(lote.text()).toContain('sem confirmação no app')
        expect(lote.text()).not.toContain('aguardando confirmação')
        expect(wrapper.find('[data-test="por-pessoa"]').exists()).toBe(false)
        setGrupoContexto(null)
    })
})
