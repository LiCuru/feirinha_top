import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// Envio do documento de identidade na tela do entregador (D125): antes de
// subir, a pessoa vê o arquivo escolhido e confirma (2026-12-11).

const get = vi.fn()
const postForm = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: any[]) => get(...a), postForm: (...a: any[]) => postForm(...a) } }))
vi.mock('../../utils/realtime', () => ({ on: () => () => {} }))
vi.mock('../../utils/imageCompression', () => ({ prepararArquivoParaEnvio: async (f: File) => f }))
const confirmar = vi.fn()
vi.mock('../../utils/confirmarArquivo', () => ({ confirmarArquivo: (...a: any[]) => confirmar(...a) }))

import EnviarIdentidade from '../EnviarIdentidade.vue'

const resp = (ok: boolean, body: unknown) => ({ ok, json: async () => body })
const foto = (nome: string) => new File(['x'], nome, { type: 'image/jpeg' })

async function escolher(w: ReturnType<typeof mount>, arquivo: File) {
  const input = w.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [arquivo], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

beforeEach(() => { get.mockReset(); postForm.mockReset(); confirmar.mockReset() })

describe('EnviarIdentidade: confirmar a foto antes de enviar', () => {
  it('mostra a confirmação com o arquivo escolhido; "Escolher outro" não envia nada e deixa escolher de novo', async () => {
    const w = mount(EnviarIdentidade, { props: { statusInicial: 'nenhum' } })
    confirmar.mockResolvedValueOnce(false)
    const errada = foto('foto-errada.jpg')
    await escolher(w, errada)
    expect(confirmar).toHaveBeenCalledTimes(1)
    expect(confirmar.mock.calls[0]?.[0]).toBe(errada)
    expect(String(confirmar.mock.calls[0]?.[1]?.titulo)).toContain('documento de identidade')
    expect(postForm).not.toHaveBeenCalled()
    // O botão continua na tela: dá para escolher outra foto.
    expect(w.find('[data-test="ei-enviar"]').exists()).toBe(true)

    confirmar.mockResolvedValueOnce(true)
    postForm.mockResolvedValueOnce(resp(true, { status: 'pendente', enviado_em: '2026-12-11T18:00:00Z', motivo: null }))
    const certa = foto('rg.jpg')
    await escolher(w, certa)
    expect(postForm).toHaveBeenCalledTimes(1)
    expect(postForm.mock.calls[0]?.[0]).toBe('/auth/identidade/documento')
    expect((postForm.mock.calls[0]?.[1] as FormData).get('file')).toBeInstanceOf(File)
    expect(w.find('[data-test="ei-pendente"]').exists()).toBe(true)
    expect(w.emitted('mudou')?.[0]).toEqual(['pendente'])
  })

  // 2026-12-20: o documento enviado aparece na tela (foto) e é avisado à tela de fora.
  it('depois de enviar, mostra a prévia da foto e emite `enviado`; PDF mostra o nome', async () => {
    const criar = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:previa-do-rg')
    const w = mount(EnviarIdentidade, { props: { statusInicial: 'nenhum' } })
    confirmar.mockResolvedValue(true)
    postForm.mockResolvedValue(resp(true, { status: 'pendente', enviado_em: '2026-12-20T18:00:00Z', motivo: null }))
    await escolher(w, foto('rg.jpg'))
    const img = w.find('[data-test="previa-documento"] img')
    expect(img.attributes('src')).toBe('blob:previa-do-rg')
    expect(img.attributes('data-lightbox')).toBeDefined()
    expect(w.emitted('enviado')?.[0]?.[0]).toEqual({ url: 'blob:previa-do-rg', nome: 'rg.jpg' })
    w.unmount()

    const w2 = mount(EnviarIdentidade, { props: { statusInicial: 'nenhum' } })
    await escolher(w2, new File(['x'], 'cnh.pdf', { type: 'application/pdf' }))
    expect(w2.find('[data-test="previa-documento"]').text()).toContain('cnh.pdf')
    expect(w2.find('[data-test="previa-documento"] img').exists()).toBe(false)
    criar.mockRestore()
  })

  it('documento recusado: enviar outro também passa pela confirmação', async () => {
    const w = mount(EnviarIdentidade, { props: { statusInicial: 'rejeitada', motivoInicial: 'foto ilegível' } })
    confirmar.mockResolvedValueOnce(false)
    await escolher(w, foto('outra.jpg'))
    expect(confirmar).toHaveBeenCalledTimes(1)
    expect(postForm).not.toHaveBeenCalled()
    expect(w.find('[data-test="ei-rejeitada"]').exists()).toBe(true)
  })
})
