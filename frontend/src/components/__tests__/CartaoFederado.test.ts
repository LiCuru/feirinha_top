import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'

const post = vi.fn()
const sucesso = vi.fn()
const erro = vi.fn()
vi.mock('../../utils/api', () => ({ api: { post: (...a: unknown[]) => post(...a) } }))
vi.mock('naive-ui', async (orig) => ({ ...(await orig<typeof import('naive-ui')>()), useMessage: () => ({ error: erro, success: sucesso }) }))

import CartaoFederado, { type ItemFederado } from '../CartaoFederado.vue'

// Federação (D116) — o cartão de um anúncio de outra feirinha no feed.

const item = (extra: Partial<ItemFederado> = {}): ItemFederado => ({
  id: 'a1',
  federado: { feirinha_id: 'f1', feirinha_nome: 'Feirinha do Norte', url_anuncio: 'https://norte.exemplo.org/produto/abc', url_vendedor: 'https://norte.exemplo.org/u/bia-mel' },
  titulo: 'Mel silvestre', descricao: 'Pote de 500 g', preco_min: 25, preco_max: 25, unidade: 'unidade',
  imagens: [{ id: 'a1:0', imagem_url: 'https://acervo.exemplo/federacao/a.jpg', principal: true }],
  tags: [{ id: 'fed:Mel', nome: 'Mel' }],
  vendedor_nome: 'Bia do Mel', vendedor_tipo: 'pessoa',
  entrega_local_disponivel: true, entrega_retirada_disponivel: false, entrega_correios_disponivel: true, entrega_local_confirmada: true,
  ...extra,
})
const montar = (props: Record<string, unknown> = {}) => mount(CartaoFederado, { props: { item: item(), ...props }, global: { plugins: [naive] }, attachTo: document.body })

beforeEach(() => { for (const f of [post, sucesso, erro]) f.mockReset() })

