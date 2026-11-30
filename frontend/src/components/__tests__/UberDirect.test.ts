import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// Uber Direct (2026-11-29): a conta em Configurações e o entregador no card
// da fila de Entregas. A API é simulada.

const get = vi.fn()
const post = vi.fn()
const del = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: any[]) => get(...a), post: (...a: any[]) => post(...a), delete: (...a: any[]) => del(...a) } }))
const msg = { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
vi.mock('naive-ui', async (orig) => ({ ...(await orig<typeof import('naive-ui')>()), useMessage: () => msg }))

import UberDirectConta from '../UberDirectConta.vue'
import EntregaUber from '../EntregaUber.vue'
import { rotuloStatusUber } from '../../utils/uberDirect'

const resp = (ok: boolean, body: unknown) => ({ ok, json: async () => body })
const modalStub = { props: ['show'], template: '<div v-if="show" class="modal"><slot /></div>' }
// O NModal de verdade teleporta para o body; aqui o conteúdo fica no lugar.
const stubs = { NModal: modalStub, Modal: modalStub }

beforeEach(() => {
  get.mockReset(); post.mockReset(); del.mockReset()
  Object.values(msg).forEach((f) => f.mockReset())
})

describe('UberDirectConta', () => {
  it('some quando o servidor não tem a integração', async () => {
    get.mockResolvedValue(resp(true, { disponivel: false, conectada: false, desde: null }))
    const w = mount(UberDirectConta, { global: { stubs } })
    await flushPromises()
    expect(w.find('[data-test="uber-direct-conta"]').exists()).toBe(false)
  })

  it('tem botão Salvar, desabilitado até preencher os três campos, e envia as credenciais', async () => {
    get.mockResolvedValueOnce(resp(true, { disponivel: true, conectada: false, desde: null }))
    const w = mount(UberDirectConta, { props: { grupoId: 'g1' }, global: { stubs } })
    await flushPromises()
    expect(get).toHaveBeenCalledWith('/auth/uber-direct?grupo_id=g1')
    const salvar = w.find('[data-test="uber-direct-salvar"]')
    expect(salvar.attributes('disabled')).toBeDefined()
    await w.find('[data-test="uber-direct-customer-id"] input').setValue('6a5c1b9e-0f3d-4a7b-9c2e-1d4f5a6b7c8d')
    await w.find('[data-test="uber-direct-client-id"] input').setValue('cliente-de-teste')
    await w.find('[data-test="uber-direct-client-secret"] input').setValue('segredo-de-teste')
    post.mockResolvedValue(resp(true, { conectada: true }))
    get.mockResolvedValueOnce(resp(true, { disponivel: true, conectada: true, desde: '2026-11-29T12:00:00Z' }))
    await w.find('[data-test="uber-direct-salvar"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/uber-direct', {
      grupo_id: 'g1', customer_id: '6a5c1b9e-0f3d-4a7b-9c2e-1d4f5a6b7c8d', client_id: 'cliente-de-teste', client_secret: 'segredo-de-teste',
    })
    expect(w.find('[data-test="uber-direct-conectada"]').exists()).toBe(true)
    // Depois de salvo, o segredo não fica em tela.
    expect(w.html()).not.toContain('segredo-de-teste')
  })

  it('credencial recusada mostra o motivo e não muda de estado', async () => {
    get.mockResolvedValue(resp(true, { disponivel: true, conectada: false, desde: null }))
    const w = mount(UberDirectConta, { global: { stubs } })
    await flushPromises()
    await w.find('[data-test="uber-direct-customer-id"] input').setValue('6a5c1b9e-0f3d-4a7b-9c2e-1d4f5a6b7c8d')
    await w.find('[data-test="uber-direct-client-id"] input').setValue('cliente-de-teste')
    await w.find('[data-test="uber-direct-client-secret"] input').setValue('segredo-errado')
    post.mockResolvedValue(resp(false, { error: 'A Uber não aceitou estas credenciais' }))
    await w.find('[data-test="uber-direct-salvar"]').trigger('click')
    await flushPromises()
    expect(msg.error).toHaveBeenCalledWith('A Uber não aceitou estas credenciais', expect.anything())
    expect(w.find('[data-test="uber-direct-conectada"]').exists()).toBe(false)
  })

  it('quem não gerencia o grupo não vê o formulário', async () => {
    get.mockResolvedValue(resp(true, { disponivel: true, conectada: false, desde: null }))
    const w = mount(UberDirectConta, { props: { grupoId: 'g1', podeEditar: false }, global: { stubs } })
    await flushPromises()
    expect(w.find('[data-test="uber-direct-salvar"]').exists()).toBe(false)
  })
})

describe('EntregaUber', () => {
  it('mostra o preço da Uber antes de pedir e avisa quando passa da taxa cobrada', async () => {
    const w = mount(EntregaUber, { props: { compraId: 'c1', uber: null, freteValor: 8 }, global: { stubs } })
    post.mockResolvedValueOnce(resp(true, { quote_id: 'dqt_abc123', valor: 12.5, minutos: 34 }))
    await w.find('[data-test="uber-chamar"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/compras/c1/frete-uber/cotacao', {})
    const texto = w.find('.modal').text()
    expect(texto).toContain('12,50')
    expect(texto).toContain('34 min')
    expect(texto).toContain('4,50')
    // Nada foi pedido ainda.
    expect(post).toHaveBeenCalledTimes(1)

    post.mockResolvedValueOnce(resp(true, { frete: { uber: { status: 'pending', rastreio_url: 'https://www.ubereats.com/orders/abc' } } }))
    await w.find('[data-test="uber-confirmar"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenLastCalledWith('/auth/compras/c1/frete-uber', { quote_id: 'dqt_abc123' })
    expect(w.emitted('mudou')?.[0]).toEqual([{ status: 'pending', rastreio_url: 'https://www.ubereats.com/orders/abc' }])
  })

  it('cotação recusada não abre a confirmação', async () => {
    const w = mount(EntregaUber, { props: { compraId: 'c1', uber: null }, global: { stubs } })
    post.mockResolvedValueOnce(resp(false, { error: 'Falta o WhatsApp de quem comprou' }))
    await w.find('[data-test="uber-chamar"]').trigger('click')
    await flushPromises()
    expect(w.find('.modal').exists()).toBe(false)
    expect(msg.error).toHaveBeenCalled()
  })

  it('com entregador pedido: estado em português, link, atualizar e cancelar', async () => {
    const w = mount(EntregaUber, { props: { compraId: 'c1', uber: { status: 'pickup', rastreio_url: 'https://www.ubereats.com/orders/abc' } }, global: { stubs } })
    expect(w.find('[data-test="uber-status"]').text()).toContain('entregador a caminho de quem vende')
    expect(w.find('[data-test="uber-link"]').attributes('href')).toBe('https://www.ubereats.com/orders/abc')

    get.mockResolvedValueOnce(resp(true, { status: 'dropoff', rastreio_url: 'https://www.ubereats.com/orders/abc', entregador: 'João', ativa: true }))
    await w.find('[data-test="uber-atualizar"]').trigger('click')
    await flushPromises()
    expect(w.emitted('mudou')?.[0]).toEqual([{ status: 'dropoff', rastreio_url: 'https://www.ubereats.com/orders/abc' }])

    await w.find('[data-test="uber-cancelar"]').trigger('click')
    del.mockResolvedValueOnce(resp(true, {}))
    await w.find('[data-test="uber-confirmar"]').trigger('click')
    await flushPromises()
    expect(del).toHaveBeenCalledWith('/auth/compras/c1/frete-uber')
    expect(w.emitted('mudou')?.[1]).toEqual([null])
  })

  it('cancelada pela Uber: avisa e solta o pedido', async () => {
    const w = mount(EntregaUber, { props: { compraId: 'c1', uber: { status: 'pending', rastreio_url: null } }, global: { stubs } })
    get.mockResolvedValueOnce(resp(true, { status: 'canceled', rastreio_url: null, entregador: null, ativa: false }))
    await w.find('[data-test="uber-atualizar"]').trigger('click')
    await flushPromises()
    expect(msg.warning).toHaveBeenCalled()
    expect(w.emitted('mudou')?.[0]).toEqual([null])
  })

  it('entregue: some o cancelar e lembra da baixa', () => {
    const w = mount(EntregaUber, { props: { compraId: 'c1', uber: { status: 'delivered', rastreio_url: null } }, global: { stubs } })
    expect(w.find('[data-test="uber-cancelar"]').exists()).toBe(false)
    expect(w.text()).toContain('Registrar entrega')
    expect(rotuloStatusUber('algo_novo')).toBe('em andamento')
  })
})
