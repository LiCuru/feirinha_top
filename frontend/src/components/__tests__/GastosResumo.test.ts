import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider } from 'naive-ui'
import { createPinia } from 'pinia'
import GastosResumo from '../GastosResumo.vue'
import FinancasFrete from '../financas/FinancasFrete.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// Router mínimo: o componente usa useRouter() para levar ao perfil público do
// entregador (/u/:slug) e lê em useRoute() qual face mostrar — /gastos é o
// ledger, /minhas-financas (só sob a lente) é a parte do membro; as duas são
// sub-abas de MinhasPlantas. Memory history — nada de URL real no jsdom.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/gastos', name: 'gastos', component: { template: '<div />' } },
        { path: '/minhas-financas', name: 'minhas-financas', component: { template: '<div />' } },
        { path: '/u/:slug', name: 'user-profile', component: { template: '<div />' } },
        { path: '/atividades/:atividadeId', name: 'atividade-detail', component: { template: '<div />' } },
        // Venda clicável (2026-10-17): abre o pedido em Vendas pelo deep link ?venda=.
        { path: '/mercado', name: 'mercado', component: { template: '<div />' } },
    ],
})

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
// O que GET /auth/grupos/:id/minhas-permissoes devolve para quem gerencia o
// grupo — as suítes de lente assumem esse papel (vê e edita Nossas finanças).
const PERMISSOES_GESTOR = { can_manage: true, is_creator: true, permissoes: [] }
const fail = (body: unknown = {}) => ({ ok: false, json: async () => body })

const brl = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)
const todayISO = () => {
    const d = new Date(); d.setHours(0, 0, 0, 0)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ── fixtures ─────────────────────────────────────────────────────────────────
// One species row (gastos 30 / ganhos 100 → saldo +70, totals come from the
// row fields) with a species-attached lançamento (D75: no "processos" — gastos
// never hang on a production); standalone atividades: "Feira" groups a
// new-style entry (categoria set, own title) with a legacy entry (categoria
// null, nome doubles as category) → gasto 10 + ganho 40 → saldo +30; and
// "Frete" is a lone negative category (gasto 25 → saldo −25).
const LANC_ESPECIE = {
    id: 'atv-esp-1', tipo: 'ganho', nome: 'venda direta', categoria: null,
    processo_rotulo: 'Produção', processo_data: '2026-02-01', valor: 100, data_atividade: '2026-02-02',
}
const LANC_FEIRA_NOVA = {
    id: 'atv1', tipo: 'gasto', nome: 'barraca', categoria: 'Feira', atividade_avulsa_id: 'av-feira',
    processo_rotulo: 'Banca norte', processo_data: null, valor: 10, data_atividade: '2026-03-01',
}
const LANC_FEIRA_LEGADA = {
    id: 'atv2', tipo: 'ganho', nome: 'Feira', categoria: null, atividade_avulsa_id: null,
    processo_rotulo: null, processo_data: null, valor: 40, data_atividade: null,
}
const LANC_FRETE = {
    id: 'atv3', tipo: 'gasto', nome: 'caminhão', categoria: 'Frete', atividade_avulsa_id: 'av-frete',
    processo_rotulo: null, processo_data: null, valor: 25, data_atividade: null,
}
// As categorias como ENTIDADES (atividade_avulsa) — o resumo devolve mesmo as
// vazias; os lançamentos acima apontam para elas por atividade_avulsa_id.
const AVULSAS = [
    { id: 'av-feira', nome: 'Feira', imagens: [] },
    { id: 'av-frete', nome: 'Frete', imagens: [] },
]
// Venda com as compras discriminadas — uma linha por compra no drawer,
// mesmo idioma da face "minhas" da lente de grupo.
const VENDA_PRODUTO = {
    produto_id: 'pv1', titulo: 'Tomate fresco', unidades: 3, receita: 60,
    // `status` (2026-10-17): separado = pago e ainda não entregue → a linha marca a etapa.
    compras: [{ compra_id: 'e1111111-0000-0000-0000-000000000000', data: '2026-08-03T12:00:00.000Z', quantidade: 3, receita: 60, status: 'separado', cliente: 'Dona Cida' }],
}
const RESUMO = {
    total_geral: 65, total_earned: 140, from: null, to: null,
    por_especie: [{
        // 2026-11-05 (D85): a linha de espécie saiu — a linha base é um produto artesanal.
        especie_nome_popular: 'Tomate',
        produto_artesanal_id: 'pa-tomate', total: 30, count: 1, earned: 100,
        vendas: [VENDA_PRODUTO], atividades: [LANC_ESPECIE],
        // Donos da linha (só a lente mostra): uma pessoa com conta e foto, e
        // uma sem conta — vira iniciais.
        responsaveis: [
            { id: 'gp-joana', nome: 'Joana Produtora', sem_conta: false, usuario: { id: 'u-joana', username_slug: 'joana', nome: 'Joana Produtora', avatar_url: 'https://cdn/joana.jpg' } },
            { id: 'gp-cida', nome: 'Dona Cida', sem_conta: true, usuario: null },
        ],
    }],
    atividades: [LANC_FEIRA_NOVA, LANC_FEIRA_LEGADA, LANC_FRETE],
    atividades_avulsas: AVULSAS,
}
const ALVOS = [
    { tipo: 'atividade', atividade_tipo: 'producao', id: 'pl1', rotulo: 'Produção', data: '2026-01-05T12:00:00.000Z' },
    { tipo: 'atividade', atividade_tipo: 'producao', id: 'co1', rotulo: 'Produção', data: null },
]
const EXCLUIDOS = {
    atividades: [{ id: 'xa1', tipo: 'ganho', nome: 'encomenda', valor: 55, data_atividade: null, deleted_at: '2026-07-02' }],
}

const Host = defineComponent({
    components: { NMessageProvider, GastosResumo },
    template: '<n-message-provider><gastos-resumo /></n-message-provider>',
})

async function mountResumo(): Promise<{ wrapper: VueWrapper; state: any }> {
    // Pinia: o cabeçalho de dono dos cards lê o usuário logado na lente pessoal.
    const wrapper = mount(Host, { global: { plugins: [createPinia(), naive, router] } })
    await flushPromises()
    const state = (wrapper.findComponent(GastosResumo).vm as any).$.setupState
    return { wrapper, state }
}

const MINHA_PARTE_VAZIA = {
    produtos: [], totais: { vendido: 0, quinhao: 0, grupo: 0, gastos: 0, saldo: 0 },
    gastos_sobrepostos: false,
    entregas: [], totais_entregas: { recebido: 0, a_receber: 0 },
}

beforeEach(() => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => {
        // Lente de grupo: o store de permissões consulta isto ao trocar de lente;
        // sem resposta ele falha fechado e a tela vira somente-leitura.
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
        // minha-parte ANTES do resumo: o prefixo '/auth/gastos/resumo' também
        // casa com '/auth/gastos/resumo-minha-parte'.
        if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
        if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
        if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
        if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
        return fail({})
    })
    apiMock.post.mockResolvedValue(ok({ id: 'novo' }))
    apiMock.put.mockResolvedValue(ok({}))
    apiMock.delete.mockResolvedValue(ok({}))
    // Alvo do Teleport do menu inferior — recriado por teste para as barras
    // teleportadas de montagens anteriores não vazarem entre asserções.
    document.getElementById('app-bottom-slot')?.remove()
    const slot = document.createElement('div')
    slot.id = 'app-bottom-slot'
    document.body.appendChild(slot)
})

// Cada teste começa no ledger (/gastos) — a face "Minhas finanças" da lente
// é a rota /minhas-financas, que os testes abrem de propósito.
beforeEach(async () => {
    await router.push({ name: 'gastos' })
})

describe('GastosResumo — lens (contexto de grupo)', () => {
    it('titles the screen per context: Minhas finanças ↔ Finanças do grupo', async () => {
        try {
            // The title is no longer an in-flow h1 — it renders inside the
            // permanently pinned TituloSticky strip (see TituloSticky.vue).
            const pessoal = await mountResumo()
            expect(pessoal.wrapper.find('.titulo-sticky-texto').text()).toBe('Minhas finanças')

            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            const doGrupo = await mountResumo()
            expect(doGrupo.wrapper.find('.titulo-sticky-texto').text()).toBe('Finanças do grupo')
        } finally {
            setGrupoContexto(null)
        }
    })
})

