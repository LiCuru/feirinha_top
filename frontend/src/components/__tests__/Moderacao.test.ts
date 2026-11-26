import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider } from 'naive-ui'
import Moderacao from '../../views/Moderacao.vue'

// Router mínimo: a tela usa useRouter() (abrir produto) e <router-link> para
// o perfil público (/u/:slug). Memory history — nada de URL real no jsdom.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/u/:slug', name: 'user-profile', component: { template: '<div />' } },
        { path: '/g/:slug', name: 'grupo-publico', component: { template: '<div />' } },
        { path: '/produto/:id', name: 'produto', component: { template: '<div />' } },
    ],
})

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

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const fail = (body: unknown = {}) => ({ ok: false, json: async () => body })

// ── fixtures ─────────────────────────────────────────────────────────────────
const MOD = { id: 'mod1', username_slug: 'moderadora', nome: 'Moderadora', avatar_url: null }
const DENUNCIADO = { id: 'u-den', username_slug: 'fulano', nome: 'Fulano Denunciado', avatar_url: null }
const DENUNCIANTE = { id: 'u-rep', username_slug: 'beltrana', nome: 'Beltrana', avatar_url: null }

const DENUNCIA_USUARIO = {
    id: 'den-u-1', produto_id: '', usuario_id: DENUNCIADO.id,
    usuario: DENUNCIADO, usuario_suspenso: false, denunciante: DENUNCIANTE,
    motivo: 'assedio', detalhe: 'mensagens insistentes', created_at: '2026-08-20T10:00:00.000Z',
    status: 'pendente', reviewer: null, reviewed_at: null, action_taken: null, review_nota: null,
}
const SUSPENSO = {
    usuario: { id: 'u-sus', username_slug: 'sicrano', nome: 'Sicrano Suspenso', avatar_url: null },
    suspenso_em: '2026-08-01T12:00:00.000Z', suspenso_motivo: 'golpe confirmado', suspenso_por: MOD,
}
const VENDEDOR_PENDENTE = {
    id: 'vend-1', usuario: DENUNCIADO, status: 'pendente', observacao: null,
    submitted_at: '2026-09-01T10:00:00.000Z', reviewed_at: null, reviewer: null, rejection_reason: null, documentos: [],
}
const SEMENTE_REVOGADA = {
    id: 'sem-1', usuario: DENUNCIADO, categoria: 'quilombola', status: 'revogada',
    observacao: null, submitted_at: '2026-06-01T10:00:00.000Z', reviewed_at: '2026-07-01T10:00:00.000Z',
    reviewer: MOD, rejection_reason: 'documento vencido', documentos: [],
    historico: [
        { id: 'h1', acao: 'aprovada', motivo: null, por: MOD, em: '2026-06-02T10:00:00.000Z' },
        { id: 'h2', acao: 'revogada', motivo: 'documento vencido', por: MOD, em: '2026-07-01T10:00:00.000Z' },
    ],
}

// 2026-10-26: a fila de grupos traz os dados fiscais do grupo e QUEM pediu
// (CPF mascarado, documento de identidade, vendedor aprovado?).
const GRUPO_FISCAL = { perfil_fiscal: 'mei_dispensado_pf', respondido: true, cnpj: '11.222.333/0001-81', razao_social: 'Maria MEI', mei: true, inscricao_estadual: null, inscricao_estadual_uf: null }
const SOLICITANTE_OK = { cpf_mascarado: '***.982.247-**', cpf_valido: true, vendedor_aprovado: true, identidade: { id: 'id-1', status: 'aprovada', arquivo_url: '/auth/moderacao/identidades/id-1/arquivo' } }
const GRUPO_PENDENTE = {
    id: 'grp-1', grupo: { id: 'g1', nome: 'Feirinha Top', username_slug: 'feirinha' }, grupo_fiscal: GRUPO_FISCAL,
    solicitante: DENUNCIANTE, solicitante_dados: SOLICITANTE_OK, status: 'pendente', observacao: null,
    submitted_at: '2026-10-25T10:00:00.000Z', reviewed_at: null, reviewer: null, rejection_reason: null, historico: [],
}
const GRUPO_SEM_IDENTIDADE = {
    ...GRUPO_PENDENTE, id: 'grp-2', grupo: { id: 'g2', nome: 'Ateliê Teste', username_slug: 'atelieteste' },
    solicitante_dados: { ...SOLICITANTE_OK, vendedor_aprovado: false, identidade: { id: 'id-2', status: 'pendente', arquivo_url: '/auth/moderacao/identidades/id-2/arquivo' } },
}

