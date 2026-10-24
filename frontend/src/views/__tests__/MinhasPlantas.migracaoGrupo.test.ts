import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import MinhasPlantas from '../MinhasPlantas.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'
import ResponsavelSelect from '../../components/ResponsavelSelect.vue'
import { NSelect } from 'naive-ui'

// 2026-10-23: migrar produção/anúncios pessoais para o grupo (como "do grupo",
// sem repasse) e, na lente do grupo, atribuir um anúncio a um membro.
//  - lente pessoal: cada anúncio e cada produto têm "Migrar para o grupo"; o
//    modal lista os grupos onde a pessoa tem a permissão certa, pede o PLANO
//    ao servidor (POST /auth/grupo/migracao/plano com o grupo no header) e só
//    executa (POST /auth/grupo/migracao) depois do "Migrar";
//  - lente do grupo: botão "Trazer minha produção e meus anúncios para o grupo"
//    abaixo do filtro de datas (vai direto ao plano, grupo = lente) e, no card
//    do anúncio, o "De quem é" (PUT /auth/produtos/:id/responsavel).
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

const ok = (body: unknown = {}) => ({ ok: true, json: async () => body })
const ANUNCIO = { id: 'an1', titulo: 'Mel silvestre', descricao: null, imagem_url: null, imagens: [], especie_nome: null, especie_nome_popular: null, ativo: true, responsavel: null, do_grupo: false, grupo_vendedor_id: null, atividades: [] }
const GRUPOS = [
    { id: 'g-ok', nome: 'Associação Boa', producao_acesso: 'gerenciar', produtos_acesso: 'gerenciar' },
    { id: 'g-so-producao', nome: 'Só Produção', producao_acesso: 'gerenciar', produtos_acesso: null },
]
const PLANO = { grupo_id: 'g-ok', plantas: [{ id: 'pl1', nome: 'Pé de limão' }], produtos_artesanais: [], anuncios: [{ id: 'an1', titulo: 'Mel silvestre' }], atividades: 2, bloqueios: [] as string[] }

const Host = defineComponent({
    components: { NMessageProvider, NDialogProvider },
    template: '<n-dialog-provider><n-message-provider><router-view /></n-message-provider></n-dialog-provider>',
})

const botao = (root: ParentNode, teste: string) => root.querySelector(`[data-test="${teste}"]`) as HTMLElement | null

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    pinia = createPinia(); setActivePinia(pinia)
    setGrupoContexto(null)
    apiMock.get.mockImplementation(async (url: string) => {
        if (url === '/auth/produtos/producao') return ok([ANUNCIO])
        if (url === '/auth/grupos') return ok(GRUPOS)
        if (url.startsWith('/auth/grupos/') && url.endsWith('/minhas-permissoes')) return ok({ permissoes: [{ funcionalidade: 'producao', acesso: 'gerenciar' }, { funcionalidade: 'produtos', acesso: 'gerenciar' }], is_creator: true, can_manage: true })
        if (url.startsWith('/auth/grupos/') && url.endsWith('/pessoas')) return ok([{ id: 'pes-maria', nome: 'Maria', sem_conta: false, usuario_id: 'u-maria', usuario: null }])
        return ok([])
    })
    apiMock.post.mockImplementation(async (url: string) => {
        if (url === '/auth/grupo/migracao/plano') return ok(PLANO)
        if (url === '/auth/grupo/migracao') return ok(PLANO)
        return ok({})
    })
    apiMock.put.mockResolvedValue(ok({ id: 'an1', do_grupo: false, responsavel: { id: 'pes-maria', nome: 'Maria' } }))
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

