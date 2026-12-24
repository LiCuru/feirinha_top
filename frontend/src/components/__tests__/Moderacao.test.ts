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
        { path: '/moderacao', name: 'moderacao', component: { template: '<div />' } },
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

// Canal em tempo real (o do sino): o teste guarda quem está escutando para
// poder "entregar" um aviso à tela, como o servidor faria (D143).
const { tempoReal } = vi.hoisted(() => ({ tempoReal: { ouvintes: [] as Array<(n: unknown) => void> } }))
vi.mock('../../utils/realtime', () => ({
    on: (_evento: string, h: (n: unknown) => void) => {
        tempoReal.ouvintes.push(h)
        return () => { tempoReal.ouvintes = tempoReal.ouvintes.filter((x) => x !== h) }
    },
}))
const chegaAviso = async (tipo: string) => { tempoReal.ouvintes.forEach((h) => h({ tipo })); await flushPromises() }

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
// D132: com conversa registrada (sem ela o "Aprovar" fica desligado).
const VENDEDOR_PENDENTE = {
    contatos: [{ id: 'ct-1', tipo: 'conversa', feito_em: '2026-09-01', nota: null, registrado_por_nome: 'Moderadora', created_at: '2026-09-01T10:00:00.000Z' }],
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
    id: 'grp-1', grupo: { id: 'g1', nome: 'Feirinha Top', username_slug: 'feirinha' }, grupo_fiscal: GRUPO_FISCAL, grupo_whatsapp: '13999990000',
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

async function mountModeracao(transicaoReal = false): Promise<{ wrapper: VueWrapper; state: any }> {
    // O stub de Transition insere uma tag extra entre a trava de foco e o modal.
    const wrapper = mount(Host, { global: { plugins: [naive, router], stubs: { transition: !transicaoReal } } })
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

// D140 (2026-12-14): a fila traz só nome e @; os dados vêm do servidor quando
// o cartão é aberto, e é essa abertura que o servidor registra.
describe('Moderacao — dados só depois de "Ver dados"', () => {
    it('cartão fechado mostra o nome e o botão; ao tocar, busca /dados daquela pessoa e mostra CPF e WhatsApp', async () => {
        const pedidos: string[] = []
        apiMock.get.mockImplementation(async (url: string) => {
            pedidos.push(url)
            if (url === '/auth/vendedor/autorizacao/vend-1/dados') {
                return ok({ ...VENDEDOR_PENDENTE, cadastro: { nome: 'Maria das Dores', cpf: '52998224725', whatsapp: '43999998888', cidade: 'Londrina', uf: 'PR' } })
            }
            if (url === '/auth/vendedor/autorizacao') return ok([{ id: 'vend-1', resumo: true, usuario: DENUNCIADO, status: 'pendente', submitted_at: '2026-09-01T10:00:00.000Z', reviewed_at: null }])
            return ok([])
        })
        const { wrapper } = await mountModeracao()
        await flushPromises()
        expect(wrapper.find('[data-test="ver-dados"]').exists()).toBe(true)
        expect(wrapper.find('[data-test="vend-cadastro"]').exists()).toBe(false)
        expect(wrapper.find('[data-test="vend-aprovar"]').exists()).toBe(false)
        expect(pedidos.some((u) => u.endsWith('/dados'))).toBe(false)

        await wrapper.find('[data-test="ver-dados"] button').trigger('click')
        await flushPromises()
        expect(pedidos.filter((u) => u === '/auth/vendedor/autorizacao/vend-1/dados')).toHaveLength(1)
        expect(wrapper.find('[data-test="ver-dados"]').exists()).toBe(false)
        expect(wrapper.find('[data-test="vend-cadastro-cpf"]').text()).toBe('529.982.247-25')
        expect(wrapper.find('[data-test="vend-aprovar"]').exists()).toBe(true)
        await wrapper.get('[data-test="ocultar-vendedor"]').trigger('click')
        expect(wrapper.find('[data-test="vend-cadastro"]').exists()).toBe(false)
        await wrapper.get('[data-test="ver-dados"] button').trigger('click')
        await flushPromises()
        expect(pedidos.filter((u) => u.endsWith('/vend-1/dados'))).toHaveLength(2)
        wrapper.unmount()
    })
})

// D143 (2026-12-15): com a tela aberta, a pendência nova aparece sozinha.
describe('Moderacao — a fila se atualiza quando chega um aviso', () => {
    const resumo = (id: string, usuario: unknown) => ({ id, resumo: true, usuario, status: 'pendente', submitted_at: '2026-09-01T10:00:00.000Z', reviewed_at: null })

    it('pedido novo de venda: recarrega só a fila de Vendedores, sem spinner e sem fechar o cartão aberto', async () => {
        let fila = [resumo('vend-1', DENUNCIADO)]
        const pedidos: string[] = []
        apiMock.get.mockImplementation(async (url: string) => {
            pedidos.push(url)
            if (url === '/auth/vendedor/autorizacao/vend-1/dados') return ok({ ...VENDEDOR_PENDENTE, cadastro: { nome: 'Fulano', cpf: '52998224725', whatsapp: '43999998888', cidade: 'Londrina', uf: 'PR' } })
            if (url === '/auth/vendedor/autorizacao') return ok(fila)
            return ok([])
        })
        const { wrapper, state } = await mountModeracao()
        await wrapper.find('[data-test="ver-dados"] button').trigger('click')
        await flushPromises()
        expect(wrapper.find('[data-test="vend-cadastro-cpf"]').exists()).toBe(true)
        expect(state.vendedoresTabLabel).toContain('(1)')

        fila = [resumo('vend-2', DENUNCIANTE), ...fila]
        pedidos.length = 0
        tempoReal.ouvintes.forEach((h) => h({ tipo: 'moderacao_vendedor_pedido' }))
        // Recarga silenciosa: a lista não é trocada pelo spinner enquanto busca.
        expect(state.loadingVend).toBe(false)
        await flushPromises()
        expect(pedidos).toContain('/auth/vendedor/autorizacao')
        expect(pedidos.some((u) => u.startsWith('/auth/grupo-vendedor') || u.startsWith('/auth/moderacao/identidades'))).toBe(false)
        expect(state.vendedoresTabLabel).toContain('(2)')
        expect(wrapper.text()).toContain('Beltrana')
        // O cartão que estava aberto continua aberto.
        expect(wrapper.find('[data-test="vend-cadastro-cpf"]').exists()).toBe(true)
        wrapper.unmount()
    })

    it('cada tipo de aviso recarrega a fila dele; aviso de outro assunto não recarrega nada', async () => {
        const pedidos: string[] = []
        apiMock.get.mockImplementation(async (url: string) => { pedidos.push(url); return ok([]) })
        const { wrapper } = await mountModeracao()
        const recarregou = async (tipo: string) => { pedidos.length = 0; await chegaAviso(tipo); return [...pedidos] }

        expect(await recarregou('moderacao_grupo_pedido')).toEqual(['/auth/grupo-vendedor/autorizacao'])
        const ident = await recarregou('moderacao_identidade_enviada')
        expect(ident).toContain('/auth/moderacao/identidades?status=pendente')
        expect(ident).toContain('/auth/grupo-vendedor/autorizacao')
        expect(await recarregou('moderacao_sementes_pedido')).toEqual(['/auth/sementes/autorizacao'])
        expect(await recarregou('moderacao_denuncia')).toEqual(['/auth/denuncias'])
        expect(await recarregou('moderacao_denuncia_usuario')).toContain('/auth/denuncias-usuarios')
        expect(await recarregou('moderacao_entrega_sem_nota')).toEqual(['/auth/moderacao/vendas-sem-nota'])
        expect(await recarregou('cpf_correcao_pedida')).toEqual(['/auth/moderacao/cpf-correcoes?status=pendente'])
        expect(await recarregou('pedido_pago')).toEqual([])
        wrapper.unmount()
    })

    it('ao voltar para a tela (celular que estava em segundo plano) recarrega as filas; fechada, a tela para de escutar', async () => {
        const pedidos: string[] = []
        apiMock.get.mockImplementation(async (url: string) => { pedidos.push(url); return ok([]) })
        const { wrapper } = await mountModeracao()
        pedidos.length = 0
        document.dispatchEvent(new Event('visibilitychange'))
        await flushPromises()
        expect(pedidos).toEqual(expect.arrayContaining(['/auth/vendedor/autorizacao', '/auth/grupo-vendedor/autorizacao', '/auth/sementes/autorizacao', '/auth/denuncias']))

        wrapper.unmount()
        expect(tempoReal.ouvintes).toHaveLength(0)
        pedidos.length = 0
        document.dispatchEvent(new Event('visibilitychange'))
        await flushPromises()
        expect(pedidos).toEqual([])
    })
})

// 2026-12-13: o card de quem pede para vender mostra nome, CPF, WhatsApp e
// cidade, e um botão que abre a conversa no WhatsApp.
describe('Moderacao — dados de quem pede para vender', () => {
    const comCadastro = (cadastro: Record<string, unknown> | null) => {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/vendedor/autorizacao')) return ok([{ ...VENDEDOR_PENDENTE, cadastro }])
            if (url.startsWith('/auth/moderacao/usuarios/suspensos')) return ok([])
            return ok([])
        })
    }

    it('mostra os quatro dados formatados e o botão leva ao WhatsApp da pessoa, com o 55', async () => {
        comCadastro({ nome: 'Maria das Dores', cpf: '52998224725', whatsapp: '43999998888', cidade: 'Londrina', uf: 'PR' })
        const { wrapper } = await mountModeracao()
        await flushPromises()
        expect(wrapper.find('[data-test="vend-cadastro-nome"]').text()).toBe('Maria das Dores')
        expect(wrapper.find('[data-test="vend-cadastro-cpf"]').text()).toBe('529.982.247-25')
        expect(wrapper.find('[data-test="vend-cadastro-whatsapp"]').text()).toContain('99999-8888')
        expect(wrapper.find('[data-test="vend-cadastro-cidade"]').text()).toBe('Londrina / PR')
        const botao = wrapper.find('[data-test="vend-conversar-whatsapp"]')
        expect(botao.text()).toBe('Conversar no WhatsApp')
        expect(botao.attributes('href')).toBe('https://wa.me/5543999998888')
        expect(botao.attributes('target')).toBe('_blank')
        wrapper.unmount()
    })

    it('sem WhatsApp cadastrado: diz "não informado" e não há botão', async () => {
        comCadastro({ nome: null, cpf: null, whatsapp: null, cidade: null, uf: null })
        const { wrapper } = await mountModeracao()
        await flushPromises()
        expect(wrapper.find('[data-test="vend-cadastro-nome"]').text()).toBe('não informado')
        expect(wrapper.find('[data-test="vend-cadastro-whatsapp"]').text()).toBe('não informado')
        expect(wrapper.find('[data-test="vend-cadastro-cidade"]').text()).toBe('não informada')
        expect(wrapper.find('[data-test="vend-conversar-whatsapp"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('D132: sem conversa registrada o "Aprovar" fica desligado, com o aviso; "Rejeitar" continua', async () => {
        apiMock.get.mockImplementation(async (url: string) => (url.startsWith('/auth/vendedor/autorizacao') ? ok([{ ...VENDEDOR_PENDENTE, contatos: [] }]) : ok([])))
        const { wrapper } = await mountModeracao()
        await flushPromises()
        expect(wrapper.find('[data-test="vend-aprovar"]').attributes('disabled')).toBeDefined()
        expect(wrapper.find('[data-test="vend-sem-conversa"]').exists()).toBe(true)
        expect(wrapper.find('[data-test="vend-rejeitar"]').attributes('disabled')).toBeUndefined()
        wrapper.unmount()
    })

    it('com conversa registrada o "Aprovar" liga e o aviso some', async () => {
        const { wrapper } = await mountModeracao()
        await flushPromises()
        expect(wrapper.find('[data-test="vend-aprovar"]').attributes('disabled')).toBeUndefined()
        expect(wrapper.find('[data-test="vend-sem-conversa"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('o documento enviado aparece aberto, como o comprovante no card da venda', async () => {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/vendedor/autorizacao?') || url === '/auth/vendedor/autorizacao') return ok([{ ...VENDEDOR_PENDENTE, documentos: [{ id: 'd1', descricao: 'rg.jpg', imagem_url: 'data:image/png;base64,AAAA', uploaded_at: '2026-09-01T10:00:00.000Z' }] }])
            return ok([])
        })
        const { wrapper } = await mountModeracao()
        await flushPromises()
        const bloco = wrapper.find('[data-test="vend-documentos"]')
        expect(bloco.text()).toContain('Documentos enviados')
        expect(bloco.find('img').attributes('src')).toBe('data:image/png;base64,AAAA')
        wrapper.unmount()
    })

    it('servidor antigo, sem o campo: o card continua aparecendo, sem o bloco', async () => {
        const { wrapper } = await mountModeracao()
        await flushPromises()
        expect(wrapper.find('[data-test="vend-cadastro"]').exists()).toBe(false)
        expect(wrapper.find('[data-test="vend-aprovar"]').exists()).toBe(true)
        wrapper.unmount()
    })
})

