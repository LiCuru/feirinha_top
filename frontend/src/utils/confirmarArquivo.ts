import { ref, shallowRef } from 'vue'

/**
 * Confirmação com PREVIEW antes de subir um comprovante: o seletor de arquivos
 * do celular aceita um toque errado sem pedir licença, e o envio era imediato
 * — a foto errada ia parar na frente do vendedor/produtor. Agora quem escolhe
 * o arquivo vê o que escolheu e confirma; cancelar não envia nada.
 *
 * Estado de módulo + um único <ConfirmarArquivo /> montado no App: qualquer
 * tela chama `await confirmarArquivo(file)` sem carregar modal próprio.
 */
export interface ConfirmarArquivoOpcoes {
  /** Título do modal — diz PARA ONDE o arquivo vai (ex.: "Enviar este comprovante?"). */
  titulo?: string
  /** Rótulo do botão de confirmar. */
  confirmar?: string
}

export const arquivoEmConfirmacao = shallowRef<File | null>(null)
export const opcoesDaConfirmacao = ref<ConfirmarArquivoOpcoes>({})
// Flag separada do payload: derivar o `show` do arquivo esvazia o conteúdo no
// meio da animação de saída (mesmo cuidado dos diálogos de repasse).
export const confirmacaoAberta = ref(false)

let resolver: ((ok: boolean) => void) | null = null

export function confirmarArquivo(file: File, opcoes: ConfirmarArquivoOpcoes = {}): Promise<boolean> {
  // Um pedido novo com outro ainda aberto: o antigo conta como cancelado.
  resolver?.(false)
  arquivoEmConfirmacao.value = file
  opcoesDaConfirmacao.value = opcoes
  confirmacaoAberta.value = true
  return new Promise((resolve) => { resolver = resolve })
}

export function responderConfirmacao(ok: boolean) {
  confirmacaoAberta.value = false
  resolver?.(ok)
  resolver = null
}