// D107 (2026-11-27): a prestação de contas voltou, agora com o site mantido
// pela mensalidade. Quem consulta vê o aviso; a gestora e os outros grupos, não.
describe('GastosResumo — aviso da prestação de contas', () => {
    const PERMISSOES_CONSULTA = { can_manage: false, is_creator: false, consulta: true, permissoes: [{ funcionalidade: 'financeiro', acesso: 'consultar' }] }
    function comPermissoes(permissoes: unknown) {
        apiMock.get.mockImplementation(async (u: string) => {
            if (u.includes('/minhas-permissoes')) return ok(permissoes)
            if (u.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (u.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
            if (u.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            return fail({})
        })
    }

    it('em consulta: mostra o aviso, sem botão de doação, sem horas e sem pedir as pessoas do grupo', async () => {
        try {
            comPermissoes(PERMISSOES_CONSULTA)
            setGrupoContexto({ id: 'plat', nome: 'Feirinha Top', consulta: true })
            const { wrapper } = await mountResumo()
            const aviso = wrapper.find('[data-test="prestacao-aviso"]')
            expect(aviso.exists()).toBe(true)
            expect(aviso.text()).toContain('Prestação de contas')
            expect(aviso.text()).toContain('mensalidade de quem vende')
            expect(wrapper.find('[data-test="doacao-link"]').exists()).toBe(false)
            // D89 (2026-11-09): na prestação de contas não há horas — nem gráfico, nem pedido ao servidor.
            expect(wrapper.find('[data-test="horas-barras"]').exists()).toBe(false)
            expect(apiMock.get.mock.calls.some((c: unknown[]) => String(c[0]).includes('/gastos/horas'))).toBe(false)
            expect(apiMock.get.mock.calls.some((c: unknown[]) => String(c[0]).includes('/pessoas'))).toBe(false)
            // 2026-11-29: quem consulta de fora não vê "+ gasto" / "+ venda" em card nenhum.
            expect(wrapper.find('[data-test="atv-add-row"]').exists()).toBe(false)
            expect(wrapper.text()).not.toContain('+ gasto')
            expect(wrapper.text()).not.toContain('+ venda')
            // … nem o "i" do histórico do card.
            expect(wrapper.findComponent({ name: 'CardHistoricoBotao' }).exists()).toBe(false)
        } finally {
            setGrupoContexto(null)
        }
    })

    it('quem tem acesso a finanças no grupo não vê o aviso', async () => {
        try {
            comPermissoes({ can_manage: true, is_creator: true, permissoes: [{ funcionalidade: 'financeiro', acesso: 'gerenciar' }] })
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            const { wrapper } = await mountResumo()
            expect(wrapper.find('[data-test="prestacao-aviso"]').exists()).toBe(false)
        } finally {
            setGrupoContexto(null)
        }
    })

    it('na lente pessoal nunca aparece', async () => {
        comPermissoes(PERMISSOES_CONSULTA)
        const { wrapper } = await mountResumo()
        expect(wrapper.find('[data-test="prestacao-aviso"]').exists()).toBe(false)
    })
})

describe('GastosResumo — navegação da lista', () => {
    it('mostra as ações sem abrir detalhes e mantém o gráfico recolhível', async () => {
        const { wrapper, state } = await mountResumo()
        const card = wrapper.get('[data-test="card-produto"]')
        expect(card.find('.especie-processos').exists()).toBe(false)
        const acoes = card.get('[data-test="atv-add-row"]')
        expect(acoes.findAll('button').map(b => b.text())).toEqual(['+ gasto', '+ horas', '+ venda'])
        const grafico = wrapper.get('.hdb-alternar')
        expect(grafico.attributes('aria-expanded')).toBe('false')
        await grafico.trigger('click')
        expect(grafico.attributes('aria-expanded')).toBe('true')
        await acoes.get('[data-test="btn-horas"]').trigger('click')
        expect(state.showHoras).toBe(true)
        expect(state.horasForm.produtoArtesanalId).toBe('pa-tomate')
        wrapper.unmount()
    })

    it('uma resposta atrasada não substitui os totais do período mais recente', async () => {
        const { wrapper, state } = await mountResumo()
        let entregar!: (r: ReturnType<typeof ok>) => void
        const anterior = new Promise<ReturnType<typeof ok>>(resolve => { entregar = resolve })
        apiMock.get.mockImplementation((url: string) => {
            if (url.startsWith('/auth/gastos/resumo?')) return anterior
            if (url === '/auth/gastos/resumo') return ok({ ...RESUMO, total_earned: 200 })
            return ok([])
        })
        state.applyPreset(7)
        state.applyPreset('all')
        await flushPromises()
        entregar(ok(RESUMO))
        await flushPromises()
        expect(wrapper.get('.resumo-total').text()).toContain(brl(200))
        expect(wrapper.get('.resumo-total').text()).toContain('Todo o período')
        wrapper.unmount()
    })

    it('oferece nova tentativa se a carga falhar, sem exibir o saldo anterior', async () => {
        const { wrapper, state } = await mountResumo()
        apiMock.get.mockResolvedValueOnce(fail())
        state.applyPreset('all')
        await flushPromises()
        expect(wrapper.find('.resumo-total').exists()).toBe(false)
        await wrapper.get('.n-alert button').trigger('click')
        await flushPromises()
        expect(wrapper.get('.resumo-total').text()).toContain(brl(75))
        wrapper.unmount()
    })
})

describe('GastosResumo — rankear pelo valor da hora', () => {
    it('ordena por R$/h (desc, depois asc no re-clique) com as linhas sem horas por último', async () => {
        const base = RESUMO.por_especie[0]!
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({
                ...RESUMO,
                por_especie: [
                    base, // Tomate — sem horas registradas → sem R$/h
                    { ...base, produto_artesanal_id: 'pa-2', especie_nome_popular: 'Pimenta', horas: 2, valor_hora: 35 },
                    { ...base, produto_artesanal_id: 'pa-3', especie_nome_popular: 'Hortelã', horas: 1, valor_hora: 80 },
                ],
            })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            return fail({})
        })
        const { wrapper, state } = await mountResumo()
        const botao = wrapper.findAll('button').find((b) => b.text().startsWith('Valor da hora'))!
        await botao.trigger('click')
        // Desc: maior R$/h primeiro; sem horas (Tomate + avulsas) vão pro fim,
        // desempatadas pela movimentação (footprint) como nos outros rankings.
        expect(state.linhasOrdenadas.map((l: any) => l.nome))
            .toEqual(['Hortelã', 'Pimenta', 'Tomate', 'Feira', 'Frete'])
        expect(botao.text()).toContain('↓')
        await botao.trigger('click')
        // Asc inverte só quem tem R$/h — as linhas sem horas continuam no fim.
        expect(state.linhasOrdenadas.map((l: any) => l.nome))
            .toEqual(['Pimenta', 'Hortelã', 'Tomate', 'Feira', 'Frete'])
        expect(botao.text()).toContain('↑')
        wrapper.unmount()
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
        expect(byText[0]!.text).toBe(brl(70))
        expect(byText[0]!.classes).toContain('val-earn')
        // "Feira" (40 − 10 = +30) and "Frete" (0 − 25 = −25) — order follows
        // financial footprint, so Feira (50) comes before Frete (25).
        expect(byText[1]!.text).toBe(brl(30))
        expect(byText[1]!.classes).toContain('val-earn')
        expect(byText[2]!.text).toBe(brl(-25))
        expect(byText[2]!.classes).toContain('val-gasto')
    })

    it('caps every row amount with its label, not just the saldo', async () => {
        const { wrapper } = await mountResumo()
        // 1 species row + 2 atividade categories, three capped columns each.
        const rows = wrapper.findAll('.especie-totais')
        expect(rows).toHaveLength(3)
        for (const row of rows) {
            expect(row.findAll('.totais-cap').map((c) => c.text()))
                .toEqual(['Gastos', 'Saldo', 'Ganhos'])
        }
        // Same reading order as the period totals at the top of the view.
        const first = rows[0]!.findAll('.totais-col')
        expect(first[0]!.find('.val-gasto').text()).toBe(brl(30))
        expect(first[1]!.find('strong').text()).toBe(brl(70))
        expect(first[2]!.find('.val-earn').text()).toBe(brl(100))
    })
})

describe('GastosResumo — barras rotuladas', () => {
    it('labels each bar and keeps one track per label', async () => {
        const { wrapper } = await mountResumo()
        // 1 species row + 2 atividade categories.
        const blocos = wrapper.findAll('.especie-bars')
        expect(blocos).toHaveLength(3)

        for (const bloco of blocos) {
            const linhas = bloco.findAll('.bar-linha')
            expect(linhas).toHaveLength(3)
            // Reading order matches the totals row underneath: gasto, saldo, ganho.
            expect(linhas.map((l) => l.find('.bar-rotulo').text()))
                .toEqual(['Gasto', 'Saldo', 'Ganho'])
            // The label sits beside its own track, not adrift from it — this is
            // what lets the fixed-width label column align every bar.
            for (const linha of linhas) {
                expect(linha.findAll('.bar-track')).toHaveLength(1)
            }
        }
    })

    it('still drives each track from its own value', async () => {
        const { wrapper } = await mountResumo()
        const primeiro = wrapper.findAll('.especie-bars')[0]!
        const fills = primeiro.findAll('.bar-fill')
        expect(fills).toHaveLength(3)
        // Species row is gasto 30 / saldo +70 / ganho 100, so the gasto bar is
        // the short one and the ganho bar is full width.
        expect(fills[0]!.classes()).toContain('bar-gasto')
        expect(fills[1]!.classes()).toContain('bar-earn')  // saldo positive
        expect(fills[2]!.classes()).toContain('bar-earn')
    })
})

describe('GastosResumo — totais do período (cabeçalho)', () => {
    it('puts the period saldo between gastos and ganhos', async () => {
        const { wrapper } = await mountResumo()
        const cols = wrapper.findAll('.resumo-total .resumo-col')
        expect(cols).toHaveLength(3)

        // Reading order matters: it mirrors the gasto · saldo · ganho order of
        // every row below, so the header and the list scan the same way.
        expect(cols.map((c) => c.find('.resumo-cap').text())).toEqual(['Gastos', 'Saldo', 'Ganhos'])

        expect(cols[0]!.find('strong').text()).toBe(brl(65))
        expect(cols[2]!.find('strong').text()).toBe(brl(140))
        // 140 − 65 = +75, green because it's in the black.
        expect(cols[1]!.find('strong').text()).toBe(brl(75))
        expect(cols[1]!.find('strong').classes()).toContain('val-earn')
    })

    it('turns the saldo red when the period is in the red', async () => {
        apiMock.get.mockImplementation(async (url: string) => {
        // Lente de grupo: o store de permissões consulta isto ao trocar de lente;
        // sem resposta ele falha fechado e a tela vira somente-leitura.
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, total_geral: 200, total_earned: 140 })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
        const { wrapper } = await mountResumo()
        const saldo = wrapper.findAll('.resumo-total .resumo-col')[1]!.find('strong')
        expect(saldo.text()).toBe(brl(-60))
        expect(saldo.classes()).toContain('val-gasto')
    })

    it('states the period once instead of suffixing all three captions', async () => {
        const { wrapper, state } = await mountResumo()
        // Abre nos últimos 30 dias (default) — o qualificador já está lá,
        // numa linha própria centrada acima das três colunas.
        expect(wrapper.find('.resumo-periodo').text()).toBe(new Date(state.fromDate).toLocaleDateString('pt-BR') + ' – ' + new Date(state.toDate).toLocaleDateString('pt-BR'))
        const caps = wrapper.findAll('.resumo-total .resumo-cap').map((c) => c.text())
        expect(caps).toEqual(['Gastos', 'Saldo', 'Ganhos'])

        // "Tudo" — sem filtro de período, sem qualificador.
        state.applyPreset('all')
        await flushPromises()
        expect(wrapper.find('.resumo-periodo').exists()).toBe(false)
    })
})

describe('GastosResumo — lente de grupo: menu inferior + minha parte', () => {
    const MINHA_PARTE = {
        // O anúncio vendido é o da linha do ledger (pv1, "Tomate fresco"): desde
        // 2026-10-17 a venda entra no card do produto, não num card à parte.
        produtos: [{
            post_id: 'pv1', titulo: 'Tomate fresco', unidades: 2,
            vendido: 40, quinhao: 34, parte_grupo: 6, gastos_producao: 12, saldo: 22,
            imagens: ['https://x/queijo.jpg'],
            compras: [{
                compra_id: 'd1111111-0000-0000-0000-000000000000', data: '2026-08-09T12:00:00.000Z',
                quantidade: 2, vendido: 40, quinhao: 34, parte_grupo: 6, status: 'pago',
            }],
        }],
        totais: { vendido: 40, quinhao: 34, grupo: 6, gastos: 12, saldo: 22 },
        gastos_sobrepostos: false,
        entregas: [
            { compra_id: 'd2222222-0000-0000-0000-000000000000', data: '2026-08-08T12:00:00.000Z', valor: 5, pago: true },
            { compra_id: 'd3333333-0000-0000-0000-000000000000', data: '2026-08-07T12:00:00.000Z', valor: 7, pago: false },
        ],
        totais_entregas: { recebido: 5, a_receber: 7 },
    }
    const mockMinhaParte = () => {
        apiMock.get.mockImplementation(async (url: string) => {
        // Lente de grupo: o store de permissões consulta isto ao trocar de lente;
        // sem resposta ele falha fechado e a tela vira somente-leitura.
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE)
            if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    }
    // Montagens anteriores re-teleportam a barra delas para o slot novo quando
    // a lente muda — lê só a barra mais recente (a desta montagem).
    const barra = () => {
        const todas = document.querySelectorAll('#app-bottom-slot .bottom-action-bar')
        return todas[todas.length - 1] ?? null
    }

    // 2026-12-23 (pedido dela): não se cadastra mais produção solta. O botão
    // "+ adicionar produção" e o modal saíram; a produção nasce pelo
    // "+ produção" do card de um produto já cadastrado, na aba Produção.
    it('personal lens: there is no "+ adicionar produção" bar any more', async () => {
        const { state } = await mountResumo()
        expect(barra()).toBeNull()
        expect(document.body.textContent).not.toContain('+ adicionar produção')
        expect(state.showNovaAtividade).toBeUndefined()
    })

    it('grupo lens: no add-production bar either (the Nossas/Minhas toggle is a top sub-tab)', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            await mountResumo()
            expect(barra()).toBeNull()
        } finally {
            setGrupoContexto(null)
        }
    }, 30000)

    // Visões de Finanças do grupo (2026-10-13): Produção / Comissão / Frete.
    it('grupo lens: the Produção/Comissão/Frete chips switch the view; Comissão fetches the group share', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            const COMISSAO = {
                produtos: [{ post_id: 'p1', titulo: 'Couve da Joana', unidades: 1, vendido: 20, parte_grupo: 2, quinhao: 18, imagens: [], compras: [] }],
                pessoas: [{ chave: 'pessoa:j', nome: 'Joana Produtora', vendido: 20, parte_grupo: 2, quinhao: 18, compras: 1 }],
                totais: { vendido: 20, grupo: 2, quinhoes: 18, compras: 1, sem_divisao: 0 },
            }
            apiMock.get.mockImplementation(async (url: string) => {
                if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
                if (url.startsWith('/auth/gastos/resumo-comissao')) return ok(COMISSAO)
                if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
                if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO)
                if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
                if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
                return fail({})
            })
            const { wrapper } = await mountResumo()
            const fichas = () => wrapper.findAll('.visao-linha button')
            expect(fichas().map((f) => f.text())).toEqual(['Produção', 'Comissão', 'Frete'])
            // Produção: o ledger de sempre, sem o card de frete (ele tem visão própria).
            expect(wrapper.find('.resumo-total').exists()).toBe(true)
            expect(wrapper.find('.frete-card').exists()).toBe(false)

            await fichas()[1]!.trigger('click')
            await flushPromises()
            expect(apiMock.get).toHaveBeenCalledWith(expect.stringMatching(/^\/auth\/gastos\/resumo-comissao\?from=/))
            expect(wrapper.findAll('.resumo-total .resumo-cap').map((c) => c.text())).toEqual(['Vendido', 'Para o grupo', 'Quinhões'])
            expect(wrapper.text()).toContain('Joana Produtora')
            expect(wrapper.text()).toContain('Couve da Joana')

            await fichas()[2]!.trigger('click')
            await flushPromises()
            // Sem frete no resumo da fixture: estado vazio da visão, sem o ledger.
            expect(wrapper.find('.resumo-total').exists()).toBe(false)
            expect(wrapper.text()).toContain('Nenhum frete neste período.')
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    it('every card carries its owner(s) on top: the person(s) under the lens (photo or initials), the grupo when none, you on the personal lens', async () => {
        // Lente pessoal: você em todo card (sem usuário carregado no teste → "Você").
        const pessoal = await mountResumo()
        const meus = pessoal.wrapper.findAll('[data-test="donos-linha"]')
        expect(meus.length).toBeGreaterThan(0)
        expect(meus.every((d) => d.text().includes('Você'))).toBe(true)
        pessoal.wrapper.unmount()
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            const { wrapper } = await mountResumo()
            const todos = wrapper.findAll('[data-test="donos-linha"]')
            // A categoria "Feira" não tem dono definido: o card é do grupo.
            expect(todos.some((d) => d.text().includes('Associação Teste'))).toBe(true)
            const donos = todos[0]!
            const avatares = donos.findAll('.pessoa-avatar')
            expect(avatares.map((a) => a.attributes('title'))).toEqual(['Joana Produtora', 'Dona Cida'])
            expect(avatares[0]!.find('img').attributes('src')).toBe('https://cdn/joana.jpg')
            expect(avatares[0]!.element.tagName).toBe('A')
            expect(avatares[0]!.text()).toContain('Joana Produtora')
            expect(avatares[1]!.find('.n-avatar').text()).toBe('DC')
            expect(avatares[1]!.text()).toContain('Dona Cida')
            expect(avatares[1]!.element.tagName).toBe('SPAN')
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    // Comprovante (2026-10-13): sob a lente, cada gasto diz se tem foto; o
    // resumo conta os que não têm e "ver só esses" lista só eles.
    it('grupo lens: marks each gasto without a receipt, counts them, and can list only those', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            const { wrapper } = await mountResumo()
            const resumo = wrapper.find('[data-test="sem-comprovante-resumo"]')
            expect(resumo.exists()).toBe(true)
            // atv1 barraca (10) + atv3 caminhão (25): 2 gastos sem foto, R$ 35.
            expect(resumo.text()).toContain('2 gastos sem comprovante')
            expect(resumo.text()).toContain(brl(35))
            // Os itens vivem em gavetas fechadas (Detalhes → processo): abre todas.
            for (const h of wrapper.findAll('.especie-processos-wrap > .n-collapse-item > .n-collapse-item__header .n-collapse-item__header-main')) await h.trigger('click')
            await flushPromises()
            for (const h of wrapper.findAll('.especie-processos .n-collapse-item__header-main')) await h.trigger('click')
            await flushPromises()
            const marcas = wrapper.findAll('[data-test="comprovante"]')
            expect(marcas.length).toBeGreaterThan(0)
            expect(marcas.some((m) => m.text().includes('sem comprovante'))).toBe(true)

            await wrapper.find('[data-test="sem-comprovante-toggle"]').trigger('click')
            await flushPromises()
            const lista = wrapper.find('[data-test="sem-comprovante-lista"]')
            expect(lista.exists()).toBe(true)
            expect(lista.findAll('.comissao-linha')).toHaveLength(2)
            expect(lista.text()).toContain('barraca')
            expect(wrapper.find('.ordenar-linha').exists()).toBe(false)
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    // 2026-10-16: com "ver só esses" ligado, um período em que todos têm
    // comprovante apagava o botão "ver tudo" — e os cards não voltavam mais.
    it('grupo lens: "ver tudo" stays reachable when the new period has no missing receipts', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            const { wrapper } = await mountResumo()
            await wrapper.find('[data-test="sem-comprovante-toggle"]').trigger('click')
            await flushPromises()
            expect(wrapper.find('[data-test="sem-comprovante-lista"]').exists()).toBe(true)
            // Novo período: nenhum lançamento de gasto sem foto.
            const comFoto = {
                ...RESUMO,
                por_especie: [{ ...RESUMO.por_especie[0], atividades: [LANC_ESPECIE] }],
                atividades: [LANC_FEIRA_LEGADA],
            }
            apiMock.get.mockImplementation(async (url: string) => {
                if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
                if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
                if (url.startsWith('/auth/gastos/resumo')) return ok(comFoto)
                if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
                return fail({})
            })
            await wrapper.findAll('.filtro-presets button').find((b) => b.text() === '7 dias')!.trigger('click')
            await flushPromises()
            const lista = wrapper.find('[data-test="sem-comprovante-lista"]')
            expect(lista.exists()).toBe(true)
            expect(lista.text()).toContain('Nenhum gasto sem comprovante')
            const toggle = wrapper.find('[data-test="sem-comprovante-toggle"]')
            expect(toggle.exists()).toBe(true)
            expect(toggle.text()).toBe('ver tudo')
            await toggle.trigger('click')
            await flushPromises()
            expect(wrapper.find('[data-test="sem-comprovante-lista"]').exists()).toBe(false)
            expect(wrapper.find('.ordenar-linha').exists()).toBe(true)
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    // 2026-10-24: a lente pessoal também anexa comprovante ("+ comprovante" abre
    // a edição), mas o aviso "⚠ sem comprovante" e o resumo seguem só do grupo.
    it('personal lens: no "sem comprovante" warning or summary — that check belongs to the grupo ledger', async () => {
        const { wrapper } = await mountResumo()
        expect(wrapper.find('[data-test="sem-comprovante-resumo"]').exists()).toBe(false)
        expect(wrapper.text()).not.toContain('sem comprovante')
    })

    it('personal lens: "+ comprovante" on a gasto opens its edit modal, where the photo is attached', async () => {
        const { wrapper, state } = await mountResumo()
        for (const h of wrapper.findAll('.especie-processos-wrap > .n-collapse-item > .n-collapse-item__header .n-collapse-item__header-main')) await h.trigger('click')
        await flushPromises()
        for (const h of wrapper.findAll('.especie-processos .n-collapse-item__header-main')) await h.trigger('click')
        await flushPromises()
        const botoes = wrapper.findAll('[data-test="comprovante-adicionar"]')
        expect(botoes.length).toBeGreaterThan(0)
        await botoes[0]!.trigger('click')
        expect(state.showGastoModal || state.showAtividadeModal).toBe(true)
    })

    // 2026-10-14: a face "Minhas finanças" tem o ledger próprio (dono = eu).
    // 2026-12-23: sem a barra "+ adicionar produção" (cadastro de produção solta saiu).
    it('grupo lens: the Minhas finanças face (/minhas-financas) has no add-production bar', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            mockMinhaParte()
            await mountResumo()
            await router.push({ name: 'minhas-financas' })
            await flushPromises()
            expect(barra()).toBeNull()
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    it('switching to Minhas finanças (route /minhas-financas) fetches the member slice and renders it', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            mockMinhaParte()
            const { wrapper } = await mountResumo()

            await router.push({ name: 'minhas-financas' })
            await flushPromises()

            // Default de 30 dias: a chamada leva o período na query.
            expect(apiMock.get).toHaveBeenCalledWith(expect.stringMatching(/^\/auth\/gastos\/resumo-minha-parte\?from=/))
            // Título acompanha a face ativa.
            expect(wrapper.find('.titulo-sticky-texto').text()).toBe('Minhas finanças')
            // Totais: a divisão da venda (D75: sem a linha "gastos da produção
            // de origem" — o quinhão é o saldo) e, desde 2026-10-14, abaixo os
            // totais do ledger PRÓPRIO (dono=eu: gastos 65 / saldo 75 / ganhos 140).
            const caps = wrapper.findAll('.resumo-total .resumo-cap').map((c) => c.text())
            expect(caps).toEqual(['Vendido', 'Para o grupo', 'Meu quinhão', 'Gastos', 'Saldo', 'Ganhos'])
            const cols = wrapper.findAll('.resumo-total .resumo-col strong')
            expect(cols.map((c) => c.text())).toEqual([brl(40), brl(6), brl(34), brl(65), brl(75), brl(140)])
            expect(cols[2]!.classes()).toContain('val-earn')

            // 2026-10-17: UM card por produto. A venda da minha parte entra no
            // card do ledger que vende o anúncio (pv1 → linha "Tomate"), com o
            // "+ gasto / + ganho" dentro — nada de segundo card quase igual.
            const linhas = wrapper.findAll('[data-test="card-produto"]')
            expect(linhas).toHaveLength(1)
            const linha = linhas[0]!
            expect(linha.find('.especie-titulo').text()).toBe('Tomate')
            const bloco = linha.find('[data-test="minhas-vendas-bloco"]')
            expect(bloco.exists()).toBe(true)
            expect(bloco.text()).toContain('Minhas vendas no grupo')
            expect(bloco.text()).toContain('2 unidades vendidas')
            expect(bloco.findAll('.totais-cap').map((c) => c.text())).toEqual(['Vendido', 'Grupo', 'Quinhão'])
            expect(bloco.findAll('.totais-col strong').map((c) => c.text())).toEqual([brl(34)])
            // Sem sobreposição de produção no fixture — nada de aviso.
            expect(wrapper.find('.minha-parte-aviso').exists()).toBe(false)
            // Foto do anúncio no card do produto.
            const srcs = linha.findAll('.planta-carousel-slide img').map((i) => i.attributes('src'))
            expect(srcs).toContain('https://x/queijo.jpg')

            // As compras discriminadas, à vista no bloco, cada uma clicável:
            // abre o pedido em Nossas vendas (Mercado, ?venda=<id>).
            const compra = bloco.find('[data-test="minha-venda-link"]')
            expect(compra.exists()).toBe(true)
            expect(compra.text()).toContain('Pedido #d1111111')
            expect(compra.text()).toContain('2×')
            expect(compra.text()).toContain('separado para o grupo')
            expect(compra.text()).toContain('meu quinhão')
            expect(compra.find('[data-test="venda-etapa"]').text()).toBe('pago, a entregar')
            expect(compra.text()).toContain('ver em Nossas Vendas')
            await compra.trigger('click')
            await flushPromises()
            expect(router.currentRoute.value.name).toBe('mercado')
            expect(router.currentRoute.value.query.venda).toBe('d1111111-0000-0000-0000-000000000000')
            await router.push({ name: 'minhas-financas' })
            await flushPromises()

            // O card continua trazendo o ledger: "Detalhes" com o
            // "+ gasto / + ganho" do produto. (Re-lê o card: a ida e volta de
            // rota re-renderiza a face.)
            const card = wrapper.findAll('[data-test="card-produto"]')[0]!
            await card.find('.processos-toggle').trigger('click')
            await nextTick()
            await flushPromises()
            expect(card.find('.atv-add-row').exists()).toBe(true)
            expect(card.find('.atv-add-row').text()).toContain('+ gasto')
            expect(card.find('.atv-add-row').text()).toContain('+ venda')

            // Entregas: paga com "+", pendente com "a receber".
            const entregas = wrapper.findAll('.frete-card').find((c) => c.text().includes('Minhas entregas por Delivery'))!
            expect(entregas).toBeDefined()
            expect(entregas.text()).toContain('Pedido #d2222222')
            expect(entregas.text()).toContain('a receber')
            const saldo = entregas.find('.frete-saldo strong')
            expect(saldo.text()).toBe(brl(5))

            // O ledger desta face é o PRÓPRIO (dono=eu), sob o título da seção —
            // as linhas de espécie do resumo aparecem abaixo da minha parte.
            expect(apiMock.get).toHaveBeenCalledWith(expect.stringMatching(/^\/auth\/gastos\/resumo\?.*dono=eu/))
            expect(wrapper.find('[data-test="minhas-ledger-titulo"]').exists()).toBe(true)
            expect(wrapper.find('.especie-saldo').exists()).toBe(true)
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)
})

// ── Minhas finanças (lente): um card por produto (2026-10-17) ────────────────
describe('GastosResumo — Minhas finanças da lente: um card por produto', () => {
    const PRODUTO_SEM_VENDA = {
        especie_nome_popular: 'Geleia de amora',
        produto_artesanal_id: 'pa-geleia', total: 8, count: 1, earned: 0,
        processos: [], vendas: [], atividades: [{ ...LANC_ESPECIE, id: 'atv-geleia', tipo: 'gasto', nome: 'potes', valor: 8 }],
        responsaveis: [],
    }
    function mockFace(minhaParte: unknown) {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(minhaParte)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, por_especie: [...RESUMO.por_especie, PRODUTO_SEM_VENDA] })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    }

    it('o produto sem venda no período continua no ledger e diz que não houve venda', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            mockFace(MINHA_PARTE_VAZIA)
            const { wrapper } = await mountResumo()
            await router.push({ name: 'minhas-financas' })
            await flushPromises()
            const linhas = wrapper.findAll('[data-test="card-produto"]')
            expect(linhas.map((l) => l.find('.especie-titulo').text())).toEqual(['Tomate', 'Geleia de amora'])
            for (const l of linhas) {
                expect(l.find('[data-test="minhas-vendas-bloco"]').exists()).toBe(true)
                expect(l.find('[data-test="minhas-vendas-vazio"]').text()).toBe('Nenhuma venda sua deste produto no período.')
            }
            // "Tudo": a frase muda — não é o período, é que nunca vendeu.
            await wrapper.findAll('.filtro-presets button').find((b) => b.text() === 'Tudo')!.trigger('click')
            await flushPromises()
            expect(wrapper.find('[data-test="minhas-vendas-vazio"]').text()).toBe('Nenhuma venda sua deste produto no grupo ainda.')
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    it('fora da lente o card não ganha o bloco de vendas do grupo', async () => {
        const { wrapper } = await mountResumo()
        expect(wrapper.find('[data-test="minhas-vendas-bloco"]').exists()).toBe(false)
    })

    it('produto vendido sem linha no ledger ainda aparece (card da minha parte), com a venda clicável', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            const orfao = {
                ...MINHA_PARTE_VAZIA,
                produtos: [{
                    post_id: 'pv-orfao', titulo: 'Mel do vizinho', unidades: 1,
                    vendido: 20, quinhao: 17, parte_grupo: 3, gastos_producao: 0, saldo: 17, imagens: [],
                    compras: [{ compra_id: 'f1111111-0000-0000-0000-000000000000', data: '2026-08-09T12:00:00.000Z', quantidade: 1, vendido: 20, quinhao: 17, parte_grupo: 3, status: 'entregue' }],
                }],
                totais: { vendido: 20, quinhao: 17, grupo: 3, gastos: 0, saldo: 17 },
            }
            mockFace(orfao)
            const { wrapper } = await mountResumo()
            await router.push({ name: 'minhas-financas' })
            await flushPromises()
            const titulos = wrapper.findAll('[data-test="card-produto"]').map((l) => l.find('.especie-titulo').text())
            expect(titulos).toEqual(['Mel do vizinho', 'Tomate', 'Geleia de amora'])
            const mel = wrapper.findAll('[data-test="card-produto"]')[0]!
            await mel.find('.processos-toggle').trigger('click')
            await nextTick()
            const link = mel.find('[data-test="minha-venda-link"]')
            expect(link.exists()).toBe(true)
            // Entregue: nada a marcar.
            expect(link.find('[data-test="venda-etapa"]').exists()).toBe(false)
            await link.trigger('click')
            await flushPromises()
            expect(router.currentRoute.value.query.venda).toBe('f1111111-0000-0000-0000-000000000000')
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)
})

// ── "De quem é" nas finanças (2026-10-14) ────────────────────────────────────
// Filtro por dono na face do grupo; a face "Minhas finanças" lança em nome
// próprio; "trocar dono" nos cards; "+ produção" com responsável.
describe('GastosResumo — dono: filtro, face própria e atribuição (2026-10-14)', () => {
    const PESSOAS = [
        { id: 'p-cida', nome: 'Dona Cida', sem_conta: true, usuario_id: null, usuario: null },
        { id: 'p-eu', nome: 'Eu Mesma', sem_conta: false, usuario_id: 'u-eu', usuario: { id: 'u-eu', username_slug: 'eu', nome: 'Eu Mesma', avatar_url: null } },
    ]
    const EU = { id: 'p-eu', nome: 'Eu Mesma', sem_conta: false, usuario: PESSOAS[1]!.usuario }
    const RESUMO_LENTE = {
        ...RESUMO,
        minha_pessoa_id: 'p-eu',
        por_especie: [{
            ...RESUMO.por_especie[0],
            responsaveis: [EU],
            plantas: [{ id: 'pl-a', nome: 'Roça A', responsavel: EU }, { id: 'pl-b', nome: 'Roça B', responsavel: null }],
            atividades_producao: [{ id: 'at-solta', rotulo: 'Produção', data: null, responsavel: null }],
            atividades: [{ ...LANC_ESPECIE, responsavel: EU }],
        }, {
            // Linha de anúncio vendido sem produção por trás: troca a dona do anúncio.
            especie_nome_popular: 'Bolo de fubá', produto_artesanal_id: null, produto_row_id: 'pv9',
            total: 0, count: 0, earned: 20, processos: [], vendas: [{ produto_id: 'pv9', titulo: 'Bolo de fubá', unidades: 1, receita: 20, compras: [] }], atividades: [],
            responsaveis: [{ id: 'p-cida', nome: 'Dona Cida', sem_conta: true, usuario: null }],
        }],
        atividades_avulsas: [{ id: 'av-feira', nome: 'Feira', imagens: [], responsavel: { id: 'p-cida', nome: 'Dona Cida', sem_conta: true }, responsaveis: [] }, AVULSAS[1]],
    }
    const chamadasResumo = () => apiMock.get.mock.calls.map((c) => c[0] as string).filter((u) => u.startsWith('/auth/gastos/resumo?') || u === '/auth/gastos/resumo')
    const ultimaChamadaResumo = () => { const c = chamadasResumo(); return c[c.length - 1] }

    function mockLente(permissoes: unknown = PERMISSOES_GESTOR, gid = 'g1') {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(permissoes)
            if (url === `/auth/grupos/${gid}/pessoas`) return ok(PESSOAS)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok(RESUMO_LENTE)
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    }

    it('busca por nome sem acentos e sem mudar totais ou recarregar o resumo', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            mockLente()
            const { wrapper } = await mountResumo()
            const total = wrapper.get('.resumo-total').text()
            const chamadas = chamadasResumo()
            const campo = wrapper.get('[data-test="buscar-lista"] input')
            await campo.setValue(' FUBA ')
            expect(wrapper.findAll('.especie-titulo').map(c => c.text())).toEqual(['Bolo de fubá'])
            expect(wrapper.get('.resumo-total').text()).toBe(total)
            await campo.setValue('Feira')
            expect(wrapper.findAll('.especie-titulo').map(c => c.text())).toEqual(['Feira'])
            await campo.setValue('abacaxi')
            expect(wrapper.text()).toContain('Nenhum resultado')
            await wrapper.get('[data-test="limpar-busca"]').trigger('click')
            expect(wrapper.findAll('.especie-titulo')).toHaveLength(4)
            expect(chamadasResumo()).toEqual(chamadas)
            wrapper.unmount()
        } finally {
            setGrupoContexto(null)
        }
    })

    it('carrega o frete de todo o grupo e restaura a pessoa ao voltar à produção', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            mockLente()
            const { wrapper, state } = await mountResumo()
            state.donoFiltro = 'p-cida'
            state.onDonoChange()
            await flushPromises()
            const abas = wrapper.findAll('.visao-linha button')
            await abas[2]!.trigger('click')
            await flushPromises()
            expect(wrapper.find('[data-test="filtro-dono"]').exists()).toBe(false)
            expect(ultimaChamadaResumo()).not.toMatch(/dono=/)
            await abas[0]!.trigger('click')
            await flushPromises()
            expect(ultimaChamadaResumo()).toMatch(/dono=p-cida/)
            expect(wrapper.get('[data-test="filtro-dono"]').text()).toContain('Dona Cida')
            wrapper.unmount()
        } finally {
            setGrupoContexto(null)
        }
    })

    it('face do grupo: o seletor "De quem é" lista as pessoas e "do grupo"; escolher recarrega com dono=<id>, limpar volta sem dono', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            mockLente()
            const { wrapper, state } = await mountResumo()
            expect(wrapper.find('[data-test="filtro-dono"]').exists()).toBe(true)
            expect(state.donoOptions.map((o: any) => o.value)).toEqual(['p-cida', 'p-eu', 'grupo'])
            // Sem filtro: a primeira chamada não leva dono.
            expect(ultimaChamadaResumo()).not.toMatch(/dono=/)
            state.donoFiltro = 'p-cida'
            state.onDonoChange()
            await flushPromises()
            expect(ultimaChamadaResumo()).toMatch(/dono=p-cida/)
            state.donoFiltro = 'grupo'
            state.onDonoChange()
            await flushPromises()
            expect(ultimaChamadaResumo()).toMatch(/dono=grupo/)
            state.donoFiltro = null
            state.onDonoChange()
            await flushPromises()
            expect(ultimaChamadaResumo()).not.toMatch(/dono=/)
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    it('face do grupo: "trocar dono" na linha do produto PUTa o produto e cada produção; na atividade avulsa PUTa a categoria', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            mockLente()
            const { wrapper, state } = await mountResumo()
            const botoes = wrapper.findAll('[data-test="trocar-dono"]')
            // Linha do produto (o produto + 1 produção) + linha de anúncio + 2 categorias avulsas.
            expect(botoes.length).toBe(4)
            state.abrirTrocarDono(RESUMO_LENTE.por_especie[0])
            // O produto, um item por produção da linha, cada um com o produtor
            // atual — e o anúncio vendido da linha, pela dona dele.
            expect(state.trocarDono).toMatchObject({
                kind: 'producao',
                itens: [
                    { seg: 'produtos-artesanais', id: 'pa-tomate', rotulo: 'Produto' },
                    { seg: 'atividades', id: 'at-solta', rotulo: 'Produção', value: null },
                    { seg: 'produtos', id: VENDA_PRODUTO.produto_id, rotulo: `Anúncio · ${VENDA_PRODUTO.titulo}`, value: null },
                ],
            })
            // "Aplicar a todos" preenche os três; salvar grava cada um.
            state.aplicarDonoTodos('p-cida')
            await state.salvarTrocarDono()
            expect(apiMock.put).toHaveBeenCalledWith('/auth/produtos-artesanais/pa-tomate/responsavel', { responsavel_pessoa_id: 'p-cida' })
            expect(apiMock.put).toHaveBeenCalledWith('/auth/atividades/at-solta/responsavel', { responsavel_pessoa_id: 'p-cida' })
            expect(apiMock.put).toHaveBeenCalledWith(`/auth/produtos/${VENDA_PRODUTO.produto_id}`, { responsavel_pessoa_id: 'p-cida', do_grupo: false })
            // Produtor diferente por produção: só a atividade muda → um PUT só.
            apiMock.put.mockClear()
            state.abrirTrocarDono(RESUMO_LENTE.por_especie[0])
            state.trocarDono.itens[1].value = 'p-cida'
            await state.salvarTrocarDono()
            expect(apiMock.put).toHaveBeenCalledTimes(1)
            expect(apiMock.put).toHaveBeenCalledWith('/auth/atividades/at-solta/responsavel', { responsavel_pessoa_id: 'p-cida' })
            // Anúncio vendido: a dona do anúncio, pela rota de edição do anúncio.
            state.abrirTrocarDono(RESUMO_LENTE.por_especie[1])
            expect(state.trocarDono).toMatchObject({ kind: 'anuncio', itens: [{ seg: 'produtos', id: 'pv9', value: 'p-cida' }] })
            state.trocarDono.itens[0].value = 'p-eu'
            await state.salvarTrocarDono()
            expect(apiMock.put).toHaveBeenLastCalledWith('/auth/produtos/pv9', { responsavel_pessoa_id: 'p-eu', do_grupo: false })
            // Categoria: abre com a dona atual; null devolve ao grupo.
            const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
            state.abrirTrocarDonoCategoria(feira)
            expect(state.trocarDono).toMatchObject({ kind: 'avulsa', itens: [{ seg: 'gastos/atividades-avulsas', id: 'av-feira', value: 'p-cida' }] })
            state.trocarDono.itens[0].value = null
            await state.salvarTrocarDono()
            expect(apiMock.put).toHaveBeenLastCalledWith('/auth/gastos/atividades-avulsas/av-feira/responsavel', { responsavel_pessoa_id: null })
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    // 2026-12-23: o teste do "+ produção" desta tela saiu junto com o cadastro
    // de produção solta. O "de quem é" de uma produção vem do card do produto.
    it('face "Minhas finanças": o ledger vem com dono=eu, os cards têm + gasto/+ ganho em MEU nome e o gasto com atividade vai como lançamento manual', async () => {
        try {
            // Outra lente (g2): o store de permissões guarda as da g1 (gestor)
            // entre testes — aqui a pessoa é membro SEM financeiro: só a face
            // própria existe para ela.
            // O mock vem ANTES da lente: o store busca as permissões no
            // instante em que a lente muda (o default do beforeEach é gestor).
            mockLente({ can_manage: false, is_creator: false, permissoes: [{ funcionalidade: 'producao', acesso: 'visualizar' }] }, 'g2')
            setGrupoContexto({ id: 'g2', nome: 'Associação Membro' })


            const { wrapper, state } = await mountResumo()
            await router.push({ name: 'minhas-financas' })
            await flushPromises()
            expect(state.modoProprio).toBe(true)
            expect(state.minhaPessoaId).toBe('p-eu')
            expect(ultimaChamadaResumo()).toMatch(/dono=eu/)
            expect(wrapper.find('[data-test="minhas-ledger-titulo"]').exists()).toBe(true)
            // Nada de "trocar dono" nem filtro aqui.
            expect(wrapper.find('[data-test="trocar-dono"]').exists()).toBe(false)
            expect(wrapper.find('[data-test="filtro-dono"]').exists()).toBe(false)
            // Lápis/lixeira: no lançamento em meu nome, sim.
            expect(state.podeGerirLanc({ responsavel: EU })).toBe(true)
            expect(state.podeGerirLanc({ responsavel: { id: 'p-cida' } })).toBe(false)
            // + gasto no card da espécie: responsável travado em mim; vai como
            // lançamento manual na espécie, em meu nome — e sem atividade (D75).
            state.abrirLancamentoGrupo(RESUMO_LENTE.por_especie[0], 'gasto')
            await flushPromises()
            expect(state.lancForm.responsavelPessoaId).toBe('p-eu')
            state.lancForm.titulo = 'adubo'
            state.lancForm.valor = 9
            await state.salvarLancamento()
            expect(apiMock.post).toHaveBeenLastCalledWith('/auth/gastos/atividades', expect.objectContaining({
                tipo: 'gasto', nome: 'adubo', valor: 9, produto_artesanal_id: 'pa-tomate', responsavel_pessoa_id: 'p-eu',
            }))
            expect(apiMock.post.mock.calls[apiMock.post.mock.calls.length - 1]![1]).not.toHaveProperty('atividade_id')
            // + ganho numa categoria: idem, em meu nome.
            const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
            state.abrirLancamentoCategoria(feira, 'ganho')
            expect(state.lancForm.responsavelPessoaId).toBe('p-eu')
            // Sem barra de cadastro de produção (saiu em 2026-12-23).
            expect(document.querySelector('#app-bottom-slot .bottom-action-bar')).toBeNull()
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)
})


describe('GastosResumo — card de frete: saldo e extrato', () => {
    // O card de frete e o modal do pedido moram em FinancasFrete (2026-12-23).
    const freteState = (w: VueWrapper) => (w.findComponent(FinancasFrete).vm as any).$.setupState
    // Recebido 30 (Correios) + 5 (local) − pago 21,50 = saldo +13,50. O pedido
    // c3333333 foi pago mas ainda não postado → linha "postagem pendente".
    // No pedido local (c1111111) o grupo já repassou os R$ 5 do frete ao
    // membro que entregou (repasse papel 'entrega') → linha "entregador".
    const FRETE = {
        recebido_correios: 30, recebido_local: 5, pago_correios: 21.5, pago_entregador: 5,
        extrato: [
            { compra_id: 'c2222222-0000-0000-0000-000000000000', data: '2026-08-10T12:00:00.000Z', metodo: 'correios', tipo: 'recebido', valor: 18, pendente: false },
            { compra_id: 'c2222222-0000-0000-0000-000000000000', data: '2026-08-10T12:00:00.000Z', metodo: 'correios', tipo: 'pago', valor: 21.5, pendente: false },
            { compra_id: 'c1111111-0000-0000-0000-000000000000', data: '2026-08-05T12:00:00.000Z', metodo: 'local', tipo: 'recebido', valor: 5, pendente: false },
            { compra_id: 'c1111111-0000-0000-0000-000000000000', data: '2026-08-05T12:00:00.000Z', metodo: 'entregador', tipo: 'pago', valor: 5, pendente: false },
            { compra_id: 'c3333333-0000-0000-0000-000000000000', data: '2026-08-01T12:00:00.000Z', metodo: 'correios', tipo: 'recebido', valor: 12, pendente: true },
        ],
        // Resumo financeiro por pedido — alimenta o modal do extrato. Sem
        // comprador nem endereço, de propósito.
        pedidos: [
            {
                compra_id: 'c2222222-0000-0000-0000-000000000000', data: '2026-08-10T12:00:00.000Z',
                status: 'entregue', metodo: 'correios', total: 58, frete_recebido: 18, frete_pago: 21.5, frete_pago_entregador: null,
                itens: [
                    { titulo: 'Farinha de mandioca', quantidade: 2, valor_unitario: 15 },
                    { titulo: 'Rapadura', quantidade: 1, valor_unitario: 10 },
                ],
            },
            {
                compra_id: 'c1111111-0000-0000-0000-000000000000', data: '2026-08-05T12:00:00.000Z',
                status: 'pago', metodo: 'local', total: 25, frete_recebido: 5, frete_pago: null, frete_pago_entregador: 5,
                entregador: { nome: 'Maria da Silva', username_slug: 'maria-da-silva' },
                itens: [{ titulo: 'Tomate', quantidade: 4, valor_unitario: 5 }],
            },
            {
                compra_id: 'c3333333-0000-0000-0000-000000000000', data: '2026-08-01T12:00:00.000Z',
                status: 'pago', metodo: 'correios', total: 42, frete_recebido: 12, frete_pago: null, frete_pago_entregador: null,
                itens: [{ titulo: 'Mel', quantidade: 1, valor_unitario: 30 }],
            },
        ],
    }
    const mockWith = (frete: unknown) => {
        apiMock.get.mockImplementation(async (url: string) => {
        // Lente de grupo: o store de permissões consulta isto ao trocar de lente;
        // sem resposta ele falha fechado e a tela vira somente-leitura.
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, frete })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    }

    it('stays absent without frete movement', async () => {
        const { wrapper } = await mountResumo()
        expect(wrapper.find('.frete-card').exists()).toBe(false)
    })

    it('shows the saldo (recebido − pago) colored by sign', async () => {
        mockWith(FRETE)
        const { wrapper } = await mountResumo()
        // 30 + 5 − 21,50 (Correios) − 5 (entregador) = +8,50.
        const saldo = wrapper.find('.frete-saldo strong')
        expect(saldo.text()).toBe(brl(8.5))
        expect(saldo.classes()).toContain('val-earn')

        mockWith({ ...FRETE, pago_correios: 40 })
        const noVermelho = await mountResumo()
        const saldoNeg = noVermelho.wrapper.find('.frete-saldo strong')
        expect(saldoNeg.text()).toBe(brl(-10))
        expect(saldoNeg.classes()).toContain('val-gasto')
    })

    // 2026-12-22: tarifa estimada do banco (Pix conferido pelo banco), card próprio.
    it('card "Tarifa do banco": recebido, tarifa, líquido e a lista de pedidos; sem tarifa no resumo, não aparece', async () => {
        const sem = await mountResumo()
        expect(sem.wrapper.find('[data-test="tarifa-banco"]').exists()).toBe(false)

        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, tarifa_banco: { recebido: 100, tarifa: 1.19, pedidos: [{ compra_id: 'c9999999-0000-0000-0000-000000000000', data: '2026-12-20T12:00:00.000Z', recebido: 100, tarifa: 1.19 }] } })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
        const { wrapper } = await mountResumo()
        const card = wrapper.find('[data-test="tarifa-banco"]')
        expect(card.text()).toContain('Tarifa do banco (estimada)')
        expect(card.find('[data-test="tarifa-banco-recebido"]').text()).toBe(brl(100))
        expect(card.find('[data-test="tarifa-banco-tarifa"]').text()).toBe(`−${brl(1.19)}`)
        expect(card.find('[data-test="tarifa-banco-liquido"]').text()).toBe(brl(98.81))
        expect(card.findAll('[data-test="tarifa-banco-pedido"]')).toHaveLength(0)
        await card.find('[data-test="tarifa-banco-ver"]').trigger('click')
        expect(card.find('[data-test="tarifa-banco-pedido"]').text()).toContain('Pedido #c9999999')
    })

    it('lists "Pago ao entregador" as its own outflow line on the card', async () => {
        mockWith(FRETE)
        const { wrapper } = await mountResumo()
        const linhas = wrapper.findAll('.frete-card > .frete-linha')
        const entregador = linhas.find((l) => l.text().includes('Pago ao entregador'))!
        expect(entregador).toBeDefined()
        expect(entregador.find('strong').text()).toBe(brl(5))
        expect(entregador.find('strong').classes()).toContain('val-gasto')
    })

    it('keeps the extrato collapsed until "ver extrato" is clicked', async () => {
        mockWith(FRETE)
        const { wrapper } = await mountResumo()
        expect(wrapper.find('.frete-extrato').exists()).toBe(false)

        await wrapper.find('.frete-extrato-toggle').trigger('click')

        // Um bloco por pedido, recebido e pagos PAREADOS sob o cabeçalho.
        const pedidos = wrapper.findAll('.frete-extrato-pedido')
        expect(pedidos).toHaveLength(3)
        // Cabeçalho referencia o PEDIDO (nunca o comprador), com data e método.
        expect(pedidos[0]!.find('.frete-extrato-info').text()).toContain('Pedido #c2222222')
        expect(pedidos[0]!.find('.frete-extrato-info').text()).toContain('Correios')
        // Correios: recebido em verde com "+", postagem em vermelho com "−".
        const movsCorreios = pedidos[0]!.findAll('.frete-extrato-mov')
        expect(movsCorreios).toHaveLength(2)
        expect(movsCorreios[0]!.text()).toContain('recebido')
        expect(movsCorreios[0]!.find('strong').text()).toBe(`+${brl(18)}`)
        expect(movsCorreios[0]!.find('strong').classes()).toContain('val-earn')
        expect(movsCorreios[1]!.text()).toContain('pago na postagem')
        expect(movsCorreios[1]!.find('strong').text()).toBe(`−${brl(21.5)}`)
        expect(movsCorreios[1]!.find('strong').classes()).toContain('val-gasto')
        // Local: recebido pareado com o repasse ao entregador.
        expect(pedidos[1]!.find('.frete-extrato-info').text()).toContain('Pedido #c1111111')
        expect(pedidos[1]!.find('.frete-extrato-info').text()).toContain('Delivery')
        const movsLocal = pedidos[1]!.findAll('.frete-extrato-mov')
        expect(movsLocal).toHaveLength(2)
        expect(movsLocal[0]!.find('strong').text()).toBe(`+${brl(5)}`)
        expect(movsLocal[1]!.text()).toContain('pago ao entregador')
        expect(movsLocal[1]!.find('strong').text()).toBe(`−${brl(5)}`)
        expect(movsLocal[1]!.find('strong').classes()).toContain('val-gasto')

        await wrapper.find('.frete-extrato-toggle').trigger('click')
        expect(wrapper.find('.frete-extrato').exists()).toBe(false)
    })

    it('flags paid-but-not-posted orders as "postagem pendente"', async () => {
        mockWith(FRETE)
        const { wrapper } = await mountResumo()
        await wrapper.find('.frete-extrato-toggle').trigger('click')
        const pedidos = wrapper.findAll('.frete-extrato-pedido')
        expect(pedidos[2]!.find('.frete-extrato-pendente').exists()).toBe(true)
        expect(pedidos[2]!.find('.frete-extrato-pendente').text()).toBe('postagem pendente')
        // Os pedidos já postados não carregam o aviso.
        expect(pedidos[0]!.find('.frete-extrato-pendente').exists()).toBe(false)
    })

    it('tapping a line opens the financial view of that pedido', async () => {
        mockWith(FRETE)
        const { wrapper } = await mountResumo()
        await wrapper.find('.frete-extrato-toggle').trigger('click')

        await wrapper.findAll('.frete-extrato-pedido')[0]!.trigger('click')
        expect(freteState(wrapper).showPedidoFrete).toBe(true)
        expect(freteState(wrapper).pedidoFrete.compra_id).toBe('c2222222-0000-0000-0000-000000000000')

        // n-modal teleporta o corpo para fora do wrapper — ler o document. O
        // ÚLTIMO .pedido-frete é o desta montagem (modais de testes anteriores
        // permanecem no body do jsdom).
        await nextTick()
        const modais = document.querySelectorAll('.pedido-frete')
        const modal = modais[modais.length - 1]!
        expect(modal).toBeDefined()
        // Itens com quantidade × valor, e o total do pedido.
        // textContent junta span+strong sem espaço — junte filho a filho. O
        // normalizador achata também o NBSP que o Intl põe dentro de "R$ 30,00",
        // então ele se aplica aos DOIS lados da comparação.
        const T = (s: string) => s.replace(/\s+/g, ' ').trim()
        const linhas = [...modal.querySelectorAll('.frete-linha')]
            .map((l) => [...l.children].map((c) => T(c.textContent!)).join(' '))
        expect(linhas[0]).toBe(T(`2× Farinha de mandioca ${brl(30)}`))
        expect(linhas[1]).toBe(T(`1× Rapadura ${brl(10)}`))
        expect(linhas[2]).toBe(T(`Total do pedido ${brl(58)}`))
        // Números do frete daquele pedido: recebido 18 − pago 21,50 = −3,50.
        expect(linhas[3]).toBe(T(`Frete recebido +${brl(18)}`))
        expect(linhas[4]).toBe(T(`Pago nos Correios (postagem) −${brl(21.5)}`))
        expect(linhas[5]).toBe(T(`Saldo do frete deste pedido ${brl(-3.5)}`))
        // Correios com status "entregue" = POSTADO; e nada de comprador/endereço.
        expect(modal.querySelector('.pedido-frete-status')!.textContent).toBe('Postado')
    })

    it('shows the entregador payout in the modal and nets it into the pedido saldo', async () => {
        mockWith(FRETE)
        const { wrapper } = await mountResumo()
        await wrapper.find('.frete-extrato-toggle').trigger('click')
        await wrapper.findAll('.frete-extrato-pedido')[1]!.trigger('click')
        expect(freteState(wrapper).pedidoFrete.compra_id).toBe('c1111111-0000-0000-0000-000000000000')
        await nextTick()
        const modais = document.querySelectorAll('.pedido-frete')
        const modal = modais[modais.length - 1]!
        const T = (s: string) => s.replace(/\s+/g, ' ').trim()
        const linhas = [...modal.querySelectorAll('.frete-linha')]
            .map((l) => [...l.children].map((c) => T(c.textContent!)).join(' '))
        // Nome público do entregador junto ao valor — nunca a chave Pix.
        expect(linhas).toContain(T(`Pago ao entregador (Maria da Silva) −${brl(5)}`))
        // Recebido 5 − entregador 5 = 0: o frete local repassado inteiro.
        expect(linhas[linhas.length - 1]).toBe(T(`Saldo do frete deste pedido ${brl(0)}`))
        // Método local sem custo de postagem: nada de "postagem pendente".
        expect(modal.querySelector('.frete-extrato-pendente')).toBeNull()
    })

    it('the entregador name links to their public profile and closes the modal', async () => {
        mockWith(FRETE)
        const { wrapper } = await mountResumo()
        await wrapper.find('.frete-extrato-toggle').trigger('click')
        await wrapper.findAll('.frete-extrato-pedido')[1]!.trigger('click')
        await nextTick()
        const modais = document.querySelectorAll('.pedido-frete')
        const modal = modais[modais.length - 1]!
        const link = modal.querySelector('.frete-entregador-link') as HTMLAnchorElement
        expect(link).not.toBeNull()
        expect(link.getAttribute('href')).toBe('/u/maria-da-silva')

        link.click()
        await flushPromises()
        // O modal fecha ANTES da navegação (ver irPerfilEntregador) e a rota
        // é o perfil público do entregador.
        expect(freteState(wrapper).showPedidoFrete).toBe(false)
        expect(router.currentRoute.value.fullPath).toBe('/u/maria-da-silva')
    })

    it('shows "postagem pendente" in the modal when the correios order was not posted yet', async () => {
        mockWith(FRETE)
        const { wrapper } = await mountResumo()
        await wrapper.find('.frete-extrato-toggle').trigger('click')
        await wrapper.findAll('.frete-extrato-pedido')[2]!.trigger('click')
        expect(freteState(wrapper).pedidoFrete.compra_id).toBe('c3333333-0000-0000-0000-000000000000')
        await nextTick()
        const modais = document.querySelectorAll('.pedido-frete')
        const modal = modais[modais.length - 1]!
        expect(modal.querySelector('.frete-extrato-pendente')!.textContent).toBe('postagem pendente')
        // Sem custo real ainda, o saldo do pedido é o frete recebido inteiro.
        const saldo = modal.querySelector('.frete-saldo strong')!
        expect(saldo.textContent!.trim()).toBe(brl(12))
    })
})

describe('GastosResumo — vendas discriminadas (lente pessoal)', () => {
    // 2026-12-23: devolução parcial — a linha mostra o que ficou e avisa quantas voltaram.
    it('marks the units that came back on a partially returned sale', async () => {
        const venda = { ...VENDA_PRODUTO, unidades: 2, receita: 40, compras: [{ ...VENDA_PRODUTO.compras[0]!, quantidade: 2, receita: 40, status: 'entregue', devolvidas: 1 }] }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, por_especie: [{ ...RESUMO.por_especie[0]!, vendas: [venda] }] })
            return ok([])
        })
        const { wrapper } = await mountResumo()
        await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
        await nextTick()
        const header = wrapper.findAll('[data-test="venda-drawer"]')[0]!.find('.proc-header')
        expect(header.text()).toContain('2 unidades')
        expect(header.find('[data-test="venda-devolvidas"]').text()).toBe('1 devolvida')
        expect(wrapper.findAll('[data-test="venda-drawer"]')[0]!.find('.proc-total').text()).toBe(brl(40))
    })

    // 2026-10-19: um drawer POR VENDA (compra), não por produto — o cabeçalho
    // antigo repetia o título do anúncio logo abaixo do nome do card.
    it('one drawer per compra: header = data · cliente · unidades · valor; body opens the pedido', async () => {
        const { wrapper } = await mountResumo()
        // Abre o "Detalhes" da linha da espécie…
        await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
        await nextTick()
        // …o rótulo conta vendas e lançamentos, não produtos.
        expect(wrapper.findAll('.processos-toggle')[0]!.text()).toContain('1 venda · 1 lançamento')
        const drawers = wrapper.findAll('[data-test="venda-drawer"]')
        expect(drawers).toHaveLength(1)
        const header = drawers[0]!.find('.proc-header')
        expect(header.find('.proc-venda').text()).toBe('venda')
        // Título = data da venda; embaixo, o cliente (2026-10-19). Timestamp real
        // → mesma conversão local do componente.
        expect(header.find('.proc-rotulo').text()).toBe(new Date('2026-08-03T12:00:00.000Z').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }))
        // Cliente numa linha própria; unidades/etapa na seguinte.
        expect(header.find('[data-test="venda-cliente"]').text()).toBe('Cliente Dona Cida')
        expect(header.findAll('.proc-data')[1]!.text()).not.toContain('Cliente')
        expect(header.text()).not.toContain('Pedido #')
        expect(header.text()).toContain('3 unidades')
        // O título do produto NÃO aparece mais no drawer.
        expect(header.text()).not.toContain(VENDA_PRODUTO.titulo)
        expect(drawers[0]!.find('.proc-total').text()).toBe(brl(60))
        // Pago e ainda não entregue: a etapa aparece no cabeçalho.
        expect(header.find('[data-test="venda-etapa"]').text()).toBe('separado, a entregar')

        await header.trigger('click')
        await nextTick()
        const corpo = drawers[0]!.find('.proc-itens')
        expect(corpo.text()).toContain('ClienteDona Cida')
        expect(corpo.text()).toContain('Unidades vendidas3')
        expect(corpo.text()).toContain('Preço por unidade' + brl(20))
        expect(corpo.text()).toContain('Total recebido' + brl(60))
        // 2026-10-17: a linha é clicável e abre o pedido em Vendas (?venda=).
        const linhas = corpo.findAll('.venda-compra-linha')
        expect(linhas).toHaveLength(1)
        expect(linhas[0]!.text()).toContain('Abrir em Minhas Vendas — Pedido #e1111111')
        await linhas[0]!.trigger('click')
        await flushPromises()
        expect(router.currentRoute.value.name).toBe('mercado')
        expect(router.currentRoute.value.query.venda).toBe('e1111111-0000-0000-0000-000000000000')
    })

    it('a produto sold without species link gets its own bar-graph row', async () => {
        // Antes, vendas sem vínculo desabavam todas num "outros produtos" só.
        const PROD_ROW = {
            especie_nome_popular: 'Mel da serra',
            produto_artesanal_id: null, produto_row_id: 'pv9',
            // Sem produção fotografável: o backend cai nas fotos do anúncio.
            imagens: ['https://x/mel.jpg'], imagem_url: 'https://x/mel.jpg',
            total: 0, count: 0, earned: 45,
            processos: [], atividades: [],
            vendas: [{ produto_id: 'pv9', titulo: 'Mel da serra', unidades: 1, receita: 45, compras: [] }],
        }
        apiMock.get.mockImplementation(async (url: string) => {
        // Lente de grupo: o store de permissões consulta isto ao trocar de lente;
        // sem resposta ele falha fechado e a tela vira somente-leitura.
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, por_especie: [...RESUMO.por_especie, PROD_ROW] })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
        const { wrapper } = await mountResumo()

        const linha = wrapper.findAll('.especie-row').find((r) => r.find('.especie-titulo').text() === 'Mel da serra')!
        expect(linha).toBeDefined()
        expect(linha.find('.especie-sci').text()).toBe('produto do mercado')
        // As fotos do anúncio alimentam o carrossel da linha.
        const srcs = linha.findAll('.planta-carousel-slide img').map((i) => i.attributes('src'))
        expect(srcs).toContain('https://x/mel.jpg')
        // Barras completas, como qualquer linha de espécie.
        expect(linha.findAll('.bar-linha')).toHaveLength(3)
        expect(linha.findAll('.bar-linha')[2]!.find('.bar-fill').classes()).toContain('bar-earn')
        // D67: a linha do anúncio recebe "+ gasto / + ganho" (lançamento no
        // próprio anúncio) e, desde 2026-10-23, também "+ hr trabalhada" —
        // o anúncio virou alvo de horas (produto_venda_id).
        await linha.find('.processos-toggle').trigger('click')
        await nextTick()
        expect(linha.find('.atv-add-row').exists()).toBe(true)
        expect(linha.find('[data-test="btn-horas"]').exists()).toBe(true)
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

describe('GastosResumo — renomear atividade: carrossel de fotos', () => {
    // Same shape Mercado's edit-anúncio modal has: the modal opens showing the
    // photos the atividade already has, so they can be reviewed and removed —
    // not just added to.
    const COM_FOTOS = {
        ...RESUMO,
        atividades: [
            { ...LANC_FEIRA_NOVA, imagens: [{ id: 'f1', url: 'https://x/1.jpg' }] },
            { ...LANC_FEIRA_LEGADA, imagens: [{ id: 'f2', url: 'https://x/2.jpg' }] },
            LANC_FRETE,
        ],
    }
    const mockWith = (resumo: unknown) => {
        apiMock.get.mockImplementation(async (url: string) => {
        // Lente de grupo: o store de permissões consulta isto ao trocar de lente;
        // sem resposta ele falha fechado e a tela vira somente-leitura.
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo')) return ok(resumo)
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    }

    // 2026-12-04: foto de gasto é comprovante — fica no lançamento, não sobe
    // para o carrossel do card. A foto do ganho segue entrando.
    it('card carousel skips gasto photos (comprovantes) and keeps ganho photos', async () => {
        mockWith(COM_FOTOS)
        const { state } = await mountResumo()
        const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
        const porTipo = (tipo: string) => feira.entries.filter((e: any) => e.tipo === tipo).flatMap((e: any) => e.imagens.map((f: any) => f.url))
        expect(porTipo('gasto').length).toBeGreaterThan(0)
        expect(feira.imagens).toEqual(porTipo('ganho'))
    })

    it('opens seeded with the photos already on the atividade', async () => {
        mockWith(COM_FOTOS)
        const { state } = await mountResumo()
        const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')

        state.abrirRenomearCategoria(feira)
        await nextTick()

        // Both photos, each tagged with the lançamento it hangs off so the ×
        // can detach it server-side.
        expect(state.renomearFotos).toEqual([
            { id: 'f1', url: 'https://x/1.jpg', lancamentoId: 'atv1' },
            { id: 'f2', url: 'https://x/2.jpg', lancamentoId: 'atv2' },
        ])
        // n-modal teleports its body out of the component, so read the document
        // rather than the wrapper. Compared as a sorted set because naive-ui's
        // `loop` both duplicates slides and renders the LAST one first, so DOM
        // order says nothing about the real order.
        const srcs = [...document.querySelectorAll('.novo-foto-slide img')]
            .map((el) => el.getAttribute('src'))
        expect([...new Set(srcs)].sort()).toEqual(['https://x/1.jpg', 'https://x/2.jpg'])
    })

    it('removing a seeded photo detaches it from its lançamento', async () => {
        mockWith(COM_FOTOS)
        const { state } = await mountResumo()
        state.abrirRenomearCategoria(state.atividadeCategorias.find((c: any) => c.nome === 'Feira'))
        await nextTick()

        await state.removerFotoRenomear(0)
        await flushPromises()

        expect(apiMock.delete).toHaveBeenCalledWith('/auth/gastos/atividades/atv1/imagens/f1')
        expect(state.renomearFotos.map((f: any) => f.id)).toEqual(['f2'])
    })

    it('opens empty for an atividade with no photos', async () => {
        mockWith(RESUMO)
        const { state } = await mountResumo()
        state.abrirRenomearCategoria(state.atividadeCategorias.find((c: any) => c.nome === 'Frete'))
        await nextTick()
        expect(state.renomearFotos).toEqual([])
    })
})

describe('GastosResumo — Novo gasto / Novo ganho', () => {
    // D75 (2026-10-31): o "+ gasto" do card não pendura em produção. Sem seletor
    // de atividade, sem lista de alvos; mesmo com um alvo deixado no estado, o
    // gasto vai como lançamento no produto/planta do card — nunca em /atividades/:id/gastos.
    it('gasto do card nunca vira gasto de produção, mesmo com alvo no estado (D75)', async () => {
        const { state, wrapper } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises()
        expect(apiMock.get.mock.calls.some((c: any[]) => String(c[0]).startsWith('/auth/gastos/alvos'))).toBe(false)
        expect(state.alvoOptions).toEqual([])
        expect(wrapper.text()).not.toContain('Sem atividade')
        state.lancForm.alvo = 'atividade:pl1'
        state.lancForm.titulo = 'adubo'
        state.lancForm.valor = 15
        await state.salvarLancamento()
        expect(apiMock.post).not.toHaveBeenCalledWith('/auth/atividades/pl1/gastos', expect.anything())
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades', {
            chave_envio: expect.any(String),
            tipo: 'gasto', nome: 'adubo', valor: 15, data_atividade: todayISO(),
            produto_artesanal_id: 'pa-tomate', produto_venda_id: null,
        })
        expect(state.showNovoGasto).toBe(false)
    })

    it('ganho do card ainda escolhe a produção (a lista de alvos é só dele)', async () => {
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'ganho')
        await flushPromises()
        expect(state.alvoOptions.map((o: any) => o.value)).toContain('atividade:pl1')
    })

    // 2026-10-24: comprovante já no "+ gasto" — a foto sobe antes, o id vai no POST.
    it('comprovante added in "+ gasto" goes as imagem_ids in the POST', async () => {
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises()
        expect(state.novoGastoFotos).toEqual([])
        state.novoGastoFotos.push({ id: 'img-1', url: 'https://x/nota.jpg' })
        state.lancForm.titulo = 'adubo'
        state.lancForm.valor = 15
        await state.salvarLancamento()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades', expect.objectContaining({
            tipo: 'gasto', nome: 'adubo', valor: 15, imagem_ids: ['img-1'],
        }))
        // Abrir de novo começa sem foto.
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises()
        expect(state.novoGastoFotos).toEqual([])
    })

    // 2026-10-19 → D75: o gasto não pendura em produção nenhuma. Salva só no
    // produto/planta e NUNCA cria uma atividade com o texto digitado.
    it('gasto digitado com um "alvo" livre não cria atividade: vai só no produto', async () => {
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises()
        state.lancForm.alvo = 'secagem nova'
        state.lancForm.titulo = 'sacaria'
        state.lancForm.valor = 9
        await state.salvarLancamento()
        expect(apiMock.post).not.toHaveBeenCalledWith('/auth/gastos/alvos/atividades', expect.anything())
        expect(apiMock.post).toHaveBeenCalledTimes(1)
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades', {
            chave_envio: expect.any(String),
            tipo: 'gasto', nome: 'sacaria', valor: 9, data_atividade: todayISO(),
            produto_artesanal_id: 'pa-tomate', produto_venda_id: null,
        })
        expect(state.showNovoGasto).toBe(false)
    })

    it('ganho no card de espécie é uma VENDA — POSTa quantidade × preço', async () => {
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'ganho')
        await flushPromises()
        // quantidade nasce em 1; digitar o total deriva o preço unitário.
        state.vendaCampo(state.lancForm, 'valor', 80)
        state.lancForm.titulo = 'venda na feira'
        await state.salvarLancamento()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades', expect.objectContaining({
            tipo: 'ganho', nome: 'venda na feira', valor: 80, quantidade: 1, valor_unitario: 80,
            produto_artesanal_id: 'pa-tomate',
        }))
    })

    // D75: antes, um alvo digitado no "+ gasto" criava uma produção nova e
    // pendurava o gasto nela. Agora o gasto nem olha o alvo: nada é criado.
    it('gasto com alvo digitado não cria produção nem pendura nela (D75)', async () => {
        const { state } = await mountResumo()
        apiMock.post.mockImplementation(async (url: string) =>
            url === '/auth/gastos/alvos/atividades' ? ok({ tipo: 'atividade', atividade_tipo: 'producao', id: 'proc-novo', rotulo: 'Produção (Secagem)', data: null }) : ok({ id: 'novo' }),
        )
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises()
        state.lancForm.alvo = 'Secagem' // typed tag, not an existing option
        state.lancForm.titulo = 'lenha'
        state.lancForm.valor = 5
        await state.salvarLancamento()
        expect(apiMock.post).not.toHaveBeenCalledWith('/auth/gastos/alvos/atividades', expect.anything())
        expect(apiMock.post).not.toHaveBeenCalledWith('/auth/atividades/proc-novo/gastos', expect.anything())
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades', expect.objectContaining({ tipo: 'gasto', nome: 'lenha', valor: 5, produto_artesanal_id: 'pa-tomate' }))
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
            chave_envio: expect.any(String),
            tipo: 'ganho', nome: 'venda de doces', categoria: 'Feira',
            processo_rotulo: 'Banca sul', valor: 22, data_atividade: todayISO(),
        })
    })
})