const Host = defineComponent({
    components: { NMessageProvider, Moderacao },
    template: '<n-message-provider><moderacao /></n-message-provider>',
})

async function mountModeracao(): Promise<{ wrapper: VueWrapper; state: any }> {
    const wrapper = mount(Host, { global: { plugins: [naive, router] } })
    await flushPromises()
    const state = (wrapper.findComponent(Moderacao).vm as any).$.setupState
    return { wrapper, state }
}

/** Os modais do Naive são teleportados para o body, não para o wrapper. */
const bodyTexto = () => document.body.textContent ?? ''
const botaoNoBody = (rotulo: string) =>
    [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === rotulo) as HTMLButtonElement | undefined

beforeEach(() => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/denuncias-usuarios')) return ok([DENUNCIA_USUARIO])
        if (url.startsWith('/auth/denuncias')) return ok([])
        if (url.startsWith('/auth/moderacao/usuarios/suspensos')) return ok([SUSPENSO])
        if (url.startsWith('/auth/vendedor/autorizacao')) return ok([VENDEDOR_PENDENTE])
        if (url.startsWith('/auth/moderacao/identidades')) return ok([])
        if (url.startsWith('/auth/grupo-vendedor/autorizacao')) return ok([])
        if (url.startsWith('/auth/sementes/autorizacao')) return ok([SEMENTE_REVOGADA])
        return fail({})
    })
    apiMock.post.mockResolvedValue(ok({}))
    // Alvos dos Teleports (título no TopMenu e barra inferior) — recriados por
    // teste para o conteúdo de montagens anteriores não vazar entre asserções.
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const slot = document.createElement('div')
        slot.id = id
        document.body.appendChild(slot)
    }
    // Modais teleportados de testes anteriores.
    document.body.querySelectorAll('.n-modal-container').forEach((el) => el.remove())
})

describe('Moderacao — aba Usuários', () => {
    it('lista a denúncia contra usuário com o nome do denunciado', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()

        const cards = wrapper.findAll('[data-test="den-usuario"]')
        expect(cards).toHaveLength(1)
        expect(cards[0]!.text()).toContain('Denúncia contra')
        expect(cards[0]!.text()).toContain('Fulano Denunciado')
        expect(cards[0]!.text()).toContain('Beltrana')
        wrapper.unmount()
    })

    it('"Procedente — Suspender" abre o modal de motivo e confirma via /review', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()

        const card = wrapper.find('[data-test="den-usuario"]')
        const suspender = card.findAll('button').find((b) => b.text().includes('Procedente — Suspender'))
        expect(suspender).toBeDefined()
        expect(bodyTexto()).not.toContain('Explique o motivo')
        await suspender!.trigger('click')
        await flushPromises()

        // Modal de motivo aberto, com o título da decisão e o resumo do que
        // vai acontecer com quem (é ele que confirma a ação).
        expect(state.showReasonModal).toBe(true)
        expect(bodyTexto()).toContain('Procedente — Usuário suspenso')
        expect(bodyTexto()).toContain('A conta de Fulano Denunciado será suspensa')
        const textarea = document.body.querySelector('.n-modal-container textarea, .n-modal textarea') as HTMLTextAreaElement | null
        expect(textarea).not.toBeNull()

        // Sem texto o Confirmar fica travado.
        const confirmar = botaoNoBody('Confirmar')
        expect(confirmar).toBeDefined()
        expect(confirmar!.disabled).toBe(true)

        textarea!.value = 'Assédio comprovado nas mensagens'
        textarea!.dispatchEvent(new Event('input'))
        await flushPromises()
        expect(state.reasonText).toBe('Assédio comprovado nas mensagens')
        expect(botaoNoBody('Confirmar')!.disabled).toBe(false)

        botaoNoBody('Confirmar')!.click()
        await flushPromises()

        expect(apiMock.post).toHaveBeenCalledWith(
            '/auth/denuncias-usuarios/den-u-1/review',
            { status: 'procedente', action_taken: 'suspender_usuario', nota: 'Assédio comprovado nas mensagens' },
        )
        expect(state.showReasonModal).toBe(false)
        wrapper.unmount()
    })

    it('no histórico, a conta suspensa aparece com o botão de reverter', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()
        // Em "Aprovar" as suspensões não aparecem.
        expect(wrapper.find('[data-test="suspenso"]').exists()).toBe(false)

        // Troca de modo pela barra inferior teleportada.
        const historicoBtn = [...document.querySelectorAll('#app-bottom-slot .bottom-action-btn')]
            .find((b) => b.textContent?.includes('Ver histórico')) as HTMLButtonElement
        historicoBtn.click()
        await flushPromises()
        expect(state.modo).toBe('historico')

        const suspenso = wrapper.find('[data-test="suspenso"]')
        expect(suspenso.exists()).toBe(true)
        expect(suspenso.text()).toContain('Sicrano Suspenso')
        expect(suspenso.text()).toContain('golpe confirmado')
        expect(suspenso.find('[data-test="usuario-reativar"]').exists()).toBe(true)
        wrapper.unmount()
    })
})

