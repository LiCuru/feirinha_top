import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { defineComponent } from 'vue'
import naive, { NMessageProvider } from 'naive-ui'
import MeusGrupos from '../MeusGrupos.vue'
import { on } from '../../utils/realtime'

// 2026-12-26: o aviso do convite leva a esta tela. O convite fica no alto e,
// se a tela já estiver aberta quando ele chega, aparece sem recarregar.
const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/realtime', async (original) => {
    const real = await original<typeof import('../../utils/realtime')>()
    return { ...real, on: vi.fn(() => () => {}) }
})
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ push: vi.fn(), resolve: () => ({ href: '/' }) }) }))
const ok = (b: unknown) => ({ ok: true, json: async () => b })
const Host = defineComponent({ components: { NMessageProvider, MeusGrupos }, template: '<n-message-provider><meus-grupos /></n-message-provider>' })

describe('Meus grupos — convite', () => {
    it('convite que chega com a tela aberta aparece, antes da lista de grupos', async () => {
        let convites: unknown[] = []
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/grupos/convites') return ok(convites)
            if (url === '/auth/grupos') return ok([{ id: 'g1', nome: 'Grupo Antigo', username_slug: 'antigo', is_creator: true }])
            return ok([])
        })
        const w = mount(Host, { global: { plugins: [createPinia(), naive] } })
        await flushPromises()
        expect(w.text()).not.toContain('Aceitar')
        convites = [{ grupo_id: 'g2', grupo_nome: 'Grupo Novo', grupo_slug: 'novo', convidado_por: 'Ana', permissoes: [{ funcionalidade: 'perfil', acesso: 'gerenciar' }] }]
        for (const [, ouvir] of vi.mocked(on).mock.calls) ouvir({ tipo: 'grupo_convite' })
        await flushPromises()
        const t = w.text()
        expect(t).toContain('Aceitar')
        expect(t).toContain('Gestão do grupo (acesso total)')
        expect(w.find('.repasses').exists()).toBe(false)
        expect(w.find('.grupo').text()).not.toContain('Sair')
        expect(t.indexOf('Grupo Novo')).toBeLessThan(t.indexOf('Grupo Antigo'))
        w.unmount()
    })

    it.each(['aceitar', 'recusar'])('permite %s sem abrir os detalhes de repasse', async (acao) => {
        let respondeu = false
        const convite = {
            grupo_id: 'g2', grupo_nome: 'Horta', grupo_is_vendedor: true, convidado_por: 'Ana',
            permissoes: [{ funcionalidade: 'financeiro', acesso: 'gerenciar' }],
        }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/grupos/convites') return ok(respondeu ? [] : [convite])
            return ok(respondeu && acao === 'aceitar' ? [{ id: 'g2', nome: 'Horta', is_creator: false }] : [])
        })
        apiMock.post.mockImplementation(async () => {
            respondeu = true
            return ok({})
        })
        const w = mount(Host, { global: { plugins: [createPinia(), naive] } })
        await flushPromises()
        expect(w.get('.repasses > p').text()).toContain('repassa a sua parte')
        expect(w.get('[data-test="convite-aviso-gestora"]').text()).toContain('comprovantes')
        expect(w.get('details').attributes('open')).toBeUndefined()
        expect(w.get('details').text()).toContain('15 dias')
        await w.findAll('.resposta button').find(b => b.text().toLowerCase() === acao)!.trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g2/convites/' + acao, {})
        expect(w.find('.convite').exists()).toBe(false)
        expect(w.find('.grupo').exists()).toBe(acao === 'aceitar')
        expect(w.find('.vazio').exists()).toBe(acao === 'recusar')
        w.unmount()
    })

    it('permite tentar carregar os grupos de novo sem mostrar a tela de lista vazia', async () => {
        let falha = true
        apiMock.get.mockImplementation(async (url: string) =>
            url === '/auth/grupos' && falha ? { ok: false } : ok([]))
        const w = mount(Host, { global: { plugins: [createPinia(), naive] } })
        await flushPromises()
        expect(w.find('.vazio').exists()).toBe(false)
        falha = false
        await w.get('.aviso-configuracao button').trigger('click')
        await flushPromises()
        expect(w.find('.vazio').exists()).toBe(true)
        expect(w.find('[data-test="criar-grupo"]').exists()).toBe(true)
        w.unmount()
    })
})

describe('Meus grupos — criar o primeiro grupo', () => {
    it('só entra no grupo depois que a pessoa fecha o aviso do 2FA', async () => {
        const { abrirAvisoDoisFatores } = await import('../../utils/avisoDoisFatoresLigado')
        const { grupoContexto, setGrupoContexto } = await import('../../stores/GrupoContexto')
        setGrupoContexto(null)
        let fechar = () => {}
        apiMock.get.mockImplementation(async () => ok([]))
        apiMock.post.mockImplementation(async () => {
            fechar = abrirAvisoDoisFatores()
            return ok({ grupo: { id: 'g9' } })
        })
        const w = mount(Host, { global: { plugins: [createPinia(), naive] } })
        await flushPromises()
        const vm = w.findComponent(MeusGrupos).vm as unknown as { form: { nome: string }; handleCreate: () => Promise<void> }
        vm.form.nome = 'Horta Nova'
        const criando = vm.handleCreate()
        await flushPromises()
        expect(grupoContexto.value).toBeNull()
        fechar()
        await criando
        expect(grupoContexto.value).toMatchObject({ id: 'g9', nome: 'Horta Nova' })
        setGrupoContexto(null)
        w.unmount()
    })
})
