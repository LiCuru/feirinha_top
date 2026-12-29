import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// Motoboy pelo WhatsApp e Delivery por km (2026-11-30, D114). A API é simulada.

const get = vi.fn()
const post = vi.fn()
const put = vi.fn()
const del = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: any[]) => get(...a), post: (...a: any[]) => post(...a), put: (...a: any[]) => put(...a), delete: (...a: any[]) => del(...a) } }))
const msg = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }
vi.mock('naive-ui', async (orig) => ({ ...(await orig<typeof import('naive-ui')>()), useMessage: () => msg }))

import ChamarMotoboy from '../ChamarMotoboy.vue'
import DeliveryPorKm from '../DeliveryPorKm.vue'
import { mensagemDaCorrida, linkDaCorrida, linkCompartilharWhatsapp, pontoEmTexto } from '../../utils/motoboy'
import { deliveryPorKm, reiniciarRecursos } from '../../utils/recursos'

const resp = (ok: boolean, body: unknown) => ({ ok, json: async () => body })
const modalStub = { props: ['show'], template: '<div v-if="show" class="modal"><slot /><slot name="footer" /></div>' }
// O NModal de verdade teleporta para o body; aqui o conteúdo fica no lugar.
const stubs = { NModal: modalStub, Modal: modalStub }

const resumo = {
  loja: 'Horta da Lia',
  retirada: { bairro: 'Savassi', cidade: 'Belo Horizonte', uf: 'MG' },
  entrega: { bairro: 'Funcionários', cidade: 'Belo Horizonte', uf: 'MG' },
  distancia_km: 4.5, valor: 14, volumes: 2,
}
const REF = '6a5c1b9e-0f3d-4a7b-9c2e-1d4f5a6b7c8d.assinatura'

beforeEach(() => {
  get.mockReset(); post.mockReset(); put.mockReset(); del.mockReset()
  Object.values(msg).forEach((f) => f.mockReset())
  reiniciarRecursos()
})

describe('mensagem da corrida', () => {
  it('leva bairros, distância, valor e o link; nada além disso', () => {
    const link = linkDaCorrida(REF, 'https://feirinha.exemplo')
    expect(link).toBe(`https://feirinha.exemplo/corrida/${REF}`)
    const t = mensagemDaCorrida(resumo, link)
    expect(t).toContain('Retirada: Horta da Lia, Savassi, Belo Horizonte/MG')
    expect(t).toContain('Entrega: Funcionários, Belo Horizonte/MG')
    expect(t).toContain('Distância: 4,5 km')
    expect(t).toMatch(/Valor da corrida: R\$\s14,00/)
    expect(t.endsWith(link)).toBe(true)
    // D125: a mensagem avisa que é preciso cadastro e que quem vende confirma.
    expect(t).toContain('cadastro de entregador')
    expect(linkCompartilharWhatsapp(t)).toBe(`https://wa.me/?text=${encodeURIComponent(t)}`)
  })

  it('sem distância medida a linha some; sem bairro, fica a cidade', () => {
    const t = mensagemDaCorrida({ ...resumo, distancia_km: null }, 'https://x/corrida/y')
    expect(t).not.toContain('Distância')
    expect(pontoEmTexto({ bairro: null, cidade: 'Betim', uf: 'MG' })).toBe('Betim/MG')
  })
})