// F9 (2026-11-25): suspender uma conta direto, sem denúncia — a reclamação
// que chega de fora ("usaram meus dados nesta conta") não tem pedido de onde
// uma denúncia pudesse nascer.
describe('Moderacao — aba Usuários: suspender uma conta direto', () => {
    const ACHADA = {
        usuario: { id: 'u-falsa', username_slug: 'conta-falsa', nome: 'Conta Falsa', avatar_url: null },
        username_slug: 'conta-falsa', suspenso: false, conta_criada_em: '2026-11-01T10:00:00.000Z',
        anuncios_ativos: 2, vendas_em_aberto: 1,
    }

    it('busca pelo endereço, mostra quem é e suspende com motivo', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()
        const getPadrao = apiMock.get.getMockImplementation()!
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/moderacao/usuarios/buscar')) return ok(ACHADA)
            return getPadrao(url)
        })

        expect(wrapper.find('[data-test="suspender-direto"]').exists()).toBe(true)
        expect(wrapper.find('[data-test="suspender-resultado"]').exists()).toBe(false)
        state.buscaRef = 'https://feirinha.example/u/conta-falsa'
        await flushPromises()
        await wrapper.find('[data-test="suspender-buscar"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith(`/auth/moderacao/usuarios/buscar?ref=${encodeURIComponent('https://feirinha.example/u/conta-falsa')}`)

        const resultado = wrapper.find('[data-test="suspender-resultado"]')
        expect(resultado.text()).toContain('Conta Falsa')
        expect(resultado.text()).toContain('/u/conta-falsa')
        expect(resultado.text()).toContain('2 anúncio(s) no ar')
        expect(resultado.text()).toContain('1 venda(s) em aberto')

        await wrapper.find('[data-test="suspender-direto-botao"]').trigger('click')
        await flushPromises()
        expect(state.showReasonModal).toBe(true)
        expect(bodyTexto()).toContain('Suspender a conta')
        expect(bodyTexto()).toContain('A conta de Conta Falsa será suspensa')
        // D103: a tabela do que a suspensão da CONTA alcança aparece antes de confirmar.
        const tabela = document.body.querySelector('[data-test="suspensao-efeitos-usuario"]')
        expect(tabela?.textContent).toContain('O que acontece ao suspender a conta')
        expect(tabela?.textContent).toContain('Vendas com pagamento confirmado')
        expect(tabela?.textContent).toContain('Compras dela ainda não pagas')
        expect(document.body.querySelector('[data-test="suspensao-efeitos-grupo"]')).toBeNull()

        state.reasonText = 'Conta suspensa para verificação de identidade.'
        await flushPromises()
        botaoNoBody('Confirmar')!.click()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/moderacao/usuarios/u-falsa/suspender', { motivo: 'Conta suspensa para verificação de identidade.' })
        // Fecha, limpa a busca e recarrega a lista de suspensas.
        expect(state.showReasonModal).toBe(false)
        expect(wrapper.find('[data-test="suspender-resultado"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('conta já suspensa não oferece o botão; endereço que não existe avisa', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()
        const getPadrao = apiMock.get.getMockImplementation()!
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/moderacao/usuarios/buscar')) return ok({ ...ACHADA, suspenso: true })
            return getPadrao(url)
        })
        state.buscaRef = 'conta-falsa'
        await flushPromises()
        await wrapper.find('[data-test="suspender-buscar"]').trigger('click')
        await flushPromises()
        expect(wrapper.find('[data-test="suspender-resultado"]').text()).toContain('Já está suspensa')
        expect(wrapper.find('[data-test="suspender-direto-botao"]').exists()).toBe(false)

        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/moderacao/usuarios/buscar')) return { ok: false, status: 404, json: async () => ({ error: 'Usuário não encontrado' }) }
            return getPadrao(url)
        })
        state.buscaRef = 'nao-existe'
        await flushPromises()
        await wrapper.find('[data-test="suspender-buscar"]').trigger('click')
        await flushPromises()
        expect(wrapper.find('[data-test="suspender-resultado"]').exists()).toBe(false)
        expect(bodyTexto()).toContain('Nenhuma conta com esse endereço')
        wrapper.unmount()
    })
})

