import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'

const get = vi.fn()
const post = vi.fn()
const patch = vi.fn()
const del = vi.fn()
const sucesso = vi.fn()
const erro = vi.fn()
vi.mock('../../utils/api', () => ({ api: {
  get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a),
  patch: (...a: unknown[]) => patch(...a), delete: (...a: unknown[]) => del(...a),
} }))
vi.mock('naive-ui', async (orig) => ({ ...(await orig<typeof import('naive-ui')>()), useMessage: () => ({ error: erro, success: sucesso }) }))

import FeirinhasConfiadas from '../FeirinhasConfiadas.vue'

// Federação (D116) — aba "Feirinhas" da moderação: a lista de confiança.

const feirinha = (extra: Record<string, unknown> = {}) => ({
  id: 'f1', nome: 'Feirinha do Norte', url_site: 'https://norte.exemplo.org', url_catalogo: 'https://norte.exemplo.org/federacao/catalogo',
  teto_anuncios: 200, ativa: true, cortada_motivo: null, ultima_busca_em: '2026-12-05T15:00:00.000Z', ultimo_sucesso_em: '2026-12-05T15:00:00.000Z',
  ultimo_erro: null, ultima_contagem: 12, anuncios_no_ar: 12, anuncios_ocultos: 0, no_ar: true, ...extra,
})
const ok = (body: unknown, status = 200) => ({ ok: true, status, json: async () => body })
const montar = async (body: unknown) => {
  get.mockResolvedValue(ok(body))
  const w = mount(FeirinhasConfiadas, { global: { plugins: [naive] } })
  await flushPromises()
  return w
}

beforeEach(() => { for (const f of [get, post, patch, del, sucesso, erro]) f.mockReset() })