describe('CartaoFederado', () => {
  it('diz de qual feirinha é e manda o toque para a página de lá, em outra aba', () => {
    const w = montar()
    expect(w.find('[data-test="federado-origem"]').text()).toContain('De outra feirinha')
    expect(w.find('[data-test="federado-origem"]').text()).toContain('Feirinha do Norte')
    for (const alvo of ['[data-test="federado-titulo"]', '[data-test="federado-ver"]', 'a.foto']) {
      const a = w.find(alvo)
      expect(a.attributes('href')).toBe('https://norte.exemplo.org/produto/abc')
      expect(a.attributes('target')).toBe('_blank')
      expect(a.attributes('rel')).toBe('noopener')
    }
    expect(w.find('[data-test="federado-ver"]').text()).toBe('Ver em Feirinha do Norte')
    expect(w.text()).toContain('A compra é feita lá')
    // Sem carrinho, estoque nem avaliação.
    expect(w.text()).not.toMatch(/dispon[ií]ve|carrinho|Comprar/i)
  })

  it('com várias fotos ou produção vinculada vira carrossel; o slide da produção abre a página dela na outra feirinha', async () => {
    // Uma foto só e nenhuma produção: a foto simples de sempre.
    expect(montar().find('[data-test="federado-carrossel"]').exists()).toBe(false)

    const abrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const w = montar({ item: item({
      imagens: [
        { id: 'a1:0', imagem_url: 'https://acervo.exemplo/federacao/a.jpg', principal: true },
        { id: 'a1:1', imagem_url: 'https://acervo.exemplo/federacao/b.jpg', principal: false },
      ],
      producoes: [{ id: 'p1', imagem_url: 'https://acervo.exemplo/federacao/p.jpg', url: 'https://norte.exemplo.org/atividades/p1' }],
    }) })
    expect(w.find('[data-test="federado-carrossel"]').exists()).toBe(true)
    expect(w.find('a.foto').exists()).toBe(false)
    const producao = w.find('[data-test="federado-slide-producao"]')
    expect(producao.text()).toContain('Clique para ver a produção')
    expect(producao.text()).toContain('em Feirinha do Norte')

    const toque = async (alvo: ReturnType<typeof w.find>, dx = 0) => {
      await alvo.trigger('pointerdown', { pointerId: 1, clientX: 50, clientY: 50 })
      await alvo.trigger('pointerup', { pointerId: 1, clientX: 50 + dx, clientY: 50 })
    }
    await toque(producao)
    expect(abrir).toHaveBeenLastCalledWith('https://norte.exemplo.org/atividades/p1', '_blank', 'noopener')
    await toque(w.find('[data-test="federado-slide-foto"]'))
    expect(abrir).toHaveBeenLastCalledWith('https://norte.exemplo.org/produto/abc', '_blank', 'noopener')
    // Arrastar para trocar de slide não abre nada.
    abrir.mockClear()
    await toque(producao, 80)
    expect(abrir).not.toHaveBeenCalled()
    abrir.mockRestore()
  })

  it('o nome de quem vende só é link quando a vitrine de lá é pública', () => {
    const comLink = montar().find('[data-test="federado-vendedor"]')
    expect(comLink.element.tagName).toBe('A')
    expect(comLink.attributes('href')).toBe('https://norte.exemplo.org/u/bia-mel')
    const semLink = montar({ item: item({ federado: { ...item().federado, url_vendedor: null } }) }).find('[data-test="federado-vendedor"]')
    expect(semLink.element.tagName).toBe('SPAN')
    expect(semLink.text()).toBe('Bia do Mel')
  })

  it('preço, "desde" quando há faixa, e a entrega nas palavras do cartão de casa', () => {
    expect(montar().find('[data-test="federado-preco"]').text().replace(/\s+/g, ' ')).toBe('R$ 25,00 / unidade')
    expect(montar({ item: item({ preco_max: 40 }) }).find('[data-test="federado-preco"]').text()).toContain('desde')
    expect(montar({ item: item({ preco_min: null }) }).find('[data-test="federado-preco"]').exists()).toBe(false)
    expect(montar().find('[data-test="federado-entrega"]').text()).toBe('Envio por transportadora ou entrega')
    const semPin = montar({ item: item({ entrega_local_confirmada: false }) }).find('[data-test="federado-entrega"]').text()
    expect(semPin).toContain('a confirmar pela sua cidade')
    const nada = item({ entrega_local_disponivel: false, entrega_correios_disponivel: false })
    expect(montar({ item: nada }).find('[data-test="federado-entrega"]').text()).toBe('Vendedor não atende sua cidade')
    const nadaSemPin = { ...nada, entrega_local_confirmada: false }
    expect(montar({ item: nadaSemPin }).find('[data-test="federado-entrega"]').text()).toBe('Retirada / entrega a combinar com o vendedor')
  })

  it('tocar na etiqueta filtra o feed só quando o feed pede', async () => {
    const parado = montar()
    await parado.find('[data-test="federado-tag"]').trigger('click')
    expect(parado.emitted('filtrar-etiqueta')).toBeUndefined()
    const filtra = montar({ etiquetasFiltram: true })
    await filtra.find('[data-test="federado-tag"]').trigger('click')
    expect(filtra.emitted('filtrar-etiqueta')).toEqual([['Mel']])
  })

  it('"Esconder" só aparece para a moderação, pede motivo e avisa a lista', async () => {
    expect(montar().find('[data-test="federado-esconder"]').exists()).toBe(false)
    const w = montar({ podeModerar: true })
    await w.find('[data-test="federado-esconder"]').trigger('click')
    await flushPromises()
    const confirmar = () => document.querySelector('[data-test="federado-esconder-confirmar"]') as HTMLButtonElement
    expect(confirmar().disabled).toBe(true)
    ;(w.vm as any).motivo = 'preço enganoso'
    await flushPromises()
    expect(confirmar().disabled).toBe(false)
    post.mockResolvedValue({ ok: true, json: async () => ({ id: 'a1' }) })
    confirmar().click()
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/moderacao/anuncios-de-fora/a1/ocultar', { motivo: 'preço enganoso' })
    expect(w.emitted('ocultado')).toEqual([['a1']])
  })
})
