import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider } from 'naive-ui'
import GastosResumo from '../GastosResumo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// Router mínimo: o componente usa useRouter() para levar ao perfil público do
// entregador (/u/:slug). Memory history — nada de URL real no jsdom.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/u/:slug', name: 'user-profile', component: { template: '<div />' } },
        { path: '/atividades/:atividadeId', name: 'atividade-detail', component: { template: '<div />' } },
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
// One species row (gastos 30 / ganhos 100 → saldo +70) with a processo item
// and a species-attached lançamento; standalone atividades: "Feira" groups a
// new-style entry (categoria set, own title) with a legacy entry (categoria
// null, nome doubles as category) → gasto 10 + ganho 40 → saldo +30; and
// "Frete" is a lone negative category (gasto 25 → saldo −25).
const PROCESSO = {
    tipo: 'atividade', atividade_tipo: 'producao', alvo_id: 'pl1', especie_id: 'esp1', especie_nome: 'Solanum lycopersicum',
    data: '2026-01-05', rotulo: 'Produção', total: 30,
    itens: [{ id: 'g1', nome: 'sementes', valor: 30, descricao: null, data_gasto: '2026-01-06' }],
}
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
    compras: [{ compra_id: 'e1111111-0000-0000-0000-000000000000', data: '2026-08-03T12:00:00.000Z', quantidade: 3, receita: 60 }],
}
const RESUMO = {
    total_geral: 65, total_earned: 140, from: null, to: null,
    por_especie: [{
        especie_id: 'esp1', especie_nome: 'Solanum lycopersicum', especie_nome_popular: 'Tomate',
        produto_artesanal_id: null, total: 30, count: 1, earned: 100,
        processos: [PROCESSO], vendas: [VENDA_PRODUTO], atividades: [LANC_ESPECIE],
    }],
    atividades: [LANC_FEIRA_NOVA, LANC_FEIRA_LEGADA, LANC_FRETE],
    atividades_avulsas: AVULSAS,
}
const ALVOS = [
    { tipo: 'atividade', atividade_tipo: 'producao', id: 'pl1', rotulo: 'Produção', data: '2026-01-05T12:00:00.000Z' },
    { tipo: 'atividade', atividade_tipo: 'producao', id: 'co1', rotulo: 'Produção', data: null },
    { tipo: 'planta', id: 'pt1', rotulo: 'Tomateiro do quintal', data: null },
]
const EXCLUIDOS = {
    gastos: [{ id: 'xg1', nome: 'adubo', valor: 12, data_gasto: null, deleted_at: '2026-07-01', alvo_tipo: 'atividade' }],
    atividades: [{ id: 'xa1', tipo: 'ganho', nome: 'encomenda', valor: 55, data_atividade: null, deleted_at: '2026-07-02' }],
}

const Host = defineComponent({
    components: { NMessageProvider, GastosResumo },
    template: '<n-message-provider><gastos-resumo /></n-message-provider>',
})

async function mountResumo(): Promise<{ wrapper: VueWrapper; state: any }> {
    const wrapper = mount(Host, { global: { plugins: [naive, router] } })
    await flushPromises()
    const state = (wrapper.findComponent(GastosResumo).vm as any).$.setupState
    return { wrapper, state }
}

