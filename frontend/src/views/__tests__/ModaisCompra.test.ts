import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import naive from 'naive-ui'
import ModaisCompra from '../mercado/ModaisCompra.vue'

const contexto = vi.hoisted(() => vi.fn())
vi.mock('../mercado/useMercado', () => ({ useMercadoCtx: contexto }))
vi.mock('../mercado/useMercadoCompras', () => ({ auditoriaRows: () => [], rolarCampoParaVista: vi.fn() }))
vi.mock('../../stores/GrupoContexto', () => ({ grupoContexto: { nome: 'Grupo do bairro' } }))

let desmontar: () => void
async function abrir(dados: Record<string, unknown>) {
  contexto.mockReturnValue({ compraNaoRecebi: null, reembolsoConfirmando: null, ...dados })
  const wrapper = mount(ModaisCompra, { attachTo: document.body, global: { plugins: [naive] } })
  desmontar = () => wrapper.unmount()
  await flushPromises()
  const modal = document.body.querySelector<HTMLElement>('.n-modal')!
  return { modal, botoes: Array.from(modal.querySelectorAll<HTMLButtonElement>('.n-card__footer button, .n-dialog__action button')) }
}
afterEach(() => {
  desmontar()
  document.body.innerHTML = ''
})

describe('Decisões de quem compra', () => {
  it('mostra o grupo, o valor e a perda da opção de contestar antes de confirmar o reembolso', async () => {
    const confirmar = vi.fn()
    const aberto = ref(true)
    const { modal, botoes } = await abrir({
      showConfirmarReembolso: aberto, confirmarReembolsoCompra: { total: 124.9 }, confirmarReembolsoDoModal: confirmar,
    })
    expect(modal.textContent).toContain('Grupo do bairro')
    expect(modal.textContent).toContain('124,90')
    expect(modal.querySelector('[role="note"]')?.textContent).toContain('não poderá contestar')
    botoes[0]!.click()
    expect(aberto.value).toBe(false)
    expect(confirmar).not.toHaveBeenCalled()
  })

  it('só permite cancelar o pedido por outro motivo após preenchê-lo', async () => {
    const confirmar = vi.fn()
    const nota = ref('')
    const { botoes } = await abrir({
      compraCancelOpen: true, compraToCancel: { total: 33 }, cancelMotivo: 'outro', cancelNota: nota,
      confirmarCancelamento: confirmar,
    })
    expect(botoes.map(b => b.textContent?.trim())).toEqual(['Manter pedido', 'Cancelar pedido'])
    expect(botoes[1]!.disabled).toBe(true)
    nota.value = 'Pedido duplicado'
    await flushPromises()
    botoes[1]!.click()
    expect(confirmar).toHaveBeenCalledTimes(1)
  })

  it('informa o acesso aos comprovantes e permite voltar sem enviar o aviso', async () => {
    const cancelar = vi.fn()
    const confirmar = vi.fn()
    const { modal, botoes } = await abrir({
      compraNaoRecebi: {}, cancelarNaoRecebi: cancelar, confirmarNaoRecebi: confirmar,
    })
    expect(modal.textContent).toContain('ver a compra e os comprovantes')
    botoes[0]!.click()
    expect(cancelar).toHaveBeenCalledOnce()
    expect(confirmar).not.toHaveBeenCalled()
  })
})