describe('GastosResumo — editar', () => {
    it('editing a lançamento PUTs tipo/nome/valor/data (+ venda zerada quando não há)', async () => {
        const { state } = await mountResumo()
        state.abrirEditarAtividade(LANC_FEIRA_NOVA)
        state.atividadeForm.valor = 12
        await state.salvarAtividade()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/gastos/atividades/atv1', {
            tipo: 'gasto', nome: 'barraca', valor: 12, data_atividade: '2026-03-01',
            quantidade: null, valor_unitario: null,
        })
    })

    it('renaming an atividade is a single PUT on the entity', async () => {
        const { state } = await mountResumo()
        const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
        state.abrirRenomearCategoria(feira)
        state.renomearForm.nome = 'Feira do bairro'
        await state.salvarRenomearCategoria()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/gastos/atividades-avulsas/av-feira', { nome: 'Feira do bairro' })
        expect(apiMock.put).toHaveBeenCalledTimes(1)
    })
})

describe('GastosResumo — horas trabalhadas (+ hr trabalhada)', () => {
    function comResumo(extra: Record<string, unknown>) {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, ...extra })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    }
    const COM_HORAS = {
        por_especie: [{
            ...RESUMO.por_especie[0], horas: 8, valor_hora: 8.75,
            registros_horas: [
                { id: 'h1', horas: 5, nota: 'capina', data_trabalho: '2026-02-03', atividade_id: 'co1', atividade: { id: 'co1', tipo: 'producao', subtipo: null, data: '2026-08-12T12:00:00.000Z' } },
                { id: 'h2', horas: 3, nota: null, data_trabalho: null, atividade_id: null, atividade: null },
            ],
        }],
    }

    it('na lente de grupo nenhuma superfície de horas aparece, mesmo com registros no payload (D42)', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            comResumo(COM_HORAS)
            const { wrapper } = await mountResumo()
            expect(wrapper.find('[data-test="especie-horas"]').exists()).toBe(false)
            expect(wrapper.find('.ordenar-valor-hora').exists()).toBe(false)
            await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
            await nextTick()
            expect(wrapper.find('[data-test="btn-horas"]').exists()).toBe(false)
            expect(wrapper.text()).not.toContain('Horas trabalhadas')
            expect(wrapper.text()).not.toContain('registro de horas')
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    it('sem horas, o card não mostra a linha de horas nem o R$/h', async () => {
        const { wrapper } = await mountResumo()
        expect(wrapper.find('[data-test="especie-horas"]').exists()).toBe(false)
        // O botão mora no drawer, ao lado de "+ Gasto"/"+ Ganho".
        await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
        await nextTick()
        expect(wrapper.find('[data-test="btn-horas"]').text()).toBe('+ horas')
    })

    it('mostra as horas do período e o R$/h derivado pelo servidor, fora dos totais', async () => {
        comResumo(COM_HORAS)
        const { wrapper } = await mountResumo()
        const linha = wrapper.find('[data-test="especie-horas"]')
        expect(linha.text()).toContain('8 h trabalhadas')
        expect(linha.text()).toContain(`${brl(8.75)}/h`)
        expect(linha.find('strong').classes()).toContain('val-earn')
        // Totais do card e do cabeçalho intactos.
        expect(wrapper.find('.especie-totais').text()).toContain(brl(70))
        expect(wrapper.find('.resumo-total').text()).toContain(brl(65))
    })

    it('R$/h negativo (produto no prejuízo) fica vermelho', async () => {
        comResumo({ por_especie: [{ ...RESUMO.por_especie[0], horas: 2, valor_hora: -5, registros_horas: [] }] })
        const { wrapper } = await mountResumo()
        expect(wrapper.find('[data-test="especie-horas"] strong').classes()).toContain('val-gasto')
    })

    it('+ hr trabalhada POSTa horas/data/nota com o alvo da linha; sem valor da hora', async () => {
        const { state } = await mountResumo()
        state.abrirNovoHoras(RESUMO.por_especie[0])
        expect(state.showHoras).toBe(true)
        state.horasForm.horas = 2.5
        state.horasForm.nota = 'embalar'
        await state.salvarHoras()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/horas', {
            chave_envio: expect.any(String),
            horas: 2.5, hora_inicio: null, hora_fim: null, nota: 'embalar', data_trabalho: todayISO(), produto_artesanal_id: 'pa-tomate',
        })
        // Nunca manda o outro alvo como null: o schema é xor e o Joi conta null como presente.
        expect(apiMock.post.mock.calls[0]![1]).not.toHaveProperty('produto_venda_id')
        expect(state.showHoras).toBe(false)
    })

    it('com início e fim, a duração sai do horário e os dois vão no POST', async () => {
        const { state } = await mountResumo()
        state.abrirNovoHoras(RESUMO.por_especie[0])
        state.horasForm.inicio = '08:00'
        state.horasForm.fim = '11:30'
        await nextTick()
        expect(state.horasForm.horas).toBe(3.5)
        await state.salvarHoras()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/horas', {
            chave_envio: expect.any(String),
            horas: 3.5, hora_inicio: '08:00', hora_fim: '11:30', nota: null, data_trabalho: todayISO(), produto_artesanal_id: 'pa-tomate',
        })
    })

    it('fim antes do início (ou só um dos dois) não salva', async () => {
        const { state } = await mountResumo()
        state.abrirNovoHoras(RESUMO.por_especie[0])
        state.horasForm.horas = 1
        state.horasForm.inicio = '14:00'
        state.horasForm.fim = '09:00'
        await state.salvarHoras()
        state.horasForm.fim = null
        await state.salvarHoras()
        expect(apiMock.post).not.toHaveBeenCalled()
    })

    it('não salva sem horas', async () => {
        const { state } = await mountResumo()
        state.abrirNovoHoras(RESUMO.por_especie[0])
        await state.salvarHoras()
        expect(apiMock.post).not.toHaveBeenCalled()
    })

    it('o drawer lista os registros; editar carrega o registro e faz PUT', async () => {
        comResumo(COM_HORAS)
        const { wrapper, state } = await mountResumo()
        await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
        await nextTick()
        // As horas agora são um TÓPICO colapsável como gastos/vendas — abre o
        // drawer pelo header com a badge "horas".
        const horasHeader = wrapper.findAll('.proc-header').find((h) => h.find('.proc-horas').exists())!
        expect(horasHeader.text()).toContain('Horas trabalhadas')
        await horasHeader.trigger('click')
        await nextTick()
        const itens = wrapper.findAll('.horas-item')
        expect(itens).toHaveLength(2)
        expect(itens[0]!.text()).toContain('5 h')
        expect(itens[0]!.text()).toContain('capina')
        state.abrirEditarHoras(COM_HORAS.por_especie[0], COM_HORAS.por_especie[0]!.registros_horas[0])
        expect(state.horasForm.editId).toBe('h1')
        expect(state.horasForm.horas).toBe(5)
        state.horasForm.horas = 6
        await state.salvarHoras()
        // D77 (2026-10-31): sem atividade_id — hora não se liga a produção.
        expect(apiMock.put).toHaveBeenCalledWith('/auth/gastos/horas/h1', { horas: 6, hora_inicio: null, hora_fim: null, nota: 'capina', data_trabalho: '2026-02-03' })
    })

    // 2026-10-31 (D77): hora não se liga a produção. O item não mostra nem
    // linka produção; o formulário não tem seletor de atividade nem consulta
    // os alvos; o POST vai só com o card.
    it('nenhum vínculo com produção: sem link no item, sem seletor, sem alvos, POST só com o card', async () => {
        comResumo(COM_HORAS)
        const { wrapper, state } = await mountResumo()
        await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
        await nextTick()
        const horasHeader = wrapper.findAll('.proc-header').find((h) => h.find('.proc-horas').exists())!
        await horasHeader.trigger('click')
        await nextTick()
        expect(wrapper.findAll('.horas-item')[0]!.find('[data-test="horas-atividade"]').exists()).toBe(false)
        state.abrirNovoHoras(RESUMO.por_especie[0])
        await flushPromises()
        expect(wrapper.find('[data-test="horas-atividade-select"]').exists()).toBe(false)
        expect(apiMock.get.mock.calls.some((c) => String(c[0]).startsWith('/auth/gastos/alvos'))).toBe(false)
        expect(state.horasForm).not.toHaveProperty('atividadeId')
        state.horasForm.horas = 1
        await state.salvarHoras()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/horas', {
            chave_envio: expect.any(String),
            horas: 1, hora_inicio: null, hora_fim: null, nota: null, data_trabalho: todayISO(), produto_artesanal_id: 'pa-tomate',
        })
    })

    it('apagar um registro faz DELETE direto (sem excluídos)', async () => {
        comResumo(COM_HORAS)
        const { state } = await mountResumo()
        state.abrirConfirmRemoverHoras('h2')
        expect(state.removerTexto).toContain('apagado de vez')
        await state.confirmarRemover()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/gastos/horas/h2')
        expect(state.showConfirmRemover).toBe(false)
    })
})