const MINHA_PARTE_VAZIA = {
    produtos: [], totais: { vendido: 0, quinhao: 0, grupo: 0, plataforma: 0, gastos: 0, saldo: 0 },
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
                    { ...base, especie_id: 'esp2', especie_nome: 'Capsicum annuum', especie_nome_popular: 'Pimenta', horas: 2, valor_hora: 35 },
                    { ...base, especie_id: 'esp3', especie_nome: 'Mentha spicata', especie_nome_popular: 'Hortelã', horas: 1, valor_hora: 80 },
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
        expect(wrapper.find('.resumo-periodo').text()).toBe('no período selecionado')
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
        produtos: [{
            post_id: 'p1111111-0000-0000-0000-000000000000', titulo: 'Queijo colonial', unidades: 2,
            vendido: 40, quinhao: 34, parte_grupo: 6, parte_plataforma: 0, gastos_producao: 12, saldo: 22,
            imagens: ['https://x/queijo.jpg'],
            compras: [{
                compra_id: 'd1111111-0000-0000-0000-000000000000', data: '2026-08-09T12:00:00.000Z',
                quantidade: 2, vendido: 40, quinhao: 34, parte_grupo: 6, parte_plataforma: 0,
            }],
        }],
        totais: { vendido: 40, quinhao: 34, grupo: 6, plataforma: 0, gastos: 12, saldo: 22 },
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
    const barra = () => document.querySelector('#app-bottom-slot .bottom-action-bar')

    it('personal lens: bottom bar carries the three add buttons and each opens the modal in its tipo', async () => {
        const { state } = await mountResumo()
        const bar = barra()!
        expect(bar).not.toBeNull()
        expect(bar.classList.contains('lens-grupo')).toBe(false)
        const botoes = [...bar.querySelectorAll('.bottom-action-btn')]
        expect(botoes.map((b) => b.textContent!.trim())).toEqual(['+ produto', '+ atividade', '+ espécie cultivada'])
        ;(botoes[1] as HTMLElement).click()
        await nextTick()
        expect(state.showNovaAtividade).toBe(true)
        expect(state.novaAtividadeTipo).toBe('avulsa')
        ;(botoes[0] as HTMLElement).click()
        await nextTick()
        expect(state.novaAtividadeTipo).toBe('produto')
    })

    it('grupo lens: toggle pair + the lens-permitted add buttons, Finanças do grupo active', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            await mountResumo()
            const bar = barra()!
            expect(bar).not.toBeNull()
            expect(bar.classList.contains('lens-grupo')).toBe(true)
            const botoes = [...bar.querySelectorAll('.bottom-action-btn')]
            // Gestor (can_manage): além da alternância, os cadastros que a lente
            // permite — produto e espécie nascem do grupo (producao/gerenciar).
            expect(botoes.map((b) => b.textContent!.trim()))
                .toEqual(['Finanças do grupo', 'Minhas finanças', '+ produto', '+ atividade', '+ espécie cultivada'])
            expect(botoes[0]!.classList.contains('active')).toBe(true)
            expect(botoes[1]!.classList.contains('active')).toBe(false)
        } finally {
            setGrupoContexto(null)
        }
    })

    it('switching to Minhas finanças fetches the member slice and renders it', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            mockMinhaParte()
            const { wrapper } = await mountResumo()

            ;(barra()!.querySelectorAll('.bottom-action-btn')[1] as HTMLButtonElement).click()
            await flushPromises()

            // Default de 30 dias: a chamada leva o período na query.
            expect(apiMock.get).toHaveBeenCalledWith(expect.stringMatching(/^\/auth\/gastos\/resumo-minha-parte\?from=/))
            // Título acompanha a face ativa.
            expect(wrapper.find('.titulo-sticky-texto').text()).toBe('Minhas finanças')
            // Totais em duas linhas: a divisão da venda e, embaixo, a economia
            // pessoal do produtor (gastos contados + saldo), como na lente
            // pessoal.
            const caps = wrapper.findAll('.resumo-total .resumo-cap').map((c) => c.text())
            expect(caps).toEqual(['Vendido', 'Para o grupo', 'Meu quinhão', 'Gastos', 'Saldo'])
            const cols = wrapper.findAll('.resumo-total .resumo-col strong')
            expect(cols.map((c) => c.text())).toEqual([brl(40), brl(6), brl(34), brl(12), brl(22)])
            // Saldo positivo (34 − 12) em verde.
            expect(cols[4]!.classes()).toContain('val-earn')

            // Uma LINHA POR PRODUTO no idioma das linhas de espécie: título,
            // contagem de unidades, barras e totais rotulados.
            const linha = wrapper.find('.especie-row')
            expect(linha.find('.especie-titulo').text()).toBe('Queijo colonial')
            expect(linha.find('.especie-sci').text()).toBe('2 unidades vendidas')
            // Duas linhas de totais no produto: a divisão da venda e a
            // economia pessoal (gastos + saldo), como na lente pessoal.
            const capsProduto = linha.findAll('.totais-cap').map((c) => c.text())
            expect(capsProduto).toEqual(['Vendido', 'Grupo', 'Quinhão', 'Gastos', 'Saldo'])

            // Barras: grupo × quinhão (a divisão) e gasto × saldo (a economia
            // pessoal), escala pelo maior valor (40) — 6/40 → 15%, 34/40 →
            // 85%, 12/40 → 30% e saldo 22/40 → 55%.
            const barras = linha.findAll('.bar-linha')
            expect(barras).toHaveLength(4)
            expect(barras.map((b) => b.find('.bar-rotulo').text())).toEqual(['Grupo', 'Quinhão', 'Gasto', 'Saldo'])
            const fillGrupo = barras[0]!.find('.bar-fill')
            expect(fillGrupo.classes()).toContain('bar-gasto')
            expect(fillGrupo.attributes('style')).toContain('width: 15%')
            const fillQuinhao = barras[1]!.find('.bar-fill')
            expect(fillQuinhao.classes()).toContain('bar-earn')
            expect(fillQuinhao.attributes('style')).toContain('width: 85%')
            const fillGasto = barras[2]!.find('.bar-fill')
            expect(fillGasto.classes()).toContain('bar-gasto')
            expect(fillGasto.attributes('style')).toContain('width: 30%')
            const fillSaldo = barras[3]!.find('.bar-fill')
            expect(fillSaldo.classes()).toContain('bar-earn')
            expect(fillSaldo.attributes('style')).toContain('width: 55%')

            // Sem sobreposição de produção no fixture — nada de aviso.
            expect(wrapper.find('.minha-parte-aviso').exists()).toBe(false)

            // Foto do anúncio no card do produto (o carrossel com loop duplica
            // slides — basta A foto estar lá).
            const srcs = linha.findAll('.planta-carousel-slide img').map((i) => i.attributes('src'))
            expect(srcs).toContain('https://x/queijo.jpg')

            // As compras discriminadas vivem no "Detalhes" colapsável — mesmo
            // gesto das linhas de espécie da lente pessoal.
            expect(linha.find('.processos-toggle').text()).toBe('Detalhes (1 compra)')
            expect(linha.find('.minha-parte-pedido').exists()).toBe(false)
            await linha.find('.processos-toggle').trigger('click')
            await nextTick()
            const compra = linha.find('.minha-parte-pedido')
            expect(compra.exists()).toBe(true)
            expect(compra.text()).toContain('Pedido #d1111111')
            expect(compra.text()).toContain('2×')
            expect(compra.text()).toContain('separado para o grupo')
            expect(compra.text()).toContain('meu quinhão')

            // Entregas: paga com "+", pendente com "a receber".
            const entregas = wrapper.findAll('.frete-card').find((c) => c.text().includes('Minhas entregas na cidade'))!
            expect(entregas).toBeDefined()
            expect(entregas.text()).toContain('Pedido #d2222222')
            expect(entregas.text()).toContain('a receber')
            const saldo = entregas.find('.frete-saldo strong')
            expect(saldo.text()).toBe(brl(5))

            // O ledger do grupo (linhas de espécie) não está nesta face.
            expect(wrapper.find('.especie-saldo').exists()).toBe(false)
        } finally {
            setGrupoContexto(null)
        }
    }, 20000)
})