describe('Moderacao — aba Sementes crioulas', () => {
    it('autorização revogada no histórico mostra a trilha e o botão de reverter', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'autorizacoes'
        state.modo = 'historico'
        await flushPromises()

        const historico = wrapper.find('[data-test="sem-historico"]')
        expect(historico.exists()).toBe(true)
        const itens = historico.findAll('.historico-item')
        expect(itens).toHaveLength(2)
        expect(itens[0]!.text()).toContain('aprovada')
        expect(itens[1]!.text()).toContain('revogada')
        expect(itens[1]!.text()).toContain('documento vencido')

        expect(wrapper.find('[data-test="sem-reativar"]').exists()).toBe(true)
        expect(wrapper.find('[data-test="sem-reativar"]').text()).toContain('Reverter revogação')
        wrapper.unmount()
    })
})

describe('Moderacao — aba Vendedores', () => {
    it('"Aprovar" pede confirmação e só chama /aprovar depois do "Aprovar" do modal', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'vendedores'
        await flushPromises()

        const aprovar = wrapper.find('[data-test="vend-aprovar"]')
        expect(aprovar.exists()).toBe(true)
        await aprovar.trigger('click')
        await flushPromises()

        // Nada foi enviado ainda: o modal nomeia quem será aprovado.
        expect(apiMock.post).not.toHaveBeenCalled()
        expect(state.showConfirmModal).toBe(true)
        expect(bodyTexto()).toContain('Aprovar vendedor')
        expect(bodyTexto()).toContain('Aprovar Fulano Denunciado como vendedor?')

        // Cancelar fecha sem chamar a API.
        botaoNoBody('Cancelar')!.click()
        await flushPromises()
        expect(state.showConfirmModal).toBe(false)
        expect(apiMock.post).not.toHaveBeenCalled()

        // Confirmar dispara a aprovação.
        await aprovar.trigger('click')
        await flushPromises()
        const confirmar = [...document.body.querySelectorAll('.n-dialog button')]
            .find((b) => b.textContent?.trim() === 'Aprovar') as HTMLButtonElement
        expect(confirmar).toBeDefined()
        confirmar.click()
        await flushPromises()

        expect(apiMock.post).toHaveBeenCalledWith('/auth/vendedor/autorizacao/vend-1/aprovar')
        expect(state.showConfirmModal).toBe(false)
        wrapper.unmount()
    })

    it('"Rejeitar" abre o modal de motivo nomeando quem é rejeitado', async () => {
        const { wrapper, state } = await mountModeracao()
        state.aba = 'vendedores'
        await flushPromises()

        const rejeitar = wrapper.findAll('button').find((b) => b.text().trim() === 'Rejeitar')
        expect(rejeitar).toBeDefined()
        await rejeitar!.trigger('click')
        await flushPromises()

        expect(state.showReasonModal).toBe(true)
        expect(bodyTexto()).toContain('A solicitação de Fulano Denunciado para vender será rejeitada')
        expect(apiMock.post).not.toHaveBeenCalled()
        wrapper.unmount()
    })
})