describe('GastosResumo — renomear produto artesanal no próprio card', () => {
    const PA_ROW = {
        especie_nome_popular: 'Geleia de amora',
        produto_artesanal_id: 'pa1', total: 0, count: 0, earned: 0,
        processos: [], vendas: [], atividades: [],
    }
    beforeEach(() => {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, por_especie: [...RESUMO.por_especie, PA_ROW] })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    })

    it('o lápis aparece em toda linha de produto artesanal (2026-11-05: a linha de espécie saiu)', async () => {
        const { wrapper } = await mountResumo()
        const linhas = wrapper.findAll('.especie-row')
        const tomate = linhas.find((r) => r.find('.especie-titulo').text() === 'Tomate')!
        const pa = linhas.find((r) => r.find('.especie-titulo').text() === 'Geleia de amora')!
        expect(tomate.find('[data-test="pa-renomear"]').exists()).toBe(true)
        expect(pa.find('[data-test="pa-renomear"]').exists()).toBe(true)
    })

    it('o lápis troca o título por um input; Salvar PUTa o nome e recarrega', async () => {
        const { wrapper } = await mountResumo()
        const pa = wrapper.findAll('.especie-row').find((r) => r.find('.especie-titulo').text() === 'Geleia de amora')!
        await pa.find('[data-test="pa-renomear"]').trigger('click')
        await nextTick()
        expect(pa.find('.especie-titulo').exists()).toBe(false)
        const input = pa.find('[data-test="pa-renomear-input"] input')
        expect((input.element as HTMLInputElement).value).toBe('Geleia de amora')
        await input.setValue('Geleia de amora da serra')
        await pa.find('[data-test="pa-renomear-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/produtos-artesanais/pa1/nome', { nome: 'Geleia de amora da serra' })
        // Recarrega o resumo e volta ao título.
        expect(apiMock.get.mock.calls.filter(([u]) => String(u).startsWith('/auth/gastos/resumo?') || u === '/auth/gastos/resumo').length).toBeGreaterThanOrEqual(2)
        // (a linha é re-renderizada pelo load — procura de novo)
        const paDepois = wrapper.findAll('.especie-row').find((r) => r.find('.especie-titulo').text() === 'Geleia de amora')!
        expect(paDepois).toBeDefined()
        expect(paDepois.find('[data-test="pa-renomear-input"]').exists()).toBe(false)
    })

    it('Cancelar volta ao título sem chamar a API', async () => {
        const { wrapper, state } = await mountResumo()
        const pa = wrapper.findAll('.especie-row').find((r) => r.find('.especie-titulo').text() === 'Geleia de amora')!
        await pa.find('[data-test="pa-renomear"]').trigger('click')
        await nextTick()
        state.cancelarRenomearPa()
        await nextTick()
        expect(pa.find('.especie-titulo').text()).toBe('Geleia de amora')
        expect(apiMock.put).not.toHaveBeenCalled()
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

    it('removing an atividade DELETEs the entity once (lançamentos vão junto no backend)', async () => {
        const { state } = await mountResumo()
        const feira = state.atividadeCategorias.find((c: any) => c.nome === 'Feira')
        state.abrirConfirmRemoverCategoria(feira)
        await state.confirmarRemover()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/gastos/atividades-avulsas/av-feira')
        expect(apiMock.delete).toHaveBeenCalledTimes(1)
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
        // D75: só lançamentos na lixeira (os gastos de produção saíram).
        expect(state.excluidos.atividades).toHaveLength(1)
        await state.restaurar('xa1')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades/xa1/restore')
        expect(state.excluidos.atividades).toHaveLength(0)
    })
})