describe('GastosResumo — card de frete: saldo e extrato', () => {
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
        expect(pedidos[1]!.find('.frete-extrato-info').text()).toContain('entrega na cidade')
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
        const { wrapper, state } = await mountResumo()
        await wrapper.find('.frete-extrato-toggle').trigger('click')

        await wrapper.findAll('.frete-extrato-pedido')[0]!.trigger('click')
        expect(state.showPedidoFrete).toBe(true)
        expect(state.pedidoFrete.compra_id).toBe('c2222222-0000-0000-0000-000000000000')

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
        const { wrapper, state } = await mountResumo()
        await wrapper.find('.frete-extrato-toggle').trigger('click')
        await wrapper.findAll('.frete-extrato-pedido')[1]!.trigger('click')
        expect(state.pedidoFrete.compra_id).toBe('c1111111-0000-0000-0000-000000000000')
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
        const { wrapper, state } = await mountResumo()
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
        expect(state.showPedidoFrete).toBe(false)
        expect(router.currentRoute.value.fullPath).toBe('/u/maria-da-silva')
    })

    it('shows "postagem pendente" in the modal when the correios order was not posted yet', async () => {
        mockWith(FRETE)
        const { wrapper, state } = await mountResumo()
        await wrapper.find('.frete-extrato-toggle').trigger('click')
        await wrapper.findAll('.frete-extrato-pedido')[2]!.trigger('click')
        expect(state.pedidoFrete.compra_id).toBe('c3333333-0000-0000-0000-000000000000')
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
    it('lists one line per compra inside the venda drawer', async () => {
        const { wrapper } = await mountResumo()
        // Abre o "Detalhes" da linha da espécie…
        await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
        await nextTick()
        // …e o drawer da venda (o header com a badge "vendas").
        const vendaHeader = wrapper.findAll('.proc-header').find((h) => h.find('.proc-venda').exists())!
        expect(vendaHeader).toBeDefined()
        await vendaHeader.trigger('click')
        await nextTick()

        const linhas = wrapper.findAll('.venda-compra-linha')
        expect(linhas).toHaveLength(1)
        expect(linhas[0]!.text()).toContain('Pedido #e1111111')
        expect(linhas[0]!.text()).toContain('3×')
        expect(linhas[0]!.find('.val-earn').text()).toBe(brl(60))
    })

    it('a produto sold without species link gets its own bar-graph row', async () => {
        // Antes, vendas sem vínculo desabavam todas num "outros produtos" só.
        const PROD_ROW = {
            especie_id: null, especie_nome: null, especie_nome_popular: 'Mel da serra',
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
        // Sem espécie/PA não há onde pendurar lançamentos manuais — os botões
        // "+ Gasto/+ Ganho" da linha não aparecem.
        await linha.find('.processos-toggle').trigger('click')
        await nextTick()
        expect(linha.find('.atv-add-row').exists()).toBe(false)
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

describe('GastosResumo — "+ Atividade" cria a categoria como entidade', () => {
    it('POSTa a atividade avulsa e a linha (zerada) vem do resumo', async () => {
        const { wrapper, state } = await mountResumo()
        state.abrirNovaAtividade()
        state.novaAtividadeNome = 'Transporte'
        // O reload pós-criação devolve a entidade nova no resumo.
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.startsWith('/auth/gastos/resumo-minha-parte')) return ok(MINHA_PARTE_VAZIA)
            if (url.startsWith('/auth/gastos/resumo')) return ok({
                ...RESUMO,
                atividades_avulsas: [...AVULSAS, { id: 'av-novo', nome: 'Transporte', imagens: [] }],
            })
            if (url.startsWith('/auth/gastos/alvos')) return ok(ALVOS)
            return fail({})
        })
        await state.criarAtividade()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades-avulsas', {
            nome: 'Transporte', imagem_ids: undefined,
        })
        const nova = state.atividadeCategorias.find((c: any) => c.nome === 'Transporte')
        expect(nova).toMatchObject({ nome: 'Transporte', avulsaId: 'av-novo', gasto: 0, ganho: 0, entries: [] })
        expect(wrapper.text()).toContain('Transporte')
    })

    it('does not duplicate an existing category (case-insensitive)', async () => {
        const { state } = await mountResumo()
        state.abrirNovaAtividade()
        state.novaAtividadeNome = 'FEIRA'
        await state.criarAtividade()
        await flushPromises()
        const feiras = state.atividadeCategorias.filter((c: any) => c.nome.toLowerCase() === 'feira')
        expect(feiras).toHaveLength(1)
    })
})

