import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import GastosResumo from '../GastosResumo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// ── api mock ─────────────────────────────────────────────────────────────────
// The component talks to the backend exclusively through `api` — mock the
// whole module and route GETs by URL. POST/PUT/DELETE default to ok and are
// asserted per test.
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

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const fail = (body: unknown = {}) => ({ ok: false, json: async () => body })

const brl = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)
const todayISO = () => {
    const d = new Date(); d.setHours(0, 0, 0, 0)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ── fixtures ─────────────────────────────────────────────────────────────────
// One species row (gastos 30 / ganhos 100 → saldo +70) with a processo item
// and a species-attached lançamento; standalone atividades: "Feira" groups a
// new-style entry (categoria set, own title) with a legacy entry (categoria
// null, nome doubles as category) → gasto 10 + ganho 40 → saldo +30; and
// "Frete" is a lone negative category (gasto 25 → saldo −25).
const PROCESSO = {
    tipo: 'plantio', alvo_id: 'pl1', especie_id: 'esp1', especie_nome: 'Solanum lycopersicum',
    data: '2026-01-05', rotulo: 'Plantio', total: 30,
    itens: [{ id: 'g1', nome: 'sementes', valor: 30, descricao: null, data_gasto: '2026-01-06' }],
}
const LANC_ESPECIE = {
    id: 'atv-esp-1', tipo: 'ganho', nome: 'venda direta', categoria: null,
    processo_rotulo: 'Colheita', processo_data: '2026-02-01', valor: 100, data_atividade: '2026-02-02',
}
const LANC_FEIRA_NOVA = {
    id: 'atv1', tipo: 'gasto', nome: 'barraca', categoria: 'Feira',
    processo_rotulo: 'Banca norte', processo_data: null, valor: 10, data_atividade: '2026-03-01',
}
const LANC_FEIRA_LEGADA = {
    id: 'atv2', tipo: 'ganho', nome: 'Feira', categoria: null,
    processo_rotulo: null, processo_data: null, valor: 40, data_atividade: null,
}
const LANC_FRETE = {
    id: 'atv3', tipo: 'gasto', nome: 'caminhão', categoria: 'Frete',
    processo_rotulo: null, processo_data: null, valor: 25, data_atividade: null,
}
const RESUMO = {
    total_geral: 65, total_earned: 140, from: null, to: null,
    por_especie: [{
        especie_id: 'esp1', especie_nome: 'Solanum lycopersicum', especie_nome_popular: 'Tomate',
        produto_artesanal_id: null, total: 30, count: 1, earned: 100,
        processos: [PROCESSO], vendas: [], atividades: [LANC_ESPECIE],
    }],
    atividades: [LANC_FEIRA_NOVA, LANC_FEIRA_LEGADA, LANC_FRETE],
}
const ALVOS = [
    { tipo: 'plantio', id: 'pl1', rotulo: 'Plantio', data: '2026-01-05' },
    { tipo: 'colheita', id: 'co1', rotulo: 'Colheita', data: null },
]
const EXCLUIDOS = {
    gastos: [{ id: 'xg1', nome: 'adubo', valor: 12, data_gasto: null, deleted_at: '2026-07-01', alvo_tipo: 'plantio' }],
    atividades: [{ id: 'xa1', tipo: 'ganho', nome: 'encomenda', valor: 55, data_atividade: null, deleted_at: '2026-07-02' }],
}

const Host = defineComponent({
    components: { NMessageProvider, GastosResumo },
    template: '<n-message-provider><gastos-resumo /></n-message-provider>',
})

async function mountResumo(): Promise<{ wrapper: VueWrapper; state: any }> {
    const wrapper = mount(Host, { global: { plugins: [naive] } })
    await flushPromises()
    const state = (wrapper.findComponent(GastosResumo).vm as any).$.setupState
    return { wrapper, state }
}

beforeEach(() => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
        if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
        if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
        return fail({})
    })
    apiMock.post.mockResolvedValue(ok({ id: 'novo' }))
    apiMock.put.mockResolvedValue(ok({}))
    apiMock.delete.mockResolvedValue(ok({}))
})

describe('GastosResumo — lens (contexto de grupo)', () => {
    it('titles the screen per context: Minhas finanças ↔ Nossas Finanças', async () => {
        try {
            // The title is no longer an in-flow h1 — it renders inside the
            // permanently pinned TituloSticky strip (see TituloSticky.vue).
            const pessoal = await mountResumo()
            expect(pessoal.wrapper.find('.titulo-sticky-texto').text()).toBe('Minhas finanças')

            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            const doGrupo = await mountResumo()
            expect(doGrupo.wrapper.find('.titulo-sticky-texto').text()).toBe('Nossas Finanças')
        } finally {
            setGrupoContexto(null)
        }
    })
})