// D136 (2026-12-13): "Pedir documento" também para o pedido de venda do grupo.
describe('Moderacao — pedir documento ao grupo', () => {
    it('grupo pendente: o botão pede pelo endpoint do grupo; aguardando documento continua na fila, com o que foi pedido e os documentos enviados', async () => {
        const esperando = { ...GRUPO_PENDENTE, id: 'grp-doc', status: 'aguardando_documento', documento_pedido: 'Contrato social', documento_pedido_mensagem: 'Envie o contrato.', documento_pedido_em: '2026-12-13T12:00:00.000Z', documentos: [{ id: 'd1', descricao: 'Ata', imagem_url: 'data:image/png;base64,AAAA', uploaded_at: '2026-12-12T10:00:00.000Z' }] }
        apiMock.get.mockImplementation(async (url: string) => (url.startsWith('/auth/grupo-vendedor/autorizacao') ? ok([GRUPO_PENDENTE, esperando]) : ok([])))
        const { wrapper, state } = await mountModeracao()
        state.aba = 'grupos'
        await flushPromises()
        // Os dois na fila de "aprovar" (o que espera documento não some).
        expect(wrapper.findAll('[data-test="grupo-aprovar"]')).toHaveLength(2)
        const pedido = wrapper.find('[data-test="grupo-doc-pedido"]')
        expect(pedido.text()).toContain('Contrato social')
        expect(pedido.text()).toContain('Envie o contrato.')
        expect(wrapper.find('[data-test="grupo-documentos"] img').attributes('src')).toBe('data:image/png;base64,AAAA')
        // Pedir documento no primeiro (pendente).
        const abrir = wrapper.findAll('[data-test="pedir-doc-abrir"]')
        expect(abrir.map((b) => b.text())).toEqual(['Pedir documento', 'Pedir outro documento'])
        await abrir[0]!.trigger('click')
        await wrapper.find('[data-test="pedir-doc-documento"] input').setValue('Cartão do CNPJ')
        await wrapper.find('[data-test="pedir-doc-mensagem"] textarea').setValue('Falta o cartão do CNPJ do grupo.')
        await wrapper.find('[data-test="pedir-doc-enviar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupo-vendedor/autorizacao/grp-1/pedir-documento', { documento: 'Cartão do CNPJ', mensagem: 'Falta o cartão do CNPJ do grupo.' })
        wrapper.unmount()
    })
})

