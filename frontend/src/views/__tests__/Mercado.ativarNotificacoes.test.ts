import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider, NModal } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import Mercado from '../Mercado.vue'

// Ao terminar a compra a pessoa cai em Minhas compras, no card do pedido, e
// vê o modal "Receber avisos do pedido?" (2026-11-23) — só enquanto a permissão
// do navegador não foi decidida. Aqui a compra chega pelo deep-link
// `?compra=&notificacoes=1` (o caminho do comprovante compartilhado pelo app
// do banco); o envio do comprovante dentro do Mercado chama a mesma função.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/mercado', name: 'mercado', component: Mercado },
        { path: '/produto/:id', name: 'produto', component: { template: '<div />' } },
        { path: '/:resto(.*)*', component: { template: '<div />' } },
    ],
})

const { apiMock, pushMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
    pushMock: { permissao: 'default' as string, ativarPush: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/push', () => ({
    pushPermissao: () => pushMock.permissao,
    ativarPush: pushMock.ativarPush,
}))

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })
const Host = defineComponent({
    components: { NMessageProvider, NDialogProvider },
    template: '<n-dialog-provider><n-message-provider><router-view /></n-message-provider></n-dialog-provider>',
})

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    document.body.innerHTML = ''
    pushMock.permissao = 'default'
    pushMock.ativarPush.mockImplementation(async () => { pushMock.permissao = 'granted'; return 'ok' })
    pinia = createPinia(); setActivePinia(pinia)
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/compras/minhas')) return ok({ itens: [], mais_antigos: 0, produtos_comprados: [] })
        if (url.startsWith('/auth/compras/vendas')) return ok({ itens: [], mais_antigos: 0, primeira_em: null })
        if (url.startsWith('/produtos')) return ok({ items: [], total: 0, page: 1, pageSize: 24, ocultos_fora_da_area: 0 })
        return ok([])
    })
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

async function abrir(query: Record<string, string>) {
    await router.push({ name: 'mercado', query })
    const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
    await flushPromises()
    await flushPromises()
    return wrapper
}
const modal = () => document.body.querySelector('[data-test="modal-ativar-notificacoes"]')
/** O modal some do DOM só depois da animação; "fechado" é o `show` dele ter ido a false. */
const aberto = (w: ReturnType<typeof mount>) =>
    w.findAllComponents(NModal).find((m) => m.props('title') === 'Receber avisos do pedido?')!.props('show')
const botao = (nome: string) => document.body.querySelector<HTMLElement>(`[data-test="ativar-notificacoes-${nome}"]`)!

describe('Mercado — modal "Receber avisos do pedido?" ao terminar a compra', () => {
    it('com a permissão por decidir: abre com o título e o texto, e limpa a URL', async () => {
        const w = await abrir({ compra: 'c-1', notificacoes: '1' })
        try {
            expect(aberto(w)).toBe(true)
            expect(modal()!.textContent).toContain('Receber avisos do pedido?')
            expect(document.body.querySelector('[data-test="ativar-notificacoes-texto"]')!.textContent!.trim())
                .toBe('Você recebe um aviso a cada etapa, da confirmação do pagamento até a entrega.')
            expect(router.currentRoute.value.query.notificacoes).toBeUndefined()
            expect(router.currentRoute.value.query.compra).toBeUndefined()
            // Nada de pedir a permissão sozinho: só no toque.
            expect(pushMock.ativarPush).not.toHaveBeenCalled()
        } finally { w.unmount() }
    })

    it('"Ativar notificações" pede a permissão e fecha o modal', async () => {
        const w = await abrir({ compra: 'c-1', notificacoes: '1' })
        try {
            botao('ativar').click()
            await flushPromises()
            expect(pushMock.ativarPush).toHaveBeenCalledTimes(1)
            expect(aberto(w)).toBe(false)
        } finally { w.unmount() }
    })

    it('"Agora não" fecha sem pedir nada', async () => {
        const w = await abrir({ compra: 'c-1', notificacoes: '1' })
        try {
            botao('agora-nao').click()
            await flushPromises()
            expect(aberto(w)).toBe(false)
            expect(pushMock.ativarPush).not.toHaveBeenCalled()
        } finally { w.unmount() }
    })

    it('não abre para quem já ativou, bloqueou ou não tem push — nem num deep-link comum de pedido', async () => {
        for (const permissao of ['granted', 'denied', 'unsupported']) {
            pushMock.permissao = permissao
            const w = await abrir({ compra: 'c-1', notificacoes: '1' })
            expect(modal()).toBeNull()
            w.unmount()
        }
        pushMock.permissao = 'default'
        const w = await abrir({ compra: 'c-1' })
        try { expect(modal()).toBeNull() } finally { w.unmount() }
    })
    // 2026-12-25: o aviso "Pagamento confirmado" abre Compras feitas com o card
    // do pedido aberto e SEM a janela do evento por cima; os outros avisos de
    // etapa (separado, conferido, entregue) continuam abrindo a janela.
    it('aviso de pagamento confirmado: abre o card da compra, sem janela; aviso de pedido separado: com a janela', async () => {
        pushMock.permissao = 'granted'
        const janelasAbertas = (w: ReturnType<typeof mount>) => w.findAllComponents(NModal).filter((m) => m.props('show')).length
        const pago = await abrir({ compra: 'c-1', evento: 'pedido_pago' })
        try {
            expect(janelasAbertas(pago)).toBe(0)
            expect(router.currentRoute.value.query.compra).toBeUndefined()
            expect(router.currentRoute.value.query.evento).toBeUndefined()
            // Foi a Compras feitas buscar o pedido do aviso.
            expect(apiMock.get.mock.calls.some(([url]) => String(url).startsWith('/auth/compras/minhas'))).toBe(true)
        } finally { pago.unmount() }
        const separado = await abrir({ compra: 'c-1', evento: 'pedido_separado' })
        try {
            expect(janelasAbertas(separado)).toBe(1)
        } finally { separado.unmount() }
    })
})