describe('GastosResumo — lente de grupo: tag "Cadastrado por" nos itens', () => {
    const ANA = { id: 'u-ana', username_slug: 'ana-vendedora', nome: 'Ana' }
    const COM_AUTORES = {
        por_especie: [{
            ...RESUMO.por_especie[0],
            atividades: [{ ...LANC_ESPECIE, created_at: '2026-02-03T12:00:00.000Z', creator: ANA }],
            horas: 5, valor_hora: 14,
            registros_horas: [{ id: 'h1', horas: 5, nota: 'capina', data_trabalho: '2026-02-03', atividade_id: null, atividade: null, created_at: '2026-02-04T12:00:00.000Z', creator: ANA }],
        }],
    }
    function comResumo(extra: Record<string, unknown>) {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, ...extra })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    }
    async function abrirTudo(wrapper: VueWrapper) {
        await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
        await nextTick()
        // Só os drawers INTERNOS (gastos / lançamentos / horas) — o "Detalhes"
        // externo já abriu pelo toggle; clicar de novo o fecharia.
        for (const h of wrapper.findAll('.especie-processos .n-collapse-item__header-main')) await h.trigger('click')
        await nextTick()
        await nextTick()
    }

    it('sob a lente, o lançamento mostra quem cadastrou e quando', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            comResumo(COM_AUTORES)
            const { wrapper } = await mountResumo()
            await abrirTudo(wrapper)
            const tags = wrapper.findAll('[data-test="cadastrado-por"]')
            // Só o lançamento (D75: sem gasto de produção). Horas não aparecem na
            // lente de grupo (D42), então a tag "Registradas por" não existe aqui.
            expect(tags.length).toBe(1)
            const textos = tags.map((t) => t.text())
            expect(textos.filter((t) => t.startsWith('Cadastrado por')).length).toBe(1)
            for (const t of textos) expect(t).toContain('@ana-vendedora')
            // Data E hora do cadastro, no fuso local — o teste usa o mesmo
            // toLocaleString do componente para não depender do fuso da máquina.
            const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
            expect(textos.some((t) => t.includes(quando('2026-02-03T12:00:00.000Z')))).toBe(true)
            expect(quando('2026-02-03T12:00:00.000Z')).toMatch(/\d{2}\/\d{2}\/\d{2},? \d{2}:\d{2}/)
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    it('na lente pessoal a tag não aparece, mesmo com creator no payload', async () => {
        comResumo(COM_AUTORES)
        const { wrapper } = await mountResumo()
        await abrirTudo(wrapper)
        expect(wrapper.findAll('[data-test="cadastrado-por"]').length).toBe(0)
    }, 20000)
})