// 2026-12-13: busca pelo nome ou pelo @ na aba Identidades.
describe('Moderacao — busca na aba Identidades', () => {
    const IDENT = (slug: string | null) => ({ id: 'i1', usuario: { id: 'u1', nome: 'Maria das Dores', username_slug: slug, avatar_url: null }, status: 'pendente', enviado_em: '2026-12-13T10:00:00.000Z', reviewed_at: null, rejection_reason: null, cpf: null, arquivo_url: 'data:image/png;base64,AAAA', conta_anterior_candidata: null, conta_anterior_vinculada_em: null })

    it('o termo digitado vai ao servidor em `q`; o @ do cartão é link para o perfil', async () => {
        const pedidos: string[] = []
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/moderacao/identidades')) { pedidos.push(url); return ok([IDENT('maria-das-dores')]) }
            return ok([])
        })
        const { wrapper, state } = await mountModeracao()
        state.aba = 'identidades'
        await flushPromises()
        const link = wrapper.find('a.item-handle')
        expect(link.text()).toBe('@maria-das-dores')
        expect(link.attributes('href')).toBe('/u/maria-das-dores')
        // 2026-12-18: abre dentro do app, não em nova aba.
        expect(link.attributes('target')).toBeUndefined()
        expect(wrapper.find('[data-test="ident-sem-arroba"]').exists()).toBe(false)
        await wrapper.find('[data-test="ident-busca-campo"] input').setValue('@Maria ')
        await wrapper.find('[data-test="ident-busca-botao"]').trigger('click')
        await flushPromises()
        expect(pedidos[pedidos.length - 1]).toBe('/auth/moderacao/identidades?status=pendente&q=%40Maria')
        wrapper.unmount()
    })

    it('pessoa ainda sem @: o cartão diz isso, sem link quebrado; busca sem resultado diz o termo', async () => {
        let vazio = false
        apiMock.get.mockImplementation(async (url: string) => (url.startsWith('/auth/moderacao/identidades') ? ok(vazio ? [] : [IDENT(null)]) : ok([])))
        const { wrapper, state } = await mountModeracao()
        state.aba = 'identidades'
        await flushPromises()
        expect(wrapper.find('[data-test="ident-sem-arroba"]').exists()).toBe(true)
        expect(wrapper.find('a.item-handle').exists()).toBe(false)
        vazio = true
        await wrapper.find('[data-test="ident-busca-campo"] input').setValue('zzz')
        await wrapper.find('[data-test="ident-busca-botao"]').trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('Ninguém encontrado com “zzz”')
        wrapper.unmount()
    })
})

