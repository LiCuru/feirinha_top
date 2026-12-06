import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'

// Modo lista (`emLista`) dos comprovantes no card de Minhas compras: cada
// comprovante é uma linha no desenho de "Itens do pedido" — "Comprovante N",
// a data do envio e o estado — no lugar das linhas rótulo/valor.

vi.mock('../../utils/api', () => ({ api: { get: vi.fn() } }))

const PIXEL = 'data:image/png;base64,iVBORw0KGgo='

async function montar(props: Record<string, unknown>) {
    const { default: ComprovantesPix } = await import('../ComprovantesPix.vue')
    const w = mount(ComprovantesPix, {
        props: { comprovantes: [{ imagem_url: PIXEL, enviado_em: '2026-11-23T12:00:00Z' }], pago: false, semDropdown: true, ...props },
        global: { plugins: [naive] },
    })
    await flushPromises()
    return w
}

describe('ComprovantesPix — modo lista', () => {
    it('emLista: uma linha com número, data do envio e estado; sem as linhas rótulo/valor', async () => {
        const w = await montar({ emLista: true, titulo: 'Pagamento' })
        expect(w.find('[data-test="cp-titulo"]').text()).toBe('Pagamento')
        const linha = w.find('[data-test="cp-linha"]')
        expect(linha.exists()).toBe(true)
        expect(linha.find('[data-test="cp-numero"]').text()).toBe('Comprovante 1')
        expect(linha.text()).toContain('enviado em 23/11/2026')
        expect(linha.find('[data-test="cp-linha-estado"]').text()).toBe('aguardando confirmação')
        expect(w.find('dl.cp-dados').exists()).toBe(false)
        expect(w.find('img.cp-img').exists()).toBe(true)
    })

    it('emLista com semEstado (recibo dos Correios): a linha não traz estado', async () => {
        const w = await montar({ emLista: true, semEstado: true })
        expect(w.find('[data-test="cp-linha"]').exists()).toBe(true)
        expect(w.find('[data-test="cp-linha-estado"]').exists()).toBe(false)
    })

    // Comprovante de gasto (prestação de contas): foto pública, sem proxy.
    it('publico: a url vai direto no <img>, sem baixar via api; sem data não escreve "enviado em"', async () => {
        const { api } = await import('../../utils/api')
        const w = await montar({ emLista: true, semEstado: true, publico: true, comprovantes: [{ imagem_url: 'https://x/nota.jpg' }] })
        expect(api.get).not.toHaveBeenCalled()
        expect(w.find('img.cp-img').attributes('src')).toBe('https://x/nota.jpg')
        expect(w.find('[data-test="cp-numero"]').text()).toBe('Comprovante 1')
        expect(w.find('[data-test="cp-linha"]').text()).not.toContain('enviado em')
    })

    it('sem emLista o modo aberto continua com as linhas rótulo/valor', async () => {
        const w = await montar({})
        expect(w.find('[data-test="cp-linha"]').exists()).toBe(false)
        expect(w.find('dl.cp-dados').exists()).toBe(true)
    })
})