describe('GastosResumo — Novo gasto / Novo ganho', () => {
    it('gasto linked to an existing processo POSTs a real gasto row on it', async () => {
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises() // alvos load
        expect(state.alvoOptions.map((o: any) => o.value)).toContain('atividade:pl1')
        state.lancForm.alvo = 'atividade:pl1'
        state.lancForm.titulo = 'adubo'
        state.lancForm.valor = 15
        await state.salvarLancamento()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/atividades/pl1/gastos', {
            nome: 'adubo', valor: 15, data_gasto: todayISO(),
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
            especie_id: 'esp1',
        }))
    })

    it('a typed-new alvo first creates a fabricação (atividade), then attaches the gasto to it', async () => {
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
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/alvos/atividades', {
            titulo: 'Secagem', especie_id: 'esp1', produto_artesanal_id: null,
        })
        expect(apiMock.post).toHaveBeenCalledWith('/auth/atividades/proc-novo/gastos', {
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

    it('editing a processo gasto item PUTs to its per-target endpoint', async () => {
        const { state } = await mountResumo()
        state.abrirEditarGasto(PROCESSO, PROCESSO.itens[0])
        state.gastoForm.nome = 'sementes crioulas'
        await state.salvarGasto()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/atividades/pl1/gastos/g1', {
            nome: 'sementes crioulas', valor: 30, descricao: null, data_gasto: '2026-01-06',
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
        expect(wrapper.find('[data-test="btn-horas"]').text()).toBe('+ hr trabalhada')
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
            horas: 2.5, nota: 'embalar', data_trabalho: todayISO(), especie_id: 'esp1',
        })
        // Nunca manda o outro alvo como null: o schema é xor e o Joi conta null como presente.
        expect(apiMock.post.mock.calls[0]![1]).not.toHaveProperty('produto_artesanal_id')
        expect(state.showHoras).toBe(false)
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
        expect(apiMock.put).toHaveBeenCalledWith('/auth/gastos/horas/h1', { horas: 6, nota: 'capina', data_trabalho: '2026-02-03', atividade_id: 'co1' })
    })

    it('o registro ligado a uma atividade mostra "Produção · data" com link para /atividades/:id', async () => {
        comResumo(COM_HORAS)
        const { wrapper } = await mountResumo()
        await wrapper.findAll('.processos-toggle')[0]!.trigger('click')
        await nextTick()
        const horasHeader = wrapper.findAll('.proc-header').find((h) => h.find('.proc-horas').exists())!
        await horasHeader.trigger('click')
        await nextTick()
        const itens = wrapper.findAll('.horas-item')
        const link = itens[0]!.find('[data-test="horas-atividade"]')
        expect(link.exists()).toBe(true)
        expect(link.text()).toBe('Produção · 12/08/26')
        expect(link.attributes('href')).toBe('/atividades/co1')
        expect(itens[1]!.find('[data-test="horas-atividade"]').exists()).toBe(false)
    })

    it('o seletor de atividade do formulário só lista alvos do tipo atividade', async () => {
        const { state } = await mountResumo()
        state.abrirNovoHoras(RESUMO.por_especie[0])
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/gastos/alvos?especie_id=esp1')
        expect(state.horasAtividadeOptions).toEqual([
            { label: 'Produção · 05/01/26', value: 'pl1' },
            { label: 'Produção', value: 'co1' },
        ])
    })

    it('+ hr trabalhada com atividade escolhida manda atividade_id junto', async () => {
        const { state } = await mountResumo()
        state.abrirNovoHoras(RESUMO.por_especie[0])
        await flushPromises()
        state.horasForm.horas = 1
        state.horasForm.atividadeId = 'co1'
        await state.salvarHoras()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/horas', {
            horas: 1, nota: null, data_trabalho: todayISO(), especie_id: 'esp1', atividade_id: 'co1',
        })
    })

    it('editar e limpar a atividade manda atividade_id: null (desvincula)', async () => {
        comResumo(COM_HORAS)
        const { state } = await mountResumo()
        state.abrirEditarHoras(COM_HORAS.por_especie[0], COM_HORAS.por_especie[0]!.registros_horas[0])
        expect(state.horasForm.atividadeId).toBe('co1')
        state.horasForm.atividadeId = null
        await state.salvarHoras()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/gastos/horas/h1', { horas: 5, nota: 'capina', data_trabalho: '2026-02-03', atividade_id: null })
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
        especie_id: null, especie_nome: null, especie_nome_popular: 'Geleia de amora',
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

    it('o lápis só aparece na linha do produto artesanal, não na de espécie', async () => {
        const { wrapper } = await mountResumo()
        const linhas = wrapper.findAll('.especie-row')
        const especie = linhas.find((r) => r.find('.especie-titulo').text() === 'Tomate')!
        const pa = linhas.find((r) => r.find('.especie-titulo').text() === 'Geleia de amora')!
        expect(especie.find('[data-test="pa-renomear"]').exists()).toBe(false)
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

    it('removing a processo gasto item DELETEs on its per-target endpoint', async () => {
        const { state } = await mountResumo()
        state.abrirConfirmRemoverGasto(PROCESSO, PROCESSO.itens[0])
        await state.confirmarRemover()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/atividades/pl1/gastos/g1')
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
        expect(state.excluidos.gastos).toHaveLength(1)
        await state.restaurar('gasto', 'xg1')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/xg1/restore')
        expect(state.excluidos.gastos).toHaveLength(0)
        await state.restaurar('atividade', 'xa1')
        expect(apiMock.post).toHaveBeenCalledWith('/auth/gastos/atividades/xa1/restore')
        expect(state.excluidos.atividades).toHaveLength(0)
    })
})

describe('GastosResumo — lente de grupo: tag "Cadastrado por" nos itens', () => {
    const ANA = { id: 'u-ana', username_slug: 'ana-vendedora', nome: 'Ana' }
    const COM_AUTORES = {
        por_especie: [{
            ...RESUMO.por_especie[0],
            processos: [{ ...PROCESSO, itens: [{ ...PROCESSO.itens[0], created_at: '2026-01-07T12:00:00.000Z', creator: ANA }] }],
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

    it('sob a lente, gasto, lançamento e horas mostram quem cadastrou e quando', async () => {
        try {
            setGrupoContexto({ id: 'g1', nome: 'Associação Teste' })
            comResumo(COM_AUTORES)
            const { wrapper } = await mountResumo()
            await abrirTudo(wrapper)
            const tags = wrapper.findAll('[data-test="cadastrado-por"]')
            // Gasto + lançamento. Horas não aparecem na lente de grupo (D42),
            // então a tag "Registradas por" não existe aqui.
            expect(tags.length).toBe(2)
            const textos = tags.map((t) => t.text())
            expect(textos.filter((t) => t.startsWith('Cadastrado por')).length).toBe(2)
            for (const t of textos) expect(t).toContain('@ana-vendedora')
            // Data E hora do cadastro, no fuso local — o teste usa o mesmo
            // toLocaleString do componente para não depender do fuso da máquina.
            const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
            expect(textos.some((t) => t.includes(quando('2026-01-07T12:00:00.000Z')))).toBe(true)
            expect(textos.some((t) => t.includes(quando('2026-02-03T12:00:00.000Z')))).toBe(true)
            expect(quando('2026-01-07T12:00:00.000Z')).toMatch(/\d{2}\/\d{2}\/\d{2},? \d{2}:\d{2}/)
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
            processos: [{ ...PROCESSO, itens: [{ ...PROCESSO.itens[0], responsavel: CIDA }] }],
            atividades: [{ ...LANC_ESPECIE, responsavel: null }],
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
            expect(tags[0]!.text()).toBe('DeDona Cida')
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
            state.lancForm.alvo = 'atividade:pl1'
            state.lancForm.titulo = 'lenha'
            state.lancForm.valor = 9
            state.lancForm.responsavelPessoaId = 'p-cida'
            await state.salvarLancamento()
            expect(apiMock.post).toHaveBeenCalledWith('/auth/atividades/pl1/gastos', {
                nome: 'lenha', valor: 9, data_gasto: todayISO(), responsavel_pessoa_id: 'p-cida',
            })
        } finally {
            setGrupoContexto(null)
        }
        // Lente pessoal: sem o campo.
        const { state } = await mountResumo()
        state.abrirLancamentoGrupo(RESUMO.por_especie[0], 'gasto')
        await flushPromises()
        state.lancForm.alvo = 'atividade:pl1'
        state.lancForm.titulo = 'adubo'
        state.lancForm.valor = 15
        await state.salvarLancamento()
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/atividades/pl1/gastos', {
            nome: 'adubo', valor: 15, data_gasto: todayISO(),
        })
    }, 20000)
})