describe('GastosResumo — lente de grupo: responsável ("de quem é", D42)', () => {
    const CIDA = { id: 'p-cida', nome: 'Dona Cida', sem_conta: true }
    const COM_RESPONSAVEL = {
        por_especie: [{
            ...RESUMO.por_especie[0],
            atividades: [{ ...LANC_ESPECIE, responsavel: CIDA }],
        }],
    }
    function comResumo(extra: Record<string, unknown>) {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url === '/auth/grupos/g1/pessoas') return ok([{ id: 'p-cida', nome: 'Dona Cida', sem_conta: true, usuario_id: null, usuario: null }])
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, ...extra })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            if (url.startsWith('/auth/gastos/excluidos')) return ok(EXCLUIDOS)
            return fail({})
        })
    }

    it('sob a lente, o item com responsável mostra "De Dona Cida"; sem responsável, nada', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            comResumo(COM_RESPONSAVEL)
            const { wrapper } = await mountResumo()
            await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
            await nextTick()
            for (const h of wrapper.findAll('.especie-processos .n-collapse-item__header-main')) await h.trigger('click')
            await nextTick(); await nextTick()
            const tags = wrapper.findAll('[data-test="responsavel-tag"]')
            expect(tags.length).toBe(1)
            // Foto (iniciais, sem conta) + nome — o mesmo avatar do cabeçalho do card.
            expect(tags[0]!.find('.pessoa-avatar').exists()).toBe(true)
            expect(tags[0]!.text()).toContain('Dona Cida')
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)

    it('sob a lente, + Gasto envia responsavel_pessoa_id; na lente pessoal o campo nem vai', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            comResumo({})
            const { state } = await mountResumo()
            state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
            await flushPromises()
            state.lancForm.titulo = 'lenha'
            state.lancForm.valor = 9
            state.lancForm.responsavelPessoaId = 'p-cida'
            await state.salvarLancamento()
            // D75: gasto do card = lançamento no produto/planta, com o responsável.
            expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades', expect.objectContaining({
                tipo: 'gasto', nome: 'lenha', valor: 9, responsavel_pessoa_id: 'p-cida',
            }))
        } finally {
            setGrupoContexto(null)
        }
        // Lente pessoal: sem o campo.
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises()
        state.lancForm.titulo = 'adubo'
        state.lancForm.valor = 15
        await state.salvarLancamento()
        const ultimo = apiMock.post.mock.calls[apiMock.post.mock.calls.length - 1]!
        expect(ultimo[0]).toBe('/auth/gastos/atividades')
        expect(ultimo[1]).toMatchObject({ tipo: 'gasto', nome: 'adubo', valor: 15 })
        expect(ultimo[1]).not.toHaveProperty('responsavel_pessoa_id')
    }, 20000)
})

