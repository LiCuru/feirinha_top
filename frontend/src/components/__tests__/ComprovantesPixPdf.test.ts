import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'
import ComprovantesPix from '../ComprovantesPix.vue'

// 2026-12-27: documento de quem quer vender pode ser PDF. A moderação recebe só
// o caminho do arquivo, sem `is_pdf`: antes aparecia uma imagem quebrada.
const { get } = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: { get } }))

async function montar(type: string) {
    get.mockResolvedValue({ ok: true, blob: async () => new Blob(['x'], { type }) })
    const w = mount(ComprovantesPix, {
        global: { plugins: [naive] },
        props: { comprovantes: [{ imagem_url: '/auth/x/arquivo', enviado_em: null }], pago: false, rotulo: 'Documento', rotuloItem: 'Documento', semDropdown: true, semEstado: true },
    })
    await flushPromises()
    return w
}

describe('ComprovantesPix — PDF sem a marca is_pdf', () => {
    it('PDF: botão que abre o arquivo, sem imagem quebrada', async () => {
        const w = await montar('application/pdf')
        expect(w.find('[data-test="cp-abrir-pdf"]').attributes('href')).toMatch(/^blob:/)
        expect(w.find('img').exists()).toBe(false)
    })
    it('foto: continua aparecendo aberta', async () => {
        const w = await montar('image/jpeg')
        expect(w.find('img').exists()).toBe(true)
        expect(w.find('[data-test="cp-abrir-pdf"]').exists()).toBe(false)
    })
})