describe('GastosResumo — saldo por linha', () => {
    it('shows saldo (ganhos − gastos) on species and atividade rows, colored by sign', async () => {
        const { wrapper } = await mountResumo()
        const saldos = wrapper.findAll('.especie-saldo strong')
        // 1 species row + 2 atividade categories.
        expect(saldos).toHaveLength(3)
        const byText = saldos.map((s) => ({ text: s.text(), classes: s.classes() }))
        // Species: 100 − 30 = +70 (green).
        expect(byText[0].text).toBe(brl(70))
        expect(byText[0].classes).toContain('val-earn')
        // "Feira" (40 − 10 = +30) and "Frete" (0 − 25 = −25) — order follows
        // financial footprint, so Feira (50) comes before Frete (25).
        expect(byText[1].text).toBe(brl(30))
        expect(byText[1].classes).toContain('val-earn')
        expect(byText[2].text).toBe(brl(-25))
        expect(byText[2].classes).toContain('val-gasto')
    })
})

describe('GastosResumo — agrupamento por categoria', () => {
    it('groups new-style (categoria) and legacy (nome) entries under one atividade', async () => {
        const { state } = await mountResumo()
        const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
        expect(feira).toBeDefined()
        expect(feira.entries).toHaveLength(2)
        expect(feira.gasto).toBe(10)
        expect(feira.ganho).toBe(40)
        // The entry keeps its own title and processo label.
        const nova = feira.entries.find((e: any) => e.id === 'atv1')
        expect(nova.nome).toBe('barraca')
        expect(nova.processo_rotulo).toBe('Banca norte')
    })
})

describe('GastosResumo — "+ Atividade" cria só a categoria', () => {
    it('adds a pending zero-total category that renders as a row', async () => {
        const { wrapper, state } = await mountResumo()
        state.abrirNovaAtividade()
        state.novaAtividadeNome = 'Transporte'
        state.criarAtividade()
        await nextTick()
        const nova = state.atividadeCategorias.find((c: any) => c.nome === 'Transporte')
        expect(nova).toEqual({ nome: 'Transporte', gasto: 0, ganho: 0, entries: [], imagens: [] })
        expect(wrapper.text()).toContain('Transporte')
        // No lançamento was POSTed — the category is client-side until the
        // first gasto/ganho is saved.
        expect(apiMock.post).not.toHaveBeenCalled()
    })

    it('does not duplicate an existing category (case-insensitive)', async () => {
        const { state } = await mountResumo()
        state.abrirNovaAtividade()
        state.novaAtividadeNome = 'FEIRA'
        state.criarAtividade()
        await nextTick()
        const feiras = state.atividadeCategorias.filter((c: any) => c.nome.toLowerCase() === 'feira')
        expect(feiras).toHaveLength(1)
    })
})

describe('GastosResumo — Novo gasto / Novo ganho', () => {
    it('gasto linked to an existing processo POSTs a real gasto row on it', async () => {
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises() // alvos load
        expect(state.alvoOptions.map((o: any) => o.value)).toContain('plantio:pl1')
        state.lancForm.alvo = 'plantio:pl1'
        state.lancForm.titulo = 'adubo'
        state.lancForm.valor = 15
        await state.salvarLancamento()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/plantios/pl1/gastos', {
            nome: 'adubo', valor: 15, data_gasto: todayISO(),
        })
        expect(state.showNovoGasto).toBe(false)
    })

    it('ganho linked to a processo POSTs a lançamento carrying the FK', async () => {
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'ganho')
        await flushPromises()
        state.lancForm.alvo = 'colheita:co1'
        state.lancForm.titulo = 'venda na feira'
        state.lancForm.valor = 80
        await state.salvarLancamento()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades', expect.objectContaining({
            tipo: 'ganho', nome: 'venda na feira', valor: 80,
            especie_id: 'esp1', colheita_id: 'co1',
        }))
    })

    it('a typed-new alvo first creates a processamento, then attaches the gasto to it', async () => {
        const { state } = await mountResumo()
        apiMock.post.mockImplementation(async (url: string) =>
            url === '/auth/gastos/alvos/processamentos' ? ok({ tipo: 'processamento', id: 'proc-novo', rotulo: 'Processamento (Secagem)', data: null }) : ok({ id: 'novo' }),
        )
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises()
        state.lancForm.alvo = 'Secagem' // typed tag, not an existing option
        state.lancForm.titulo = 'lenha'
        state.lancForm.valor = 5
        await state.salvarLancamento()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/alvos/processamentos', {
            titulo: 'Secagem', especie_id: 'esp1', produto_artesanal_id: null,
        })
        expect(apiMock.post).toHaveBeenCalledWith('/auth/processamentos/proc-novo/gastos', {
            nome: 'lenha', valor: 5, data_gasto: todayISO(),
        })
    })

    it('atividade context POSTs categoria + processo_rotulo with the own title', async () => {
        const { state } = await mountResumo()
        const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
        state.abrirLancamentoCategoria(feira, 'ganho')
        // Existing sub-labels of the category feed the dropdown.
        expect(state.alvoOptions.map((o: any) => o.value)).toEqual(['Banca norte'])
        state.lancForm.alvo = 'Banca sul' // typed new label
        state.lancForm.titulo = 'venda de doces'
        state.lancForm.valor = 22
        await state.salvarLancamento()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades', {
            tipo: 'ganho', nome: 'venda de doces', categoria: 'Feira',
            processo_rotulo: 'Banca sul', valor: 22, data_atividade: todayISO(),
        })
    })
})

