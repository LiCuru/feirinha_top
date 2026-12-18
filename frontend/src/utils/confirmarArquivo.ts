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
  /** Só no `confirmarArquivos`: quantos arquivos cabem no mesmo envio. */
  maximo?: number
  /** Só no `confirmarArquivos`: tipos aceitos no "Adicionar outra foto". */
  accept?: string
}

export const arquivosEmConfirmacao = shallowRef<File[]>([])
/** Escolheram mais fotos do que cabem: o modal avisa que as últimas ficaram de fora. */
export const fotosDeFora = ref(false)
export const opcoesDaConfirmacao = ref<ConfirmarArquivoOpcoes>({})
// Flag separada do payload: derivar o `show` do arquivo esvazia o conteúdo no
// meio da animação de saída (mesmo cuidado dos diálogos de repasse).
export const confirmacaoAberta = ref(false)

let resolver: ((ok: boolean) => void) | null = null

function abrir(files: File[], opcoes: ConfirmarArquivoOpcoes): Promise<boolean> {
  // Um pedido novo com outro ainda aberto: o antigo conta como cancelado.
  resolver?.(false)
  arquivosEmConfirmacao.value = files
  opcoesDaConfirmacao.value = opcoes
  confirmacaoAberta.value = true
  return new Promise((resolve) => { resolver = resolve })
}

export function confirmarArquivo(file: File, opcoes: ConfirmarArquivoOpcoes = {}): Promise<boolean> {
  return abrir([file], { ...opcoes, maximo: 1 })
}

/**
 * D146 (2026-12-16): o mesmo modal para um documento com MAIS DE UMA foto
 * (frente e verso, várias páginas). Dá para juntar e tirar fotos antes de
 * enviar. Devolve as fotos confirmadas, ou `null` se a pessoa desistiu.
 */
export async function confirmarArquivos(files: File[], opcoes: ConfirmarArquivoOpcoes & { maximo: number }): Promise<File[] | null> {
  if (files.length === 0) return null
  fotosDeFora.value = files.length > opcoes.maximo
  const ok = await abrir(files.slice(0, opcoes.maximo), opcoes)
  return ok ? arquivosEmConfirmacao.value : null
}
export function adicionarArquivos(novos: File[]) {
  const maximo = opcoesDaConfirmacao.value.maximo ?? 1
  const todos = [...arquivosEmConfirmacao.value, ...novos]
  fotosDeFora.value = todos.length > maximo
  arquivosEmConfirmacao.value = todos.slice(0, maximo)
}
export function tirarArquivo(i: number) {
  fotosDeFora.value = false
  arquivosEmConfirmacao.value = arquivosEmConfirmacao.value.filter((_, j) => j !== i)
}

export function responderConfirmacao(ok: boolean) {
  confirmacaoAberta.value = false
  resolver?.(ok)
  resolver = null
}