describe('ChamarMotoboy', () => {
  it('chama com o valor oferecido e mostra a mensagem com o link para o WhatsApp', async () => {
    const w = mount(ChamarMotoboy, { props: { compraId: 'c1', motoboy: null, freteValor: 14, distanciaKm: 4.5 }, global: { stubs } })
    await w.find('[data-test="motoboy-chamar"]').trigger('click')
    const chamada = { chamado_em: '2026-11-30T12:00:00Z', valor: 14, aceito_em: null, nome: null, whatsapp: null }
    post.mockResolvedValue(resp(true, { ref: REF, motoboy: chamada, resumo }))
    await w.find('[data-test="motoboy-confirmar"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/compras/c1/motoboy', { valor: 14 })
    expect(w.emitted('mudou')?.[0]).toEqual([chamada])
    expect(w.find('[data-test="motoboy-confirmar"]').exists()).toBe(false)
    expect(w.find('[data-test="motoboy-mensagem"]').text()).toContain(`/corrida/${REF}`)
    const href = w.find('[data-test="motoboy-whatsapp"]').attributes('href') ?? ''
    expect(href.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(href)).toContain(`/corrida/${REF}`)
  })

  it('aguardando aceite: Atualizar descobre quem aceitou; aceito mostra o nome e o WhatsApp do motoboy', async () => {
    const espera = { chamado_em: '2026-11-30T12:00:00Z', valor: 14, aceito_em: null, nome: null, whatsapp: null }
    const w = mount(ChamarMotoboy, { props: { compraId: 'c1', motoboy: espera }, global: { stubs } })
    expect(w.find('[data-test="motoboy-aguardando"]').exists()).toBe(true)
    const aceito = { ...espera, aceito_em: '2026-11-30T12:05:00Z', nome: 'Zé Moto', whatsapp: '31988887777' }
    post.mockResolvedValue(resp(true, { ref: REF, motoboy: aceito, resumo }))
    await w.find('[data-test="motoboy-atualizar"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/compras/c1/motoboy', {})
    expect(w.emitted('mudou')?.[0]).toEqual([aceito])
    await w.setProps({ motoboy: aceito })
    expect(w.find('[data-test="motoboy-aceito"]').text()).toContain('Zé Moto')
    expect(w.find('[data-test="motoboy-conversar"]').attributes('href')).toBe('https://wa.me/5531988887777')
  })

  it('motoboy avisou que entregou: o card mostra o aviso e manda registrar a entrega', async () => {
    const aceito = { chamado_em: '2026-11-30T12:00:00Z', valor: 14, aceito_em: '2026-11-30T12:05:00Z', nome: 'Zé Moto', whatsapp: '31988887777', avisou_entrega_em: null as string | null }
    const w = mount(ChamarMotoboy, { props: { compraId: 'c1', motoboy: aceito }, global: { stubs } })
    expect(w.find('[data-test="motoboy-avisou"]').exists()).toBe(false)
    await w.setProps({ motoboy: { ...aceito, avisou_entrega_em: '2026-11-30T12:40:00Z' } })
    const aviso = w.find('[data-test="motoboy-avisou"]').text()
    expect(aviso).toContain('Zé Moto avisou que entregou')
    expect(aviso).toContain('Registrar entrega')
    // Entregador com documento conferido: o card diz.
    expect(w.find('[data-test="motoboy-identificado"]').exists()).toBe(false)
    await w.setProps({ motoboy: { ...aceito, identificado: true } })
    expect(w.find('[data-test="motoboy-identificado"]').exists()).toBe(true)
  })

  it('D125: um entregador pediu a corrida; quem vende confirma ou recusa', async () => {
    const pediu = { chamado_em: '2026-12-11T12:00:00Z', valor: 14, pedido_em: '2026-12-11T12:03:00Z', aceito_em: null, nome: 'Zé Moto da Silva', whatsapp: '31988887777', identificado: true }
    const w = mount(ChamarMotoboy, { props: { compraId: 'c1', motoboy: pediu }, global: { stubs } })
    expect(w.find('[data-test="motoboy-pediu"]').text()).toContain('Zé Moto da Silva quer fazer esta entrega')
    expect(w.find('[data-test="chamar-motoboy"]').text()).toContain('documento de identidade conferido')
    // Ainda não é dele: nada de "Corrida com…".
    expect(w.find('[data-test="motoboy-aceito"]').exists()).toBe(false)

    const confirmado = { ...pediu, aceito_em: '2026-12-11T12:04:00Z' }
    post.mockResolvedValueOnce(resp(true, { motoboy: confirmado }))
    await w.find('[data-test="motoboy-confirmar-entregador"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/auth/compras/c1/motoboy/confirmar')
    expect(w.emitted('mudou')?.[0]).toEqual([confirmado])

    // Recusar: o card volta a "aguardando alguém pedir".
    const aberto = { ...pediu, pedido_em: null, nome: null, whatsapp: null, identificado: false }
    post.mockResolvedValueOnce(resp(true, { motoboy: aberto }))
    await w.find('[data-test="motoboy-recusar-entregador"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenLastCalledWith('/auth/compras/c1/motoboy/recusar')
    await w.setProps({ motoboy: aberto })
    expect(w.find('[data-test="motoboy-aguardando"]').exists()).toBe(true)
  })

  it('D125: o card oferece o link de cadastro de entregador para enviar ao grupo', () => {
    const w = mount(ChamarMotoboy, { props: { compraId: 'c1', motoboy: null }, global: { stubs } })
    const href = decodeURIComponent(w.find('[data-test="motoboy-convidar"]').attributes('href') ?? '')
    expect(href.startsWith('https://wa.me/?text=')).toBe(true)
    expect(href).toContain('/entregador')
    expect(href).toContain('documento de identidade')
  })

  it('cancelar pede confirmação e solta o pedido', async () => {
    const espera = { chamado_em: '2026-11-30T12:00:00Z', valor: 14, aceito_em: null, nome: null, whatsapp: null }
    const w = mount(ChamarMotoboy, { props: { compraId: 'c1', motoboy: espera }, global: { stubs } })
    await w.find('[data-test="motoboy-cancelar"]').trigger('click')
    expect(del).not.toHaveBeenCalled()
    del.mockResolvedValue(resp(true, { motoboy: null }))
    await w.find('[data-test="motoboy-cancelar-confirmar"]').trigger('click')
    await flushPromises()
    expect(del).toHaveBeenCalledWith('/auth/compras/c1/motoboy')
    expect(w.emitted('mudou')?.[0]).toEqual([null])
  })

  it('erro do servidor aparece e nada muda', async () => {
    const w = mount(ChamarMotoboy, { props: { compraId: 'c1', motoboy: null, freteValor: 10 }, global: { stubs } })
    await w.find('[data-test="motoboy-chamar"]').trigger('click')
    post.mockResolvedValue(resp(false, { error: 'Falta o WhatsApp de quem vende' }))
    await w.find('[data-test="motoboy-confirmar"]').trigger('click')
    await flushPromises()
    expect(msg.error).toHaveBeenCalledWith('Falta o WhatsApp de quem vende', expect.anything())
    expect(w.emitted('mudou')).toBeUndefined()
  })
})

describe('DeliveryPorKm', () => {
  it('some em servidor sem serviço de mapas', async () => {
    get.mockResolvedValue(resp(true, { compra_por_grupo: false, delivery_por_km: false }))
    const w = mount(DeliveryPorKm, { global: { stubs } })
    await flushPromises()
    expect(w.find('[data-test="delivery-km"]').exists()).toBe(false)
  })

  it('tem botão Salvar, desabilitado sem mudança, e grava na conta da pessoa ou do grupo', async () => {
    get.mockResolvedValue(resp(true, { compra_por_grupo: false, delivery_por_km: true }))
    const w = mount(DeliveryPorKm, { props: { inicial: 2, taxa: 5 }, global: { stubs } })
    await flushPromises()
    expect(deliveryPorKm.value).toBe(true)
    const salvar = () => w.find('[data-test="delivery-km-salvar"]')
    expect(salvar().attributes('disabled')).toBeDefined()
    ;(w.vm as any).valor = 3
    await flushPromises()
    put.mockResolvedValue(resp(true, {}))
    await salvar().trigger('click')
    await flushPromises()
    expect(put).toHaveBeenCalledWith('/auth/profile/entrega', { entrega_local_km_valor: 3 })
    expect(w.emitted('salvo')?.[0]).toEqual([3])

    const g = mount(DeliveryPorKm, { props: { inicial: 2, grupoId: 'g1' }, global: { stubs } })
    await flushPromises()
    ;(g.vm as any).valor = 0
    await flushPromises()
    await g.find('[data-test="delivery-km-salvar"]').trigger('click')
    await flushPromises()
    expect(put).toHaveBeenLastCalledWith('/auth/grupos/g1', { entrega_local_km_valor: null })
    expect(g.emitted('salvo')?.[0]).toEqual([null])
  })
})