// Etiquetas (2026-10-26): o card do anúncio mostra as suas; "Por etiqueta"
// soma por categoria e, tocado, filtra a lista.
describe('GastosResumo — etiquetas', () => {
    it('mostra os chips no card do anúncio, um card por etiqueta com a soma, e o filtro por etiqueta', async () => {
        const base = RESUMO.por_especie[0]!
        const doces = { id: 'tag-doces', nome: 'Doces' }
        const festa = { id: 'tag-festa', nome: 'Festa' }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({
                ...RESUMO,
                por_especie: [
                    { ...base, especie_nome_popular: 'Brigadeiro', produto_row_id: 'pv-1', total: 10, earned: 100, tags: [doces, festa], responsaveis: [] },
                    { ...base, especie_nome_popular: 'Beijinho', produto_row_id: 'pv-2', total: 5, earned: 40, tags: [doces], responsaveis: [] },
                    { ...base, produto_artesanal_id: 'pa-x', especie_nome_popular: 'Tomate', produto_row_id: null, total: 30, earned: 100, responsaveis: [] },
                ],
                atividades: [], atividades_avulsas: [],
            })
            return ok([])
        })
        const { wrapper, state } = await mountResumo()
        // Chips no card do anúncio; a linha de produto sem etiqueta não tem chip.
        const chips = wrapper.findAll('[data-test="linha-tag"]').map((c) => c.text())
        expect(chips).toEqual(['Doces', 'Festa', 'Doces'])
        // A visão "Por etiqueta" troca a lista por um card por etiqueta, no desenho
        // do card de produto: Doces = 2 cards, ganhos 140, gastos 15 (saldo por padrão: Doces primeiro).
        expect(wrapper.findAll('[data-test="tag-card"]').length).toBe(0)
        await wrapper.find('[data-test="visao-etiquetas"]').trigger('click')
        await flushPromises()
        expect(wrapper.findAll('[data-test="card-produto"]').length).toBe(0)
        const cards = wrapper.findAll('[data-test="tag-card"]')
        expect(cards.map((c) => c.find('.tag-card-nome').text())).toEqual(['Doces', 'Festa'])
        const texto = cards[0]!.text().replace(/\u00a0/g, ' ') // o formatador usa espaço duro no R$
        expect(texto).toContain('2 cards')
        expect(texto).toContain('R$ 140,00')
        expect(texto).toContain('R$ 15,00')
        expect(cards[0]!.find('[data-test="donos-linha"]').exists()).toBe(true)
        // "Ver os produtos desta etiqueta" em Festa: volta à lista, só o Brigadeiro; "ver tudo" desfaz.
        await wrapper.get('[data-test="buscar-lista"] input').setValue('festa')
        expect(wrapper.findAll('.tag-card-nome').map(c => c.text())).toEqual(['Festa'])
        await wrapper.get('[data-test="tag-card-ver"]').trigger('click')
        await flushPromises()
        expect(state.visaoLista).toBe('produtos')
        expect(state.tagFiltro).toBe('tag-festa')
        expect(wrapper.find('[data-test="tags-filtro-aviso"]').text()).toContain('Festa')
        expect(wrapper.findAll('[data-test="card-produto"]').length).toBe(1)
        await wrapper.find('[data-test="tags-filtro-limpar"]').trigger('click')
        await flushPromises()
        expect(wrapper.findAll('[data-test="card-produto"]').length).toBe(3)
        wrapper.unmount()
    })
})