describe('Moderacao — aba Grupos (dados fiscais, quem pediu, identidade)', () => {
    it('mostra os dados fiscais do grupo e quem pediu; "Aprovar" confirma nomeando a pessoa e chama /aprovar', async () => {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/grupo-vendedor/autorizacao')) return ok([GRUPO_PENDENTE])
            if (url.startsWith('/auth/moderacao/identidades/')) return { ok: true, blob: async () => new Blob(['x'], { type: 'image/jpeg' }) }
            return ok([])
        })
        const { wrapper, state } = await mountModeracao()
        state.aba = 'grupos'
        await flushPromises()

        const fiscal = wrapper.find('[data-test="grupo-fiscal"]')
        expect(fiscal.text()).toContain('MEI — nota quando o comprador pedir')
        expect(fiscal.text()).toContain('CNPJ 11.222.333/0001-81 (MEI) — Maria MEI')
        const quem = wrapper.find('[data-test="grupo-solicitante"]')
        expect(quem.text()).toContain('Beltrana')
        expect(quem.text()).toContain('CPF ***.982.247-**')
        expect(quem.text()).toContain('identidade aprovada')
        expect(quem.text()).toContain('vendedor aprovado')
        expect(wrapper.find('[data-test="grupo-identidade-doc"]').exists()).toBe(true)
        expect(apiMock.get).toHaveBeenCalledWith('/auth/moderacao/identidades/id-1/arquivo')

        const aprovar = wrapper.find('[data-test="grupo-aprovar"]')
        expect(aprovar.attributes('disabled')).toBeUndefined()
        await aprovar.trigger('click')
        await flushPromises()
        expect(state.showConfirmModal).toBe(true)
        expect(bodyTexto()).toContain('solicitada por Beltrana (CPF ***.982.247-**, identidade aprovada)')
        expect(apiMock.post).not.toHaveBeenCalled()
        const confirmar = [...document.body.querySelectorAll('.n-dialog button')]
            .find((b) => b.textContent?.trim() === 'Aprovar') as HTMLButtonElement
        confirmar.click()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupo-vendedor/autorizacao/grp-1/aprovar')
        wrapper.unmount()
    })

    it('"Consultar CNPJ na Receita" mostra a razão social oficial, a situação, os sócios e as conferências', async () => {
        const CONSULTA = {
            consulta: { cnpj: '11.222.333/0001-81', razao_social: 'MARIA DA SILVA 52998224725', nome_fantasia: null, situacao: 'ATIVA', natureza_juridica: 'Empresário (Individual)', mei: true, municipio: 'CURITIBA', uf: 'PR', atividade_principal: 'Panificação', qsa: [], consultado_em: '2026-10-26T12:00:00.000Z', fonte: 'BrasilAPI (base da Receita Federal)' },
            digitado: { razao_social: 'Maria MEI', mei: true },
            conferencias: { situacao_ativa: true, razao_social_confere: false, mei_confere: true, mei_cpf_bate: true, solicitante_no_qsa: null },
        }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/grupo-vendedor/autorizacao/grp-1/cnpj')) return ok(CONSULTA)
            if (url.startsWith('/auth/grupo-vendedor/autorizacao')) return ok([GRUPO_PENDENTE])
            return ok([])
        })
        const { wrapper, state } = await mountModeracao()
        state.aba = 'grupos'
        await flushPromises()
        expect(wrapper.find('[data-test="grupo-cnpj-consulta"]').exists()).toBe(false)
        await wrapper.find('[data-test="grupo-cnpj-consultar"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/grupo-vendedor/autorizacao/grp-1/cnpj')
        const bloco = wrapper.find('[data-test="grupo-cnpj-consulta"]')
        expect(bloco.text()).toContain('MARIA DA SILVA 52998224725')
        expect(bloco.text()).toContain('ATIVA')
        expect(bloco.text()).toContain('CURITIBA/PR')
        expect(wrapper.find('[data-test="grupo-cnpj-razao"]').text()).toContain('✗ razão social confere')
        expect(wrapper.find('[data-test="grupo-cnpj-cpf"]').text()).toContain('✓ CPF do MEI é de quem pediu')
        expect(wrapper.find('[data-test="grupo-cnpj-qsa"]').exists()).toBe(false) // MEI: sem quadro de sócios
        expect(bloco.text()).toContain('BrasilAPI')
        wrapper.unmount()
    })

    it('sem identidade aprovada de quem pediu, "Aprovar" fica travado e explica', async () => {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/grupo-vendedor/autorizacao')) return ok([GRUPO_SEM_IDENTIDADE])
            return ok([])
        })
        const { wrapper, state } = await mountModeracao()
        state.aba = 'grupos'
        await flushPromises()
        expect(wrapper.find('[data-test="grupo-identidade"]').text()).toContain('identidade em análise')
        expect(wrapper.find('[data-test="grupo-solicitante"]').text()).toContain('ainda não é vendedor aprovado')
        expect(wrapper.find('[data-test="grupo-aprovar"]').attributes('disabled')).toBeDefined()
        expect(wrapper.find('[data-test="grupo-aprovar-trava"]').text()).toContain('identidade aprovada')
        wrapper.unmount()
    })
})