describe('Moderacao — aba Usuários', () => {
    // D142 (2026-12-14): vendas entregues sem a nota exigida, por vendedor.
    it('mostra quem tem vendas entregues sem a nota exigida, com a contagem; sem nenhuma, o cartão não aparece', async () => {
        const padrao = apiMock.get.getMockImplementation()!
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/moderacao/vendas-sem-nota') {
                return ok([
                    { tipo: 'usuario', usuario: { id: 'u-9', nome: 'Maria Queijeira', username_slug: 'maria' }, grupo: null, quantidade: 3, ultima_em: '2026-12-10T10:00:00.000Z' },
                    { tipo: 'grupo', usuario: null, grupo: { id: 'g-1', nome: 'Coop do Vale', username_slug: null }, quantidade: 1, ultima_em: null },
                ])
            }
            return padrao(url)
        })
        const { wrapper, state } = await mountModeracao()
        state.aba = 'usuarios'
        await flushPromises()
        const linhas = wrapper.findAll('[data-test="vendas-sem-nota-linha"]')
        expect(linhas).toHaveLength(2)
        expect(linhas[0]!.text()).toContain('Maria Queijeira')
        expect(linhas[0]!.text()).toContain('3 vendas')
        expect(linhas[1]!.text()).toContain('Coop do Vale')
        expect(linhas[1]!.text()).toContain('1 venda')
        wrapper.unmount()

        apiMock.get.mockImplementation(padrao)
        const semNada = await mountModeracao()
        semNada.state.aba = 'usuarios'
        await flushPromises()
        expect(semNada.wrapper.find('[data-test="vendas-sem-nota"]').exists()).toBe(false)
        semNada.wrapper.unmount()
    })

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
        const { wrapper, state } = await mountModeracao(true)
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
        textarea!.focus()
        expect(document.activeElement).toBe(textarea)
        expect(textarea!.labels?.[0]?.textContent).toContain('Motivo da decisão')

        // Sem texto o Confirmar fica travado.
        const confirmar = botaoNoBody('Suspender conta')
        expect(confirmar).toBeDefined()
        expect(confirmar!.disabled).toBe(true)

        textarea!.value = 'Assédio comprovado nas mensagens'
        textarea!.dispatchEvent(new Event('input'))
        await flushPromises()
        expect(state.reasonText).toBe('Assédio comprovado nas mensagens')
        expect(botaoNoBody('Suspender conta')!.disabled).toBe(false)

        botaoNoBody('Suspender conta')!.click()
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
        botaoNoBody('Suspender conta')!.click()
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
        const confirmar = [...document.body.querySelectorAll('[role="dialog"] button')]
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
        // A foto aparece aberta, como no card da venda, e o arquivo é baixado uma vez só.
        expect(wrapper.find('[data-test="grupo-identidade-doc"] img.cp-img').attributes('src')).toMatch(/^blob:/)
        expect(apiMock.get.mock.calls.filter(([u]) => u === '/auth/moderacao/identidades/id-1/arquivo')).toHaveLength(1)
        expect(wrapper.find('[data-test="grupo-conversar-whatsapp"]').attributes('href')).toContain('13999990000')
        // Rejeitar à esquerda, Aprovar à direita, na mesma linha.
        expect(wrapper.find('.acoes-decisao').findAll('button').map((b) => b.text())).toEqual(['Rejeitar', 'Aprovar'])
        // 2026-12-16: contorno em todos; azul nos comuns, vermelho nos negativos.
        for (const [nome, tipo] of [['Rejeitar', 'error'], ['Aprovar', 'info'], ['Pedir documento', 'info'], ['Registrar conversa ou visita', 'info']]) {
            const classes = wrapper.findAll('button').find((b) => b.text() === nome)!.classes()
            expect(classes).toEqual(expect.arrayContaining([`n-button--${tipo}-type`, 'n-button--small-type']))
            expect(wrapper.findAll('button').find((b) => b.text() === nome)!.classes()).toContain('n-button--ghost')
        }

        const aprovar = wrapper.find('[data-test="grupo-aprovar"]')
        expect(aprovar.attributes('disabled')).toBeUndefined()
        await aprovar.trigger('click')
        await flushPromises()
        expect(state.showConfirmModal).toBe(true)
        expect(bodyTexto()).toContain('solicitada por Beltrana (CPF ***.982.247-**, identidade aprovada)')
        expect(apiMock.post).not.toHaveBeenCalled()
        const confirmar = [...document.body.querySelectorAll('[role="dialog"] button')]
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

    // 2026-12-20: aprovada a identidade de quem pediu, o cartão do grupo destrava
    // na hora, sem recarregar a página.
    it('aprovar a identidade na aba Identidades relê a fila de grupos e destrava o "Aprovar" do grupo', async () => {
        let aprovada = false
        const IDENT = { id: 'id-2', usuario: DENUNCIANTE, status: 'pendente', enviado_em: '2026-12-20T10:00:00.000Z', reviewed_at: null, rejection_reason: null, cpf: null, arquivo_url: 'data:image/png;base64,AAAA', conta_anterior_candidata: null, conta_anterior_vinculada_em: null }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.startsWith('/auth/grupo-vendedor/autorizacao')) return ok([aprovada ? { ...GRUPO_SEM_IDENTIDADE, solicitante_dados: { ...SOLICITANTE_OK, identidade: { id: 'id-2', status: 'aprovada', arquivo_url: null } } } : GRUPO_SEM_IDENTIDADE])
            if (url.startsWith('/auth/moderacao/identidades?status=pendente')) return ok(aprovada ? [] : [IDENT])
            return ok([])
        })
        apiMock.post.mockImplementation(async (url: string) => { if (url === '/auth/moderacao/identidades/id-2/aprovar') aprovada = true; return ok({}) })
        const { wrapper, state } = await mountModeracao()
        state.aba = 'grupos'
        await flushPromises()
        expect(wrapper.find('[data-test="grupo-aprovar"]').attributes('disabled')).toBeDefined()

        await state.aprovarIdentidade('id-2')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/moderacao/identidades/id-2/aprovar')
        expect(wrapper.find('[data-test="grupo-aprovar"]').attributes('disabled')).toBeUndefined()
        expect(wrapper.find('[data-test="grupo-aprovar-trava"]').exists()).toBe(false)
        expect(wrapper.find('[data-test="grupo-identidade"]').text()).toContain('aprovada')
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
        botaoNoBody('Suspender grupo')!.click()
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

