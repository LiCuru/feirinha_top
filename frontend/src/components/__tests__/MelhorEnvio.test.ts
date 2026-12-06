import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import MelhorEnvioConta from '../MelhorEnvioConta.vue'
import EtiquetaFrete from '../EtiquetaFrete.vue'

// Melhor Envio (2026-11-29): a caixa de conexão da conta em Configurações e o
// botão de etiqueta no card da fila de Entregas.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })
const recusa = (error: string) => ({ ok: false, status: 400, json: async () => ({ error }) })

function montar(comp: any, props: Record<string, unknown>) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(comp, props) }) })
    // O modal de confirmação é teleportado para o body.
    return mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
}
const noBody = (sel: string) => document.body.querySelector(sel) as HTMLElement | null

beforeEach(() => { Object.values(apiMock).forEach((m) => m.mockReset()); document.body.innerHTML = '' })

describe('MelhorEnvioConta — Configurações', () => {
    it('servidor sem a integração: a caixa não aparece', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: false, conectada: false, desde: null }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        expect(w.find('[data-test="melhor-envio-conta"]').exists()).toBe(false)
    })

    // D117 (2026-12-05): o despacho só liga com a conta conectada — a caixa
    // avisa a tela de fora do estado, e a tela trava a chave por ele.
    it('avisa a tela de fora se a integração existe e se a conta está conectada', async () => {
        const visto: unknown[] = []
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: true, desde: '2026-11-29T12:00:00.000Z' }))
        montar(MelhorEnvioConta, { onEstado: (v: unknown) => visto.push(v) })
        await flushPromises()
        expect(visto).toEqual([{ disponivel: true, conectada: true }])

        apiMock.get.mockResolvedValue(ok({ disponivel: false, conectada: false, desde: null }))
        montar(MelhorEnvioConta, { onEstado: (v: unknown) => visto.push(v) })
        await flushPromises()
        expect(visto[1]).toEqual({ disponivel: false, conectada: false })

        // Falha ao consultar conta como "não conectada": a chave fica travada.
        apiMock.get.mockRejectedValue(new Error('rede'))
        montar(MelhorEnvioConta, { onEstado: (v: unknown) => visto.push(v) })
        await flushPromises()
        expect(visto[2]).toEqual({ disponivel: false, conectada: false })
    })

    it('sem conta: diz que o despacho depende dela e que desconectar desliga o despacho', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: false, desde: null }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        expect(w.text()).toContain('é preciso conectar a sua conta do Melhor Envio')
        expect(w.text()).not.toMatch(/estimad|balcão/)
    })

    it('sem conta: explica o que vai para o Melhor Envio e pede a URL de autorização (com o grupo, na conta do grupo)', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: false, desde: null }))
        apiMock.post.mockResolvedValue(recusa('sem permissão'))
        const w = montar(MelhorEnvioConta, { grupoId: 'g-1' })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/melhor-envio?grupo_id=g-1')
        expect(w.text()).toContain('o nome, o CPF, o')
        await w.find('[data-test="melhor-envio-conectar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/melhor-envio/conectar', { grupo_id: 'g-1' })
    })

    it('quem não gerencia o grupo vê o estado, mas não o botão', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: false, desde: null }))
        const w = montar(MelhorEnvioConta, { grupoId: 'g-1', podeEditar: false })
        await flushPromises()
        expect(w.find('[data-test="melhor-envio-conta"]').exists()).toBe(true)
        expect(w.find('[data-test="melhor-envio-conectar"]').exists()).toBe(false)
    })

    it('conectada: mostra desde quando e desconecta só depois de confirmar', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: true, desde: '2026-11-29T12:00:00.000Z' }))
        apiMock.delete.mockResolvedValue(ok({ conectada: false }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        expect(w.find('[data-test="melhor-envio-conectada"]').text()).toContain('29/11/2026')
        await w.find('[data-test="melhor-envio-desconectar"]').trigger('click')
        await flushPromises()
        expect(apiMock.delete).not.toHaveBeenCalled()
        noBody('[data-test="melhor-envio-desconectar-confirmar"]')!.click()
        await flushPromises()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/melhor-envio')
    })
})

describe('EtiquetaFrete — card da fila de Entregas', () => {
    it('sem etiqueta: gerar pede confirmação (sai dinheiro da carteira) e avisa o card', async () => {
        apiMock.post.mockResolvedValue(ok({ id: 'c-1' }))
        const w = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: false, servico: 'Jadlog .Package', coleta: true })
        expect(w.text()).toContain('Jadlog .Package')
        expect(w.text()).toContain('com coleta')
        await w.find('[data-test="etiqueta-gerar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).not.toHaveBeenCalled()
        noBody('[data-test="etiqueta-confirmar"]')!.click()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/c-1/frete-etiqueta', {})
        expect(w.findComponent(EtiquetaFrete).emitted('mudou')).toEqual([[true]])
    })

    it('recusa do servidor (saldo insuficiente) não marca o card como tendo etiqueta', async () => {
        apiMock.post.mockResolvedValue(recusa('Confira o saldo da sua carteira no Melhor Envio'))
        const w = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: false })
        await w.find('[data-test="etiqueta-gerar"]').trigger('click')
        await flushPromises()
        noBody('[data-test="etiqueta-confirmar"]')!.click()
        await flushPromises()
        expect(w.findComponent(EtiquetaFrete).emitted('mudou')).toBeUndefined()
        expect(document.body.textContent).toContain('Confira o saldo')
    })

    it('com etiqueta: imprimir vira um link para tocar; sem coleta, orienta a postar', async () => {
        apiMock.get.mockResolvedValue(ok({ url: 'https://melhorenvio.com.br/imprimir/abc', status: 'generated', rastreio: null }))
        const w = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: true, servico: 'Correios PAC', coleta: false })
        expect(w.find('[data-test="etiqueta-ok"]').text()).toContain('Correios PAC')
        expect(w.text()).toContain('ponto de postagem')
        await w.find('[data-test="etiqueta-imprimir"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/compras/c-1/frete-etiqueta')
        expect(w.find('[data-test="etiqueta-link"]').attributes('href')).toBe('https://melhorenvio.com.br/imprimir/abc')
    })

    it('com etiqueta e coleta: diz que a transportadora busca; cancelar confirma antes', async () => {
        apiMock.delete.mockResolvedValue(ok({ id: 'c-1' }))
        const w = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: true, coleta: true })
        expect(w.text()).toContain('busca o pacote')
        await w.find('[data-test="etiqueta-cancelar"]').trigger('click')
        await flushPromises()
        expect(apiMock.delete).not.toHaveBeenCalled()
        noBody('[data-test="etiqueta-confirmar"]')!.click()
        await flushPromises()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/compras/c-1/frete-etiqueta')
        expect(w.findComponent(EtiquetaFrete).emitted('mudou')).toEqual([[false]])
    })
})