describe('Moderacao — aba Grupos: suspender o grupo (D103)', () => {
    const SUSP = { suspenso: false, suspenso_em: null, suspenso_motivo: null, suspenso_por: null, anuncios_ativos: 3, vendas_em_aberto: 2, historico: [] }
    const GRUPO_APROVADO = { ...GRUPO_PENDENTE, id: 'grp-9', status: 'aprovada', reviewed_at: '2026-10-26T10:00:00.000Z', reviewer: MOD, suspensao: SUSP }

    async function abrirHistorico(fila: unknown[]) {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/grupo-vendedor/autorizacao')) return ok(fila)
            if (url.startsWith('/auth/moderacao/identidades/')) return { ok: true, blob: async () => new Blob(['x'], { type: 'image/jpeg' }) }
            return ok([])
        })
        const m = await mountModeracao()
        m.state.aba = 'grupos'
        m.state.modo = 'historico'
        await flushPromises()
        return m
    }

    it('o cartão mostra os números, explica revogar x suspender e a tabela aparece antes de confirmar', async () => {
        const { wrapper, state } = await abrirHistorico([GRUPO_APROVADO])
        expect(wrapper.find('[data-test="grupo-suspensao"]').text()).toContain('3 anúncio(s) do grupo · 2 venda(s) em aberto')
        expect(wrapper.find('[data-test="grupo-revogar-x-suspender"]').text()).toContain('Revogar só impede anúncio novo')
        expect(wrapper.find('[data-test="grupo-suspenso-tag"]').exists()).toBe(false)

        await wrapper.find('[data-test="grupo-suspender"]').trigger('click')
        await flushPromises()
        expect(state.showReasonModal).toBe(true)
        expect(bodyTexto()).toContain('Suspender o grupo')
        expect(bodyTexto()).toContain('O grupo Feirinha Top será suspenso')
        const tabela = document.body.querySelector('[data-test="suspensao-efeitos-grupo"]')
        expect(tabela?.textContent).toContain('O que acontece ao suspender o grupo')
        expect(tabela?.textContent).toContain('Contas das integrantes')
        expect(tabela?.textContent).toContain('Caixa e prestação de contas')
        expect(document.body.querySelector('[data-test="suspensao-efeitos-usuario"]')).toBeNull()

        apiMock.post.mockResolvedValue(ok({ pedidos_cancelados: 1, pedidos_avisados: 1 }))
        state.reasonText = 'Grupo suspenso para verificação.'
        await flushPromises()
        botaoNoBody('Confirmar')!.click()
        await flushPromises()
        // O id enviado é o do GRUPO, não o da linha da autorização.
        expect(apiMock.post).toHaveBeenCalledWith('/auth/moderacao/grupos/g1/suspender', { motivo: 'Grupo suspenso para verificação.' })
        expect(state.showReasonModal).toBe(false)
        wrapper.unmount()
    })

    it('grupo suspenso mostra a etiqueta, o motivo, a trilha e o botão de reverter', async () => {
        const suspenso = {
            ...GRUPO_APROVADO,
            suspensao: {
                ...SUSP, suspenso: true, suspenso_em: '2026-11-26T12:00:00.000Z', suspenso_motivo: 'Verificação em curso', suspenso_por: MOD,
                historico: [{ id: 's1', acao: 'suspenso', motivo: 'Verificação em curso', por: MOD, em: '2026-11-26T12:00:00.000Z' }],
            },
        }
        const { wrapper, state } = await abrirHistorico([suspenso])
        expect(wrapper.find('[data-test="grupo-suspenso-tag"]').exists()).toBe(true)
        expect(wrapper.find('[data-test="grupo-suspensao"]').text()).toContain('Verificação em curso')
        expect(wrapper.find('[data-test="grupo-suspensao-historico"]').text()).toContain('Moderadora')
        expect(wrapper.find('[data-test="grupo-suspender"]').exists()).toBe(false)

        await wrapper.find('[data-test="grupo-reverter-suspensao"]').trigger('click')
        await flushPromises()
        expect(bodyTexto()).toContain('Reverter suspensão do grupo')
        // Reverter não mostra a tabela: nada novo é atingido.
        expect(document.body.querySelector('[data-test="suspensao-efeitos-grupo"]')).toBeNull()
        state.reasonText = 'Conferido.'
        await flushPromises()
        botaoNoBody('Reverter suspensão')!.click()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/moderacao/grupos/g1/reativar', { motivo: 'Conferido.' })
        wrapper.unmount()
    })
})
