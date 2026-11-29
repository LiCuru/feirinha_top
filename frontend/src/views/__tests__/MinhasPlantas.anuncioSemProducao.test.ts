import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import MinhasPlantas from '../MinhasPlantas.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// D65 (2026-10-16): o anúncio do Mercado sem produção aparece em Produção com
// um "+ produção" que já nasce vinculado (POST /auth/atividades com
// produto_venda_id), avisando antes que a produção fica pública.
const router = createRouter({
    history: createMemoryHistory(),
    routes: ['plantas', 'gastos', 'minhas-financas', 'repasses', 'zarc', 'produto'].map((name) => ({
        path: `/${name}`, name, component: MinhasPlantas,
    })),
})

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
// 2026-11-29: a produção do anúncio exige foto — a compressão vira identidade no teste.
vi.mock('../../utils/imageCompression', async (orig) => ({ ...(await orig<Record<string, unknown>>()), compressImage: async (f: File) => f }))

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const ANUNCIO = { id: 'an1', titulo: 'Mel silvestre', descricao: 'Mel de flores do campo', imagem_url: null, imagens: [], ativo: true, responsavel: null, atividades: [] }

const Host = defineComponent({
    components: { NMessageProvider, NDialogProvider },
    template: '<n-dialog-provider><n-message-provider><router-view /></n-message-provider></n-dialog-provider>',
})

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    pinia = createPinia(); setActivePinia(pinia)
    setGrupoContexto(null)
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/auth/produtos/producao') return ok([ANUNCIO])
        if (url === '/auth/grupos') return ok([])
        return ok([])
    })
    apiMock.post.mockResolvedValue(ok({ atividade: { id: 'a1', visibility: 'public' }, produto_artesanal_id: 'pa1', produto_artesanal_criado: true }))
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

describe('MinhasPlantas — anúncio sem produção (D65)', () => {
    it('lista o anúncio, avisa que a produção nasce pública e envia produto_venda_id', async () => {
        await router.push({ name: 'plantas' })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises()

        expect(apiMock.get).toHaveBeenCalledWith('/auth/produtos/producao')
        const secao = wrapper.find('[data-test="anuncios-producao"]')
        expect(secao.exists()).toBe(true)
        expect(secao.text()).toContain('Produtos do mercado')
        expect(secao.text()).toContain('Mel silvestre')
        // Um card por anúncio, no molde do card de produto: descrição e a
        // seção de produções (vazia) com o seu "+ produção".
        const card = secao.find('[data-test="anuncio-producao"]')
        expect(card.exists()).toBe(true)
        expect(card.text()).toContain('Mel de flores do campo')
        expect(card.text()).toContain('Nenhuma produção cadastrada')
        expect(card.text()).not.toContain('Ver excluídas')

        const maisProducao = [...card.element.querySelectorAll('.n-button')].find((b) => b.textContent?.trim() === '+ produção') as HTMLElement | undefined
        expect(maisProducao).toBeTruthy()
        maisProducao!.click()
        await flushPromises()

        const aviso = document.querySelector('[data-test="aviso-anuncio"]')
        expect(aviso?.textContent).toContain('pública')
        expect(aviso?.textContent).toContain('Mel silvestre')

        // O botão de salvar é o último "+ produção" do modal.
        const botoes = [...document.querySelectorAll('.n-modal .n-button')].filter((b) => b.textContent?.trim() === '+ produção')
        expect(botoes.length).toBeGreaterThan(0)
        ;(botoes[botoes.length - 1] as HTMLElement).click()
        await flushPromises()
        // 2026-11-29: sem foto não salva — produção de anúncio aparece na vitrine.
        expect(aviso?.textContent).toContain('ao menos uma foto')
        expect(apiMock.post).not.toHaveBeenCalled()

        // Com foto: sobe a imagem e envia a produção com ela.
        URL.createObjectURL = vi.fn(() => 'blob:foto')
        URL.revokeObjectURL = vi.fn()
        const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ imagem: { id: 'img1' } }) }))
        vi.stubGlobal('fetch', fetchMock)
        const input = document.querySelector('.n-modal input[type=file]') as HTMLInputElement
        expect(input).toBeTruthy()
        Object.defineProperty(input, 'files', { value: [new File(['x'], 'mel.jpg', { type: 'image/jpeg' })], configurable: true })
        input.dispatchEvent(new Event('change', { bubbles: true }))
        await flushPromises()
        ;(botoes[botoes.length - 1] as HTMLElement).click()
        await flushPromises()
        vi.unstubAllGlobals()

        expect(apiMock.post).toHaveBeenCalledWith('/auth/atividades', expect.objectContaining({ tipo: 'producao', produto_venda_id: 'an1', imagem_ids: ['img1'] }))
        const body = apiMock.post.mock.calls[0]?.[1] as Record<string, unknown>
        expect(body.produto_artesanal_id).toBeUndefined()
        // Depois de salvar, recarrega os dois lados: produtos e anúncios sem produção.
        expect(apiMock.get.mock.calls.filter((c) => c[0] === '/auth/produtos/producao').length).toBeGreaterThanOrEqual(2)
        expect(apiMock.get.mock.calls.filter((c) => c[0] === '/auth/produtos-artesanais').length).toBeGreaterThanOrEqual(2)

        wrapper.unmount()
    }, 30000)

    // 2026-10-16: o card mostra só a produção mais recente, já aberta; os lotes
    // anteriores não aparecem no card (pedido da operadora); o botão vira "+ novo lote".
    it('mostra só a produção mais recente, aberta, sem os lotes anteriores', async () => {
        const producao = (id: string, data: string, descricao: string) => ({
            id, tipo: 'producao', subtipo: null, data, descricao, visibility: 'public',
            imagem_url: `https://cdn/${id}.jpg`, quantidade: '2', unidade: { id: 'u1', unidade: 'kg' }, lote: null, creator: null, responsavel: null, horas: 0,
        })
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/produtos/producao') return ok([{ ...ANUNCIO, atividades: [producao('p2', '2026-10-10', 'Lote de outubro'), producao('p1', '2026-09-01', 'Lote de setembro')] }])
            if (url === '/auth/grupos') return ok([])
            return ok([])
        })
        await router.push({ name: 'plantas' })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises()

        const card = wrapper.find('[data-test="anuncio-producao"]')
        const destaque = card.find('[data-test="producao-destaque"]')
        expect(destaque.exists()).toBe(true)
        expect(destaque.text()).toContain('Lote de outubro')
        expect(destaque.find('img').attributes('src')).toBe('https://cdn/p2.jpg')
        expect(card.text()).toContain('Produção mais recente')
        // Sem contador de lotes nem lista recolhida: o lote anterior não aparece no card.
        expect(card.text()).not.toContain('lotes')
        expect(card.text()).not.toContain('Lote de setembro')
        expect(card.find('[data-test="lotes-anteriores"]').exists()).toBe(false)
        expect([...card.element.querySelectorAll('.n-button')].some((b) => b.textContent?.trim() === '+ novo lote')).toBe(true)

        wrapper.unmount()
    }, 30000)
})