// 2026-12-18: no celular as nove subabas viram uma grade de três colunas.
describe('Moderacao — grade de subabas do celular', () => {
    it('mostra as nove filas com seus números e troca de fila ao tocar', async () => {
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/vendedor/autorizacao') return ok([{ id: 'vend-1', resumo: true, usuario: DENUNCIADO, status: 'pendente', submitted_at: '2026-09-01T10:00:00.000Z', reviewed_at: null }])
            return ok([])
        })
        const { wrapper } = await mountModeracao()
        await flushPromises()
        const botoes = wrapper.findAll('[data-test="subabas-grade"] button')
        expect(botoes).toHaveLength(9)
        expect(wrapper.find('[data-test="subaba-vendedores"]').text()).toBe('Vendedores (1)')
        expect(wrapper.find('[data-test="subaba-vendedores"]').classes()).toContain('ativa')
        // Código de cores: só a fila com coisa esperando fica marcada como pendente.
        expect(wrapper.find('[data-test="subaba-vendedores"]').classes()).toContain('pendente')
        expect(wrapper.find('[data-test="subaba-grupos"]').classes()).not.toContain('pendente')
        expect(wrapper.find('[data-test="subaba-convites"]').classes()).not.toContain('pendente')
        await wrapper.find('[data-test="subaba-convites"]').trigger('click')
        expect(wrapper.find('[data-test="subaba-convites"]').classes()).toContain('ativa')
        expect(wrapper.find('[data-test="subaba-vendedores"]').classes()).not.toContain('ativa')
    })
})