describe('FeirinhasConfiadas', () => {
  it('avisa quando a federação está desligada no servidor e não deixa buscar', async () => {
    const w = await montar({ federacao: false, feirinhas: [feirinha()] })
    expect(w.find('[data-test="federacao-desligada"]').exists()).toBe(true)
    expect(w.find('[data-test="feirinha-buscar"]').attributes('disabled')).toBeDefined()
  })

  it('diz em palavras simples o estado de cada feirinha', async () => {
    const w = await montar({ federacao: true, feirinhas: [
      feirinha(),
      feirinha({ id: 'f2', nome: 'Sul', ultima_busca_em: null, ultimo_sucesso_em: null, no_ar: false, anuncios_no_ar: 0 }),
      feirinha({ id: 'f3', nome: 'Leste', no_ar: false, anuncios_no_ar: 0, ultimo_erro: 'O endereço respondeu 500' }),
      feirinha({ id: 'f4', nome: 'Oeste', ativa: false, no_ar: false, anuncios_no_ar: 0, cortada_motivo: 'anúncio falso' }),
      feirinha({ id: 'f5', nome: 'Centro', anuncios_no_ar: 1, anuncios_ocultos: 2 }),
    ] })
    const itens = w.findAll('[data-test="feirinha-item"]')
    expect(itens).toHaveLength(5)
    expect(itens[0].find('[data-test="feirinha-estado"]').text()).toContain('12 anúncios no ar')
    expect(itens[1].find('[data-test="feirinha-estado"]').text()).toBe('Ainda não foi buscada')
    expect(itens[2].find('[data-test="feirinha-estado"]').text()).toContain('Fora do ar aqui')
    expect(itens[2].find('[data-test="feirinha-erro"]').text()).toContain('respondeu 500')
    expect(itens[3].find('[data-test="feirinha-estado"]').text()).toContain('Cortada')
    expect(itens[3].text()).toContain('anúncio falso')
    expect(itens[3].find('[data-test="feirinha-religar"]').exists()).toBe(true)
    expect(itens[3].find('[data-test="feirinha-buscar"]').exists()).toBe(false)
    expect(itens[4].find('[data-test="feirinha-estado"]').text()).toContain('1 anúncio no ar')
    expect(itens[4].find('[data-test="feirinha-estado"]').text()).toContain('2 escondido(s)')
  })

  it('adicionar manda nome, endereço e teto; o catálogo só vai se foi preenchido', async () => {
    const w = await montar({ federacao: true, feirinhas: [] })
    expect(w.find('[data-test="feirinha-salvar"]').attributes('disabled')).toBeDefined()
    await w.find('[data-test="feirinha-nome"] input').setValue('  Feirinha do Norte ')
    await w.find('[data-test="feirinha-url"] input').setValue('https://norte.exemplo.org')
    post.mockResolvedValue(ok({ id: 'f1' }, 201))
    await w.find('[data-test="feirinha-salvar"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/moderacao/feirinhas', { nome: 'Feirinha do Norte', url_site: 'https://norte.exemplo.org', teto_anuncios: 200 })
    expect(sucesso).toHaveBeenCalled()
  })

  it('o erro do servidor aparece como veio', async () => {
    const w = await montar({ federacao: true, feirinhas: [] })
    await w.find('[data-test="feirinha-nome"] input').setValue('Feira X')
    await w.find('[data-test="feirinha-url"] input').setValue('http://x.org')
    post.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: 'Endereço do site: O endereço precisa começar com https://' }) })
    await w.find('[data-test="feirinha-salvar"]').trigger('click')
    await flushPromises()
    expect(erro).toHaveBeenCalledWith('Endereço do site: O endereço precisa começar com https://')
  })

  it('"Buscar agora" mostra quantos vieram, ou o motivo da falha', async () => {
    const w = await montar({ federacao: true, feirinhas: [feirinha()] })
    post.mockResolvedValueOnce(ok({ ok: true, anuncios: 3, descartados: 1, alem_do_teto: 0 }))
    await w.find('[data-test="feirinha-buscar"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/moderacao/feirinhas/f1/buscar', {})
    expect(sucesso).toHaveBeenCalledWith('3 anúncios trazidos (1 fora do formato)')

    post.mockResolvedValueOnce(ok({ ok: false, erro: 'O endereço demorou demais para responder' }))
    await w.find('[data-test="feirinha-buscar"]').trigger('click')
    await flushPromises()
    expect(erro).toHaveBeenCalledWith('O endereço demorou demais para responder')
  })

  it('lista os anúncios escondidos de uma feirinha e deixa mostrar de novo', async () => {
    const w = await montar({ federacao: true, feirinhas: [feirinha({ anuncios_ocultos: 1 })] })
    get.mockResolvedValueOnce(ok([{ id: 'a9', titulo: 'Mel falso', vendedor_nome: 'Zé', oculto_em: '2026-12-05T12:00:00.000Z', oculto_motivo: 'preço enganoso' }]))
    await w.find('[data-test="feirinha-ver-ocultos"]').trigger('click')
    await flushPromises()
    expect(get).toHaveBeenCalledWith('/auth/moderacao/feirinhas/f1/ocultos')
    const o = w.find('[data-test="feirinha-oculto"]')
    expect(o.text()).toContain('Mel falso')
    expect(o.text()).toContain('preço enganoso')
    post.mockResolvedValue(ok({ id: 'a9' }))
    get.mockResolvedValue(ok({ federacao: true, feirinhas: [feirinha()] }))
    await o.find('[data-test="feirinha-mostrar"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/moderacao/anuncios-de-fora/a9/mostrar', {})
    expect(w.find('[data-test="feirinha-oculto"]').exists()).toBe(false)
  })

  it('o teto só salva pelo botão, e o botão só acende quando o valor mudou', async () => {
    const w = await montar({ federacao: true, feirinhas: [feirinha()] })
    expect(w.find('[data-test="feirinha-teto-salvar"]').attributes('disabled')).toBeDefined()
    ;(w.vm as any).tetos.f1 = 50
    await flushPromises()
    expect(w.find('[data-test="feirinha-teto-salvar"]').attributes('disabled')).toBeUndefined()
    patch.mockResolvedValue(ok({}))
    await w.find('[data-test="feirinha-teto-salvar"]').trigger('click')
    await flushPromises()
    expect(patch).toHaveBeenCalledWith('/auth/moderacao/feirinhas/f1', { teto_anuncios: 50 })
  })
})