describe('MinhasPlantas — migrar para o grupo (2026-10-23)', () => {
    it('lente pessoal: o anúncio tem "Migrar para o grupo"; só grupos com produtos/gerenciar; plano antes; confirma com o grupo no header', async () => {
        await router.push({ name: 'plantas' })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises()

        // Sem lente não há "trazer tudo" nem "De quem é".
        expect(botao(document, 'migrar-tudo')).toBeNull()
        expect(botao(document, 'trocar-dono-anuncio')).toBeNull()

        const card = wrapper.find('[data-test="anuncio-producao"]')
        const migrar = botao(card.element, 'migrar-anuncio')
        expect(migrar).toBeTruthy()
        migrar!.click()
        await flushPromises()

        const modal = document.querySelector('[data-test="migracao-modal"]')
        expect(modal).toBeTruthy()
        // O grupo sem produtos/gerenciar não é oferecido para um anúncio.
        const grupos = [...document.querySelectorAll('[data-test="migracao-grupo"]')].map((b) => b.textContent?.trim())
        expect(grupos).toEqual(['Associação Boa'])
        ;(document.querySelector('[data-test="migracao-grupo"]') as HTMLElement).click()
        await flushPromises()

        // O plano veio do servidor, com o grupo no header, e mostra o conjunto inteiro.
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupo/migracao/plano', { anuncio_id: 'an1' }, { headers: { 'x-grupo-contexto': 'g-ok' } })
        const plano = document.querySelector('[data-test="migracao-plano"]')
        expect(plano?.textContent).toContain('Associação Boa')
        expect(plano?.textContent).toContain('1 anúncio: Mel silvestre')
        expect(plano?.textContent).toContain('1 planta: Pé de limão')
        expect(plano?.textContent).toContain('2 produções registradas')
        // Nada executado ainda.
        expect(apiMock.post.mock.calls.some((c) => c[0] === '/auth/grupo/migracao')).toBe(false)

        ;(document.querySelector('[data-test="migracao-confirmar"]') as HTMLElement).click()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupo/migracao', { anuncio_id: 'an1' }, { headers: { 'x-grupo-contexto': 'g-ok' } })
        // Lista refeita dos dois lados.
        expect(apiMock.get.mock.calls.filter((c) => c[0] === '/auth/produtos/producao').length).toBeGreaterThanOrEqual(2)
        expect(apiMock.get.mock.calls.filter((c) => c[0] === '/auth/produtos-artesanais').length).toBeGreaterThanOrEqual(2)

        wrapper.unmount()
    }, 30000)

    it('bloqueio no plano desarma o "Migrar"', async () => {
        apiMock.post.mockImplementation(async (url: string) => url === '/auth/grupo/migracao/plano'
            ? ok({ ...PLANO, bloqueios: ['O grupo ainda não tem autorização de venda — os anúncios não podem ir para ele'] })
            : ok({}))
        await router.push({ name: 'plantas' })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises()
        botao(wrapper.find('[data-test="anuncio-producao"]').element, 'migrar-anuncio')!.click()
        await flushPromises()
        ;(document.querySelector('[data-test="migracao-grupo"]') as HTMLElement).click()
        await flushPromises()

        expect(document.querySelector('[data-test="migracao-plano"]')?.textContent).toContain('autorização de venda')
        const confirmar = document.querySelector('[data-test="migracao-confirmar"]') as HTMLButtonElement
        expect(confirmar.disabled || confirmar.classList.contains('n-button--disabled')).toBe(true)
        wrapper.unmount()
    }, 30000)

    it('lente do grupo: "Trazer tudo" abaixo do filtro vai direto ao plano do grupo da lente; o anúncio tem "De quem é" que não passa pela edição', async () => {
        setGrupoContexto({ id: 'g-ok', nome: 'Associação Boa', logo_url: null } as any)
        apiMock.get.mockImplementation(async (url: string) => {
            if (url === '/auth/produtos/producao') return ok([{ ...ANUNCIO, do_grupo: true, grupo_vendedor_id: 'g-ok' }])
            if (url === '/auth/grupos') return ok(GRUPOS)
            if (url.startsWith('/auth/grupos/') && url.endsWith('/minhas-permissoes')) return ok({ permissoes: [{ funcionalidade: 'producao', acesso: 'gerenciar' }, { funcionalidade: 'produtos', acesso: 'gerenciar' }], is_creator: true, can_manage: true })
            if (url.startsWith('/auth/grupos/') && url.endsWith('/pessoas')) return ok([{ id: 'pes-maria', nome: 'Maria', sem_conta: false, usuario_id: 'u-maria', usuario: null }])
            return ok([])
        })
        await router.push({ name: 'plantas' })
        const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
        await flushPromises()

        // Sem o botão por item de migrar (já é do grupo); com o "trazer tudo".
        expect(botao(document, 'migrar-anuncio')).toBeNull()
        const tudo = botao(document, 'migrar-tudo')
        expect(tudo).toBeTruthy()
        expect(tudo!.textContent).toContain('Trazer minha produção e meus anúncios para o grupo')
        tudo!.click()
        await flushPromises()
        // Grupo = o da lente: nenhuma escolha, plano direto.
        expect(document.querySelectorAll('[data-test="migracao-grupo"]').length).toBe(0)
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupo/migracao/plano', { tudo: true }, { headers: { 'x-grupo-contexto': 'g-ok' } })
        expect(document.querySelector('[data-test="migracao-modal"]')?.textContent).toContain('Trazer para o grupo')
        ;(document.querySelector('[data-test="migracao-confirmar"]') as HTMLElement).click()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupo/migracao', { tudo: true }, { headers: { 'x-grupo-contexto': 'g-ok' } })

        // "De quem é" no card do anúncio do grupo: atribuir à Maria.
        const card = wrapper.find('[data-test="anuncio-producao"]')
        const trocar = botao(card.element, 'trocar-dono-anuncio')
        expect(trocar).toBeTruthy()
        expect(trocar!.getAttribute('title')).toBe('Atribuir a um membro')
        trocar!.click()
        await flushPromises()
        // Escolhe a pessoa pelo seletor e salva → PUT na rota própria (não PUT /auth/produtos/:id).
        const select = wrapper.findComponent(ResponsavelSelect).findComponent(NSelect)
        expect(select.exists()).toBe(true)
        const labels = (select.props('options') as { label: string }[]).map((o) => o.label)
        expect(labels).toEqual(['Quem publicou o anúncio', 'Do grupo (sem produtor)', 'Maria'])
        // Abre já em "Do grupo (sem produtor)", porque o anúncio é do grupo.
        expect(select.props('value')).toBe('grupo')
        select.vm.$emit('update:value', 'pes-maria')
        await flushPromises()
        ;(document.querySelector('[data-test="trocar-responsavel-salvar"]') as HTMLElement).click()
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/produtos/an1/responsavel', { responsavel_pessoa_id: 'pes-maria', do_grupo: false })
        expect(apiMock.put.mock.calls.some((c) => c[0] === '/auth/produtos/an1')).toBe(false)

        wrapper.unmount()
    }, 30000)
})