// 2026-11-29: a etiqueta do card tem o seu ✕ à vista — tirar uma etiqueta não
// pode depender de entrar em "+ adicionar etiqueta".
describe('GastosResumo — tirar etiqueta direto do card', () => {
    it('etiqueta própria do card tem ✕; tocar nele grava sem ela e avisa "Etiqueta removida"; a que vem de um anúncio não tem ✕', async () => {
        const base = RESUMO.por_especie[0]!
        const d = { id: 'tag-d', nome: 'd' }
        const curso = { id: 'tag-curso', nome: 'Curso' }
        const doAnuncio = { id: 'tag-an', nome: 'Feira' }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({ ...RESUMO, por_especie: [
                { ...base, produto_artesanal_id: 'pa-x', especie_nome_popular: 'Dev', produto_row_id: null, total: 30, earned: 100, responsaveis: [], tags: [d, curso, doAnuncio], tags_proprias: [d, curso] },
            ], atividades: [], atividades_avulsas: [] })
            return ok([])
        })
        const { wrapper } = await mountResumo()
        const chips = wrapper.findAll('[data-test="linha-tag"]')
        expect(chips.map((c) => c.find('.n-tag__content').text())).toEqual(['d', 'Curso', 'Feira'])
        expect(chips.map((c) => c.find('.n-tag__close').exists())).toEqual([true, true, false])

        // O servidor demora: a etiqueta some do card na hora, sem esperar a resposta.
        let responder: (v: unknown) => void = () => {}
        apiMock.put.mockImplementation(() => new Promise((r) => { responder = r }))
        await chips[0]!.find('.n-tag__close').trigger('click')
        await nextTick()
        expect(wrapper.findAll('[data-test="linha-tag"]').map((c) => c.find('.n-tag__content').text())).toEqual(['Curso', 'Feira'])
        // A recarga depois de gravar também demora: o card continua montado
        // (sem trocar a lista pelo "carregando"), então a rolagem não se perde.
        apiMock.get.mockImplementation((url: string) => url.startsWith('/auth/gastos/resumo') ? new Promise(() => {}) : Promise.resolve(ok([])))
        const cardAntes = wrapper.find('[data-test="card-produto"]').element
        responder(ok({ tags: [curso] }))
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/produtos-artesanais/pa-x/tags', { tags: ['Curso'] })
        expect(wrapper.find('[data-test="card-produto"]').element).toBe(cardAntes)
        // O ✕ não liga o filtro por etiqueta (o toque na etiqueta em si liga).
        expect(wrapper.find('[data-test="tags-filtro-aviso"]').exists()).toBe(false)
        wrapper.unmount()
    }, 20000)
})
