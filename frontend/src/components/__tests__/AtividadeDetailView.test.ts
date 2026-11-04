import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import AtividadeDetailView from '../AtividadeDetailView.vue'

// O componente carrega tudo sozinho via `api` — mock do módulo, roteando os
// GETs pela URL. Escritas devolvem ok por padrão e são conferidas por teste.
const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), postForm: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock }))
vi.mock('../../stores/AuthStore', () => ({
    useAuthStore: () => ({ isAuthenticated: true, sessionToken: 'tok' }),
}))

const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/atividades/:atividadeId', name: 'atividade-detail', component: { template: '<div />' } },
        { path: '/g/:slug', name: 'grupo-publico', component: { template: '<div />' } },
        { path: '/u/:slug', name: 'user-profile', component: { template: '<div />' } },
    ],
})

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })

const BASE = {
    id: 'a1', tipo: 'producao', subtipo: 'secagem', data: '2026-03-01T00:00:00.000Z',
    descricao: null, visibility: 'private', denounced: false, is_owner: true, pode_gerenciar: true,
    especie_id: 'esp1', planta_ou_semente_id: 'pl1', produto_artesanal_id: null,
    quantidade: null, unidade_id: null, unidade: null, lote: null, taxa_germinacao: null,
    creator: null, registros_horas: [], horas: 0,
}

function routeGets(atividade: Record<string, unknown>, extra: Record<string, unknown> = {}) {
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/auth/atividades/a1') return ok({ ...BASE, ...atividade })
        if (url.endsWith('/imagens')) return ok(extra.imagens ?? [])
        if (url.endsWith('/comentarios')) return ok(extra.comentarios ?? [])
        if (url === '/auth/unidades') return ok([{ id: 'u1', unidade: 'kg' }])
        return ok([])
    })
}

// useMessage/useDialog exigem os providers do Naive por fora do componente.
const Host = defineComponent({
    components: { NMessageProvider, NDialogProvider, AtividadeDetailView },
    props: { atividadeId: String, editable: Boolean },
    template: '<n-message-provider><n-dialog-provider><atividade-detail-view v-bind="$props" /></n-dialog-provider></n-message-provider>',
})

async function mountAtiv(atividade: Record<string, unknown>, props: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
    routeGets(atividade, extra)
    const host = mount(Host, {
        props: { atividadeId: 'a1', editable: true, ...props },
        global: { plugins: [naive, router] },
        attachTo: document.body,
    })
    await flushPromises()
    const w = host.findComponent(AtividadeDetailView)
    // unmount do host limpa o DOM; expõe no wrapper interno para os testes.
    ;(w as unknown as { unmount: () => void }).unmount = () => host.unmount()
    return w
}

// Só as duas linhas opcionais de semente — o card tem outros rótulos (Data,
// Tipo) que não são o assunto destes testes.
const SEED = ['Taxa de germinação:', 'Lote:']
const labels = (w: Awaited<ReturnType<typeof mountAtiv>>) =>
    w.findAll('.modal-date-stamp-label').map((l) => l.text()).filter((t) => SEED.includes(t))

beforeEach(() => {
    setActivePinia(createPinia())
    apiMock.get.mockReset(); apiMock.post.mockReset(); apiMock.put.mockReset(); apiMock.delete.mockReset()
    apiMock.put.mockResolvedValue(ok({}))
    apiMock.post.mockResolvedValue(ok({}))
    apiMock.delete.mockResolvedValue(ok({}))
})

