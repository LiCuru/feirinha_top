import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider, NSwitch } from 'naive-ui'
import NotificacoesConfig from '../NotificacoesConfig.vue'

// Seção Notificações das Configurações (2026-11-23): liga e desliga o push
// neste aparelho, e explica quando a chave não resolve (bloqueado, sem suporte).
const { push } = vi.hoisted(() => ({
    push: { permissao: 'default' as string, assinado: false, ativarPush: vi.fn(), desativarPush: vi.fn() },
}))
vi.mock('../../utils/push', () => ({
    pushPermissao: () => push.permissao,
    pushAtivoNesteAparelho: async () => push.permissao === 'granted' && push.assinado,
    ativarPush: push.ativarPush,
    desativarPush: push.desativarPush,
}))

async function montar() {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(NotificacoesConfig) }) })
    const w = mount(Host, { global: { plugins: [naive] } })
    await flushPromises()
    return w
}
const estado = (w: Awaited<ReturnType<typeof montar>>) => w.find('[data-test="notificacoes-estado"]').text()
const chave = (w: Awaited<ReturnType<typeof montar>>) => w.findComponent(NSwitch)

beforeEach(() => {
    vi.clearAllMocks()
    push.permissao = 'default'; push.assinado = false
    push.ativarPush.mockImplementation(async () => { push.permissao = 'granted'; push.assinado = true; return 'ok' })
    push.desativarPush.mockImplementation(async () => { push.assinado = false })
})

describe('NotificacoesConfig', () => {
    it('desativadas: a chave liga, pedindo a permissão só no toque', async () => {
        const w = await montar()
        expect(estado(w)).toBe('Desativadas')
        expect(chave(w).props('value')).toBe(false)
        expect(push.ativarPush).not.toHaveBeenCalled()
        chave(w).vm.$emit('update:value', true)
        await flushPromises()
        expect(push.ativarPush).toHaveBeenCalledTimes(1)
        expect(estado(w)).toBe('Ativadas')
        expect(chave(w).props('value')).toBe(true)
    })

    it('ativadas: a chave desliga, e a permissão concedida sem assinatura conta como desativada', async () => {
        push.permissao = 'granted'; push.assinado = true
        const w = await montar()
        expect(estado(w)).toBe('Ativadas')
        chave(w).vm.$emit('update:value', false)
        await flushPromises()
        expect(push.desativarPush).toHaveBeenCalledTimes(1)
        expect(estado(w)).toBe('Desativadas')
        expect(chave(w).props('value')).toBe(false)
    })

    it('a pessoa recusou a permissão ao ligar: continua mostrando o que o navegador diz', async () => {
        push.ativarPush.mockImplementation(async () => { push.permissao = 'denied'; return 'negado' })
        const w = await montar()
        chave(w).vm.$emit('update:value', true)
        await flushPromises()
        expect(estado(w)).toBe('Bloqueadas no navegador')
        expect(chave(w).exists()).toBe(false)
    })

    it('bloqueadas ou sem suporte: sem chave, com a explicação do que fazer', async () => {
        push.permissao = 'denied'
        const bloqueado = await montar()
        expect(chave(bloqueado).exists()).toBe(false)
        expect(bloqueado.find('[data-test="notificacoes-ajuda"]').text()).toContain('configurações do site no navegador')

        push.permissao = 'unsupported'
        const semSuporte = await montar()
        expect(chave(semSuporte).exists()).toBe(false)
        expect(estado(semSuporte)).toBe('Este navegador não recebe notificações')
        expect(semSuporte.find('[data-test="notificacoes-ajuda"]').text()).toContain('Adicionar à Tela de Início')
    })
})
