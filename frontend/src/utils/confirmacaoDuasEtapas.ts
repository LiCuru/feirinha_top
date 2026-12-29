import { ref } from 'vue'

/**
 * Confirmação em duas etapas dentro da sessão (D166, 2026-12-25).
 *
 * Quando o servidor recusa um pedido com CONFIRMACAO_EXIGIDA, o `apiRequest`
 * chama `pedirConfirmacao`: abre a janela (ConfirmacaoDuasEtapasModal, montada
 * uma vez no App), a pessoa digita o código — e a senha, se a ação pedir — e o
 * pedido original é repetido sozinho. Nenhuma tela precisa saber disso.
 */
export interface PedidoDeConfirmacao {
  o_que: string
  metodos: Array<'app' | 'email'>
  pede_senha: boolean
  so_email: boolean
  /** A ação pede confirmação toda vez: a janela não promete os 10 minutos. */
  toda_vez?: boolean
}

/** O pedido em aberto (null = janela fechada). */
export const confirmacaoPendente = ref<PedidoDeConfirmacao | null>(null)

let resolver: ((ok: boolean) => void) | null = null
let emAndamento: Promise<boolean> | null = null

/** Abre a janela e espera. Vários pedidos ao mesmo tempo dividem a mesma janela. */
export function pedirConfirmacao(detalhe: Partial<PedidoDeConfirmacao> | null | undefined): Promise<boolean> {
  if (emAndamento) return emAndamento
  const metodos = (detalhe?.metodos ?? []).filter((m) => m === 'app' || m === 'email')
  confirmacaoPendente.value = {
    o_que: detalhe?.o_que || 'continuar',
    metodos: metodos.length ? metodos : ['email'],
    pede_senha: !!detalhe?.pede_senha,
    so_email: !!detalhe?.so_email,
    toda_vez: !!detalhe?.toda_vez,
  }
  emAndamento = new Promise<boolean>((resolve) => { resolver = resolve })
  return emAndamento
}

/** A janela chama ao confirmar (true) ou ao ser fechada sem confirmar (false). */
export function concluirConfirmacao(ok: boolean): void {
  confirmacaoPendente.value = null
  const r = resolver
  resolver = null
  emAndamento = null
  r?.(ok)
}
