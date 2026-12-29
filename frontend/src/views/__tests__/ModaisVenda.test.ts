import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import naive from 'naive-ui'
import ModaisVenda from '../mercado/ModaisVenda.vue'

const contexto = vi.hoisted(() => vi.fn())
vi.mock('../mercado/useMercado', () => ({ useMercadoCtx: contexto }))
vi.mock('../mercado/useMercadoCompras', () => ({ auditoriaRows: () => [], temNaoEntregue: () => false }))
vi.mock('../mercado/useMercadoVendas', () => ({ MESES_NOME: [], RECUSA_MOTIVOS: [] }))
vi.mock('../../components/VendedorOnboarding.vue', () => ({ default: { render: () => null } }))
vi.mock('../../components/GrupoVendedorOnboarding.vue', () => ({ default: { render: () => null } }))

let desmontar: () => void
async function abrirReembolso(manual: boolean) {
  const confirmar = vi.fn()
  const arquivo = ref<File | null>(null)
  contexto.mockReturnValue({
    showReembolso: true, reembolsoBusy: false, reembolsoAceite: true, reembolsoArquivo: arquivo,
    compraManual: () => manual, confirmarReembolsoVendedor: confirmar,
    reembolsoCompra: {
      comprador: { nome: 'Pedro' }, total: 120, itens: [{ titulo: 'Brinco' }],
      devolucao: { valor_pendente: 35, parcial: true },
    },
  })
  const wrapper = mount(ModaisVenda, { attachTo: document.body, global: { plugins: [naive] } })
  desmontar = () => wrapper.unmount()
  await flushPromises()
  const botao = document.body.querySelector<HTMLButtonElement>('[data-test="reembolso-confirmar"]')!
  return { confirmar, arquivo, botao }
}
afterEach(() => {
  desmontar()
  document.body.innerHTML = ''
})

describe('Reembolso de parte do pedido', () => {
  it('mostra o valor a devolver e mantém o aviso de que não dá para desfazer', async () => {
    const { botao, confirmar } = await abrirReembolso(false)
    expect(document.body.textContent).toContain('35,00')
    expect(document.body.textContent).not.toContain('120,00')
    expect(document.body.querySelector('[role="note"]')?.textContent).toContain('Não dá para desfazer')
    expect(botao.textContent).toContain('Aceitar e reembolsar')
    botao.click()
    expect(confirmar).toHaveBeenCalledOnce()
  })

  it('no Pix manual, exige o comprovante e identifica o envio no botão', async () => {
    const { arquivo, botao, confirmar } = await abrirReembolso(true)
    expect(botao.disabled).toBe(true)
    expect(botao.textContent).toContain('enviar comprovante')
    arquivo.value = new File(['teste'], 'pix.pdf', { type: 'application/pdf' })
    await flushPromises()
    expect(botao.disabled).toBe(false)
    botao.click()
    expect(confirmar).toHaveBeenCalledOnce()
  })
})