describe('GastosResumo — editar', () => {
    it('editing a lançamento PUTs tipo/nome/valor/data', async () => {
        const { state } = await mountResumo()
        state.abrirEditarAtividade(LANC_FEIRA_NOVA)
        state.atividadeForm.valor = 12
        await state.salvarAtividade()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/gastos/atividades/atv1', {
            tipo: 'gasto', nome: 'barraca', valor: 12, data_atividade: '2026-03-01',
        })
    })

    it('editing a processo gasto item PUTs to its per-target endpoint', async () => {
        const { state } = await mountResumo()
        state.abrirEditarGasto(PROCESSO, PROCESSO.itens[0])
        state.gastoForm.nome = 'sementes crioulas'
        await state.salvarGasto()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/plantios/pl1/gastos/g1', {
            nome: 'sementes crioulas', valor: 30, descricao: null, data_gasto: '2026-01-06',
        })
    })

    it('renaming an atividade touches categoria on new entries and nome on legacy ones', async () => {
        const { state } = await mountResumo()
        const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
        state.abrirRenomearCategoria(feira)
        state.renomearForm.nome = 'Feira do bairro'
        await state.salvarRenomearCategoria()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/gastos/atividades/atv1', { categoria: 'Feira do bairro' })
        expect(apiMock.put).toHaveBeenCalledWith('/auth/gastos/atividades/atv2', { nome: 'Feira do bairro' })
    })
})

describe('GastosResumo — remover e recuperar', () => {
    it('removing a lançamento DELETEs it and reloads the resumo', async () => {
        const { state } = await mountResumo()
        const getCalls = apiMock.get.mock.calls.length
        state.abrirConfirmRemover('atv1')
        await state.confirmarRemover()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/gastos/atividades/atv1')
        expect(apiMock.get.mock.calls.length).toBeGreaterThan(getCalls)
    })

    it('removing a processo gasto item DELETEs on its per-target endpoint', async () => {
        const { state } = await mountResumo()
        state.abrirConfirmRemoverGasto(PROCESSO, PROCESSO.itens[0])
        await state.confirmarRemover()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/plantios/pl1/gastos/g1')
    })

    it('removing an atividade DELETEs every lançamento in it', async () => {
        const { state } = await mountResumo()
        const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
        state.abrirConfirmRemoverCategoria(feira)
        await state.confirmarRemover()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/gastos/atividades/atv1')
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/gastos/atividades/atv2')
    })

    it('a failed DELETE keeps the confirm dialog open (returns false)', async () => {
        const { state } = await mountResumo()
        apiMock.delete.mockResolvedValueOnce(fail({}))
        state.abrirConfirmRemover('atv1')
        const result = await state.confirmarRemover()
        expect(result).toBe(false)
        expect(state.showConfirmRemover).toBe(true)
    })

    it('"ver excluídos" lists the trash and restore POSTs + prunes the list', async () => {
        const { state } = await mountResumo()
        await state.abrirExcluidos()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/gastos/excluidos')
        expect(state.excluidos.gastos).toHaveLength(1)
        await state.restaurar('gasto', 'xg1')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/xg1/restore')
        expect(state.excluidos.gastos).toHaveLength(0)
        await state.restaurar('atividade', 'xa1')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades/xa1/restore')
        expect(state.excluidos.atividades).toHaveLength(0)
    })
})
