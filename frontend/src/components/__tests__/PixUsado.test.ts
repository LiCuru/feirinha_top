import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'

const apiMock = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))
vi.mock('naive-ui', async (orig) => ({ ...(await orig<typeof import('naive-ui')>()), useMessage: () => ({ success: vi.fn(), error: vi.fn() }) }))

import PixUsado from '../PixUsado.vue'

const CODIGO = '00020126360014BR.GOV.BCB.PIX0114+5511999990000520400005303986540510.005802BR5905MARIA6009SAO PAULO62070503***6304ABCD'
const montar = (props: Record<string, unknown>) => mount(PixUsado, { props: props as any, global: { plugins: [naive] } })

describe('PixUsado — código e QR do pagamento, para auditoria', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        ;(globalThis.URL as any).createObjectURL = vi.fn(() => 'blob:qr')
        ;(globalThis.URL as any).revokeObjectURL = vi.fn()
    })

    it('sem código não aparece nada', () => {
        const w = montar({ codigo: null, arquivoUrl: '/auth/x' })
        expect(w.find('[data-test="pix-usado"]').exists()).toBe(false)
    })

    it('fica fechado e não busca nada até clicar; aberto, mostra o QR do proxy e o código', async () => {
        apiMock.get.mockResolvedValue({ ok: true, blob: async () => new Blob(['png']) })
        const w = montar({ codigo: CODIGO, arquivoUrl: '/auth/repasses-lote/l1/qrcode/arquivo' })
        expect(w.find('[data-test="pix-usado-corpo"]').exists()).toBe(false)
        expect(apiMock.get).not.toHaveBeenCalled()
        await w.find('[data-test="pix-usado-abrir"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/repasses-lote/l1/qrcode/arquivo')
        expect(w.find('[data-test="pix-usado-qr"]').attributes('src')).toBe('blob:qr')
        expect((w.find('[data-test="pix-usado-codigo"] textarea').element as HTMLTextAreaElement).value).toBe(CODIGO)
        // Fechar e abrir de novo não busca a imagem outra vez.
        await w.find('[data-test="pix-usado-abrir"]').trigger('click')
        await w.find('[data-test="pix-usado-abrir"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledTimes(1)
    })

    it('proxy falhou: cai no QR do payload; sem nenhum dos dois, avisa e mantém o código', async () => {
        apiMock.get.mockResolvedValue({ ok: false, status: 404 })
        const comPayload = montar({ codigo: CODIGO, arquivoUrl: '/auth/compras/c1/qrcode/arquivo', qrDataUri: 'data:image/png;base64,AAAA' })
        await comPayload.find('[data-test="pix-usado-abrir"]').trigger('click')
        await flushPromises()
        expect(comPayload.find('[data-test="pix-usado-qr"]').attributes('src')).toBe('data:image/png;base64,AAAA')

        const semNada = montar({ codigo: CODIGO, arquivoUrl: '/auth/compras/c1/qrcode/arquivo' })
        await semNada.find('[data-test="pix-usado-abrir"]').trigger('click')
        await flushPromises()
        expect(semNada.find('[data-test="pix-usado-qr"]').exists()).toBe(false)
        expect(semNada.text()).toContain('Não foi possível carregar a imagem')
        expect(semNada.find('[data-test="pix-usado-codigo"]').exists()).toBe(true)
    })
})