describe('AtividadeDetailView — campos opcionais da fabricação', () => {
    it('omite as duas linhas quando nenhum valor foi preenchido', async () => {
        const w = await mountAtiv({ taxa_germinacao: null, lote: null })
        expect(labels(w)).toEqual([])
        expect(w.text()).not.toContain('Taxa de germinação')
        expect(w.text()).not.toContain('Lote')
        w.unmount()
    })

    it('mantém o lápis de edição alcançável mesmo com as linhas ocultas', async () => {
        const w = await mountAtiv({ taxa_germinacao: null, lote: null })
        // Senão os campos nunca poderiam ser preenchidos pela UI — o lápis fica
        // na linha da data, que sempre aparece.
        expect(w.find('.inline-edit-pencil').exists()).toBe(true)
        w.unmount()
    })

    it('mostra cada linha sozinha quando só aquele valor existe', async () => {
        const soTaxa = await mountAtiv({ taxa_germinacao: 95, lote: null })
        expect(labels(soTaxa)).toEqual(['Taxa de germinação:'])
        expect(soTaxa.text()).toContain('95%')
        soTaxa.unmount()

        const soLote = await mountAtiv({ taxa_germinacao: null, lote: 'L-42' })
        expect(labels(soLote)).toEqual(['Lote:'])
        expect(soLote.text()).toContain('L-42')
        soLote.unmount()
    })

    it('mostra as duas linhas quando as duas existem', async () => {
        const w = await mountAtiv({ taxa_germinacao: 88, lote: 'L-7' })
        expect(labels(w)).toEqual(['Taxa de germinação:', 'Lote:'])
        w.unmount()
    })

    it('mantém 0% visível — é uma medição real, não um branco', async () => {
        const w = await mountAtiv({ taxa_germinacao: 0, lote: null })
        expect(labels(w)).toContain('Taxa de germinação:')
        expect(w.text()).toContain('0%')
        w.unmount()
    })

    it('esconde a taxa de germinação (mas não o lote) numa fabricação de produto artesanal', async () => {
        const w = await mountAtiv({ taxa_germinacao: 95, lote: 'L-1', planta_ou_semente_id: null, produto_artesanal_id: 'pa1' })
        expect(labels(w)).toEqual(['Lote:'])
        w.unmount()
    })

    it('rotula pelo tipo + subtipo', async () => {
        const w = await mountAtiv({})
        expect(w.text()).toContain('Produção (Secagem)')
        w.unmount()
    })
})

