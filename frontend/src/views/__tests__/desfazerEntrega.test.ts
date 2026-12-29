// 2026-12-26, a pedido dela: a entrega marcada por engano se desfaz por 30
// minutos (entrega em mãos e retirada; despacho não). Quem decide de verdade
// é o servidor; aqui é só o que a tela oferece.
import { describe, it, expect } from 'vitest'
import { entregaDesfazivel, podeDesfazer, statusAntesDaEntrega, DESFAZER_ENTREGA_MINUTOS } from '../mercado/useMercadoVendas'
import { entregaAindaDesfazivel, DESFAZER_ENTREGA_MINUTOS_HISTORICO } from '../mercado/useMercadoEntregas'

const AGORA = new Date('2026-12-26T15:00:00Z').getTime()
const ha = (min: number) => new Date(AGORA - min * 60_000).toISOString()
const pedido = (extra: Record<string, unknown> = {}) => ({
  id: 'c1', status: 'entregue', frete: { metodo: 'local' },
  workflow: { entregue: { at: ha(10), por: null } },
  eventos: [
    { acao: 'conferir', de_status: 'separado', para_status: 'conferido' },
    { acao: 'entregar', de_status: 'conferido', para_status: 'entregue' },
  ],
  ...extra,
}) as any

describe('desfazer a entrega marcada por engano', () => {
  it('a tela oferece desfazer até 30 minutos depois da marcação', () => {
    expect(DESFAZER_ENTREGA_MINUTOS).toBe(30)
    expect(entregaDesfazivel(pedido(), AGORA)).toBe(true)
    expect(entregaDesfazivel(pedido({ workflow: { entregue: { at: ha(29) } } }), AGORA)).toBe(true)
    expect(entregaDesfazivel(pedido({ workflow: { entregue: { at: ha(31) } } }), AGORA)).toBe(false)
  })

  it('despacho (postado), pedido em outra etapa ou sem data da entrega: não oferece', () => {
    expect(entregaDesfazivel(pedido({ frete: { metodo: 'correios' } }), AGORA)).toBe(false)
    expect(entregaDesfazivel(pedido({ status: 'conferido' }), AGORA)).toBe(false)
    expect(entregaDesfazivel(pedido({ workflow: { entregue: null } }), AGORA)).toBe(false)
  })

  it('podeDesfazer continua valendo para pago, separado e conferido', () => {
    for (const status of ['pago', 'separado', 'conferido']) expect(podeDesfazer(pedido({ status }))).toBe(true)
    expect(podeDesfazer(pedido({ status: 'cancelado' }))).toBe(false)
  })

  it('o pedido volta para a etapa em que estava antes da entrega', () => {
    expect(statusAntesDaEntrega(pedido())).toBe('conferido')
    expect(statusAntesDaEntrega(pedido({ eventos: [{ acao: 'entregar', de_status: 'pago', para_status: 'entregue' }] }))).toBe('pago')
    // entregou, desfez e entregou de novo a partir de "separado": vale a última
    expect(statusAntesDaEntrega(pedido({ eventos: [
      { acao: 'entregar', de_status: 'conferido', para_status: 'entregue' },
      { acao: 'reverter', de_status: 'entregue', para_status: 'conferido' },
      { acao: 'reverter', de_status: 'conferido', para_status: 'separado' },
      { acao: 'entregar', de_status: 'separado', para_status: 'entregue' },
    ] }))).toBe('separado')
    expect(statusAntesDaEntrega(pedido({ eventos: [] }))).toBe('conferido')
  })

  it('no Histórico de entregas o botão aparece com a mesma regra: 30 minutos, sem despacho', () => {
    expect(DESFAZER_ENTREGA_MINUTOS_HISTORICO).toBe(DESFAZER_ENTREGA_MINUTOS)
    expect(entregaAindaDesfazivel({ frete_metodo: 'local', entregue_em: ha(5) }, AGORA)).toBe(true)
    expect(entregaAindaDesfazivel({ frete_metodo: 'retirada', entregue_em: ha(29) }, AGORA)).toBe(true)
    expect(entregaAindaDesfazivel({ frete_metodo: 'local', entregue_em: ha(31) }, AGORA)).toBe(false)
    expect(entregaAindaDesfazivel({ frete_metodo: 'correios', entregue_em: ha(5) }, AGORA)).toBe(false)
    expect(entregaAindaDesfazivel({ frete_metodo: 'local', entregue_em: null }, AGORA)).toBe(false)
  })
})
