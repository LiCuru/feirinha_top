// 2026-12-26, a pedido dela: com o Pix conferido pelo banco, a janela do
// pagamento não mostra "Anexar comprovante" nem "WhatsApp". No Pix com
// comprovante os dois continuam.
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

const ctx: Record<string, any> = {}
vi.mock('../mercado/useMercado', () => ({ useMercadoCtx: () => ctx }))

import ModalPagamentoPix from '../mercado/ModalPagamentoPix.vue'

const casca = (nome: string) => ({ name: nome, template: '<div><slot /></div>' })
const montar = (pix: Record<string, unknown>) => {
  Object.assign(ctx, {
    anexarComprovante: vi.fn(), ativandoPush: ref(false), ativarNotificacoesDoModal: vi.fn(),
    checkoutCompras: ref([{ id: 'c1', total: 5, status: 'pending', itens: [], pix: { status: 'pending', copia_cola: '000201', contato_whatsapp: '11999990000', comprovantes: [], ...pix } }]),
    compraStatusLabel: () => 'Aguardando pagamento', compraStatusTypeComprador: () => 'warning',
    conferindoPix: ref(null), copiar: vi.fn(), enviandoComprovante: ref(null), jaPagueiPix: vi.fn(),
    pagamentoManual: ref(true), recusarNotificacoesDoModal: vi.fn(),
    showAtivarNotificacoes: ref(false), showCheckoutModal: ref(true),
  })
  return mount(ModalPagamentoPix, {
    global: {
      stubs: {
        'n-modal': casca('NModal'), 'n-button': casca('NButton'), 'n-space': casca('NSpace'),
        'n-input': true, NTag: casca('NTag'), 'n-tag': casca('NTag'), ComprovantesPix: true,
      },
    },
  })
}

describe('ModalPagamentoPix: botões do comprovante', () => {
  it('Pix conferido pelo banco: sem "Anexar comprovante" e sem "WhatsApp"', () => {
    const w = montar({ confirmacao_automatica: true })
    expect(w.find('[data-test="pix-ja-paguei"]').exists()).toBe(true)
    expect(w.find('[data-test="pix-anexar-comprovante"]').exists()).toBe(false)
    expect(w.find('[data-test="pix-whatsapp-comprovante"]').exists()).toBe(false)
    expect(w.find('input[type="file"]').exists()).toBe(false)
  })

  it('Pix com comprovante: os dois botões continuam', () => {
    const w = montar({ confirmacao_automatica: false })
    expect(w.find('[data-test="pix-ja-paguei"]').exists()).toBe(false)
    expect(w.find('[data-test="pix-anexar-comprovante"]').exists()).toBe(true)
    expect(w.find('[data-test="pix-whatsapp-comprovante"]').exists()).toBe(true)
    expect(w.find('input[type="file"]').exists()).toBe(true)
  })
})