describe('AtividadeDetailView — edição e horas', () => {
    it('salva os campos via PUT /auth/atividades/:id (patch)', async () => {
        const w = await mountAtiv({ lote: 'L-1' })
        await w.find('.inline-edit-pencil').trigger('click')
        await flushPromises()
        const inputs = w.findAll('input')
        const lote = inputs.find((i) => i.attributes('placeholder') === 'Lote')!
        await lote.setValue('L-2')
        apiMock.put.mockResolvedValueOnce(ok({ lote: 'L-2' }))
        const salvar = w.findAll('button').find((b) => b.text() === 'Salvar')!
        await salvar.trigger('click')
        await flushPromises()
        const [url, body] = apiMock.put.mock.calls[0]!
        expect(url).toBe('/auth/atividades/a1')
        expect(body).toMatchObject({ lote: 'L-2', subtipo: 'secagem' })
        expect(w.emitted('changed')).toBeTruthy()
        w.unmount()
    })

    // 2026-10-31 (D77): hora não se liga a produção — como o gasto (D75). O
    // card não lista, não soma nem registra horas; tudo fica em Finanças.
    it('o card não tem superfície de horas, mesmo com registros antigos no payload', async () => {
        const w = await mountAtiv({ registros_horas: [{ id: 'h1', horas: 2.5, nota: 'capina', data_trabalho: '2026-03-02' }], horas: 2.5 })
        expect(w.text()).not.toContain('Horas trabalhadas')
        expect(w.text()).not.toContain('capina')
        expect(w.findAll('button').some((b) => b.text() === '+ horas')).toBe(false)
        expect(apiMock.get.mock.calls.some((c) => String(c[0]).endsWith('/horas'))).toBe(false)
        w.unmount()
    })

    // 2026-10-16: quem tem `producao / gerenciar` edita qualquer produção do
    // grupo, não só as que cadastrou — o gate é `pode_gerenciar`, não `is_owner`.
    it('quem gerencia a produção edita mesmo sem ter cadastrado (pode_gerenciar sem is_owner)', async () => {
        const w = await mountAtiv({ lote: 'L-1', is_owner: false, pode_gerenciar: true })
        expect(w.find('.inline-edit-pencil').exists()).toBe(true)
        expect(w.findAll('button').some((b) => b.text() === '+ anotação')).toBe(true)
        w.unmount()
    })

    it('quem só vê (pode_gerenciar false) não ganha controle nenhum, mesmo com `editable`', async () => {
        const w = await mountAtiv({ lote: 'L-1', is_owner: false, pode_gerenciar: false })
        expect(w.find('.inline-edit-pencil').exists()).toBe(false)
        expect(w.findAll('button').some((b) => b.text() === '+ anotação')).toBe(false)
        expect(w.findAll('button').some((b) => b.text().startsWith('Excluir'))).toBe(false)
        w.unmount()
    })

    // 2026-10-31: o gate é estrito — sem o campo (lista, `initial`, endpoint
    // público) ninguém edita; antes `!== false` abria com o campo ausente.
    it('sem `pode_gerenciar` no payload, nenhum controle aparece', async () => {
        const w = await mountAtiv({ lote: 'L-1', is_owner: true, pode_gerenciar: undefined })
        expect(w.find('.inline-edit-pencil').exists()).toBe(false)
        expect(w.findAll('button').some((b) => b.text() === '+ anotação')).toBe(false)
        w.unmount()
    })

    it('a descrição fica abaixo da galeria de fotos, não acima', async () => {
        const w = await mountAtiv({ lote: 'L-1', descricao: 'Colhido ao amanhecer' })
        const desc = w.find('.atividade-detail-desc')
        expect(desc.exists()).toBe(true)
        const galeria = w.find('.atividade-detail-photo-empty')
        expect(galeria.exists()).toBe(true)
        // compareDocumentPosition: 4 = o outro nó vem DEPOIS deste.
        expect(galeria.element.compareDocumentPosition(desc.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        w.unmount()
    })

    it('sem `editable`, nenhum controle de dono aparece', async () => {
        const w = await mountAtiv({ lote: 'L-1' }, { editable: false })
        expect(w.find('.inline-edit-pencil').exists()).toBe(false)
        expect(w.findAll('button').some((b) => b.text() === '+ anotação')).toBe(false)
        expect(w.findAll('button').some((b) => b.text().startsWith('Excluir'))).toBe(false)
        w.unmount()
    })
})

// 2026-10-31: para quem é de fora a API manda o GRUPO como autor (grupo: true)
// de cada foto e anotação; a chip vira logo + nome com link para a vitrine
// /g/:slug, sem @ de ninguém. Para quem é de dentro continua o @ da pessoa.
describe('AtividadeDetailView — autor grupo × pessoa', () => {
    beforeEach(() => { setActivePinia(createPinia()); apiMock.get.mockReset() })
    const GRUPO = { id: 'g1', username_slug: 'atelieteste', nome: 'Ateliê Teste', avatar_url: 'https://x/logo.png', grupo: true }
    const PESSOA = { id: 'u2', username_slug: 'joanarte', nome: 'Joana' }

    it('chip de grupo: logo + nome, link para /g/, e nenhum @ no card', async () => {
        const w = await mountAtiv(
            { creator: GRUPO, is_owner: false, pode_gerenciar: false, visibility: 'public', visibility_creator: null },
            { editable: false },
            { imagens: [{ id: 'i1', principal: true, data_da_imagem: null, created_at: '2026-03-01T00:00:00.000Z', imagem: { id: 'im1', imagem_url: 'https://x/f.jpg', video_url: null }, creator: GRUPO }],
              comentarios: [{ id: 'c1', comentario: 'regamos', data_do_comentario: null, created_by: null, created_at: '2026-03-01T00:00:00.000Z', creator: GRUPO }] },
        )
        const chips = w.findAll('[data-test="user-chip-grupo"]')
        expect(chips.length).toBe(3) // cabeçalho, foto, anotação
        expect(chips[0]!.text()).toBe('Ateliê Teste')
        expect(chips[0]!.attributes('href')).toBe('/g/atelieteste')
        expect(chips[0]!.find('img.user-chip-logo').attributes('src')).toBe('https://x/logo.png')
        expect(w.text()).not.toContain('@')
        w.unmount()
    })

    it('chip de pessoa continua @slug com link para /u/', async () => {
        const w = await mountAtiv({ creator: PESSOA, visibility_creator: PESSOA }, { editable: false })
        const links = w.findAll('a.user-chip-link').filter((a) => a.text().startsWith('@joanarte'))
        expect(links.length).toBe(2) // criadora + quem definiu a visibilidade
        expect(links[0]!.attributes('href')).toBe('/u/joanarte')
        expect(w.findAll('[data-test="user-chip-grupo"]').length).toBe(0)
        w.unmount()
    })
})
