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
    ],
})

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })

const BASE = {
    id: 'a1', tipo: 'fabricacao', subtipo: 'secagem', data: '2026-03-01T00:00:00.000Z',
    descricao: null, visibility: 'private', denounced: false, is_owner: true,
    especie_id: 'esp1', planta_ou_semente_id: 'pl1', produto_artesanal_id: null, origem_id: null,
    quantidade: null, unidade_id: null, unidade: null, lote: null, taxa_germinacao: null,
    creator: null, origem: null, registros_horas: [], horas: 0,
}

function routeGets(atividade: Record<string, unknown>, extra: Record<string, unknown> = {}) {
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/auth/atividades/a1') return ok({ ...BASE, ...atividade })
        if (url.endsWith('/imagens')) return ok([])
        if (url.endsWith('/comentarios')) return ok([])
        if (url.endsWith('/derivadas')) return ok(extra.derivadas ?? [])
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
        expect(w.text()).toContain('Fabricação (Secagem)')
        w.unmount()
    })
})

describe('AtividadeDetailView — edição, horas e origem', () => {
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

    it('lista as horas trabalhadas e registra novas em POST /auth/atividades/:id/horas', async () => {
        const w = await mountAtiv({ registros_horas: [{ id: 'h1', horas: 2.5, nota: 'capina', data_trabalho: '2026-03-02' }], horas: 2.5 })
        expect(w.text()).toContain('2.5 h')
        expect(w.text()).toContain('capina')
        const mais = w.findAll('button').find((b) => b.text() === '+ horas')!
        await mais.trigger('click')
        const [horasCampo, minutosCampo] = w.findAll('.hm-campo input')
        await horasCampo!.setValue('1')
        await minutosCampo!.setValue('30')
        const salvar = w.findAll('button').find((b) => b.text() === 'Salvar')!
        await salvar.trigger('click')
        await flushPromises()
        const [url, body] = apiMock.post.mock.calls[0]!
        expect(url).toBe('/auth/atividades/a1/horas')
        expect(body).toMatchObject({ horas: 1.5 })
        w.unmount()
    })

    it('remove um registro de horas via DELETE /auth/gastos/horas/:id', async () => {
        const w = await mountAtiv({ registros_horas: [{ id: 'h1', horas: 2, nota: null, data_trabalho: null }], horas: 2 })
        const remover = w.findAll('button').find((b) => b.attributes('title') === 'Remover')!
        await remover.trigger('click')
        await flushPromises()
        // n-dialog de confirmação: clica no positivo.
        const positivo = Array.from(document.querySelectorAll('.n-dialog .n-button')).find((b) => b.textContent?.trim() === 'Remover') as HTMLElement | undefined
        positivo?.click()
        await flushPromises()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/gastos/horas/h1')
        w.unmount()
    })

    it('mostra a origem como link e emite open-atividade ao clicar', async () => {
        const w = await mountAtiv({ origem: { id: 'o1', tipo: 'colheita', subtipo: null, data: '2026-02-01', descricao: null, visibility: 'private' } })
        expect(w.text()).toContain('Origem (1)')
        expect(w.text()).toContain('Colheita')
        await w.find('.plantio-row-clickable').trigger('click')
        expect(w.emitted('open-atividade')?.[0]).toEqual(['o1'])
        w.unmount()
    })

    it('lista as derivadas', async () => {
        const w = await mountAtiv({}, {}, { derivadas: [{ id: 'd1', tipo: 'colheita', subtipo: null, data: '2026-04-01', descricao: 'primeira', visibility: 'private', quantidade: '3', unidade: { id: 'u1', unidade: 'kg' } }] })
        expect(w.text()).toContain('Derivadas (1)')
        expect(w.text()).toContain('primeira')
        expect(w.text()).toContain('3 kg')
        w.unmount()
    })

    it('sem `editable`, nenhum controle de dono aparece', async () => {
        const w = await mountAtiv({ lote: 'L-1' }, { editable: false })
        expect(w.find('.inline-edit-pencil').exists()).toBe(false)
        expect(w.findAll('button').some((b) => b.text() === '+ horas')).toBe(false)
        expect(w.findAll('button').some((b) => b.text().startsWith('Excluir'))).toBe(false)
        w.unmount()
    })
})