// 2026-12-18: a subaba aberta vai para o endereço, para o Voltar reabrir a mesma fila.
describe('Moderacao — a subaba fica no endereço', () => {
    // 2026-12-19 (pedido dela): cada troca de subaba vira um passo do Voltar.
    // Antes a troca substituía a entrada do histórico e o Voltar saía da tela.
    it('trocar de subaba escreve o ?aba= e o Voltar reabre a subaba anterior', async () => {
        apiMock.get.mockImplementation(async () => ok([]))
        await router.push('/moderacao')
        const { wrapper } = await mountModeracao()
        await flushPromises()
        await wrapper.find('[data-test="subaba-identidades"]').trigger('click')
        await flushPromises()
        await wrapper.find('[data-test="subaba-repasses"]').trigger('click')
        await flushPromises()
        expect(router.currentRoute.value.query.aba).toBe('repasses')
        router.back(); await flushPromises()
        expect(wrapper.find('[data-test="subaba-identidades"]').classes()).toContain('ativa')
        router.back(); await flushPromises()
        expect(wrapper.find('[data-test="subaba-vendedores"]').classes()).toContain('ativa')
        expect(router.currentRoute.value.name).toBe('moderacao')
        await wrapper.find('[data-test="subaba-repasses"]').trigger('click')
        await flushPromises()
        wrapper.unmount()
        // Reabrir a tela nesse endereço (o que o Voltar faz) cai na mesma fila.
        const de_novo = await mountModeracao()
        expect(de_novo.wrapper.find('[data-test="subaba-repasses"]').classes()).toContain('ativa')
        de_novo.wrapper.unmount()
        await router.push('/')
    })
})
