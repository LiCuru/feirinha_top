/**
 * Caixas de confirmação que fecham no Voltar do celular (2026-12-18).
 *
 * As caixas abertas por `dialog.warning(...)`, `dialog.info(...)` etc. do Naive
 * não têm um `ref` de aberto/fechado, então `useBackButtonClose` não as
 * alcançava: o Voltar saía da tela com a caixa aberta. Aqui a API de diálogo é
 * embrulhada: cada caixa aberta entra numa lista, um único `ref` diz "há caixa
 * aberta" (é ele que `useBackButtonClose` vigia) e o Voltar fecha a caixa de
 * cima, uma por vez. Fechar pelo Voltar equivale a fechar no X: nenhuma ação
 * da caixa é executada.
 *
 * Chamar dentro do `setup` do componente (usa os ganchos de `useBackButtonClose`).
 */
import { ref, watch, nextTick } from 'vue'
import type { DialogOptions, DialogReactive } from 'naive-ui'
import { useBackButtonClose } from './backButtonClose'

type Abrir = (opcoes: DialogOptions) => DialogReactive
interface ApiDeDialogo { create: Abrir; info: Abrir; success: Abrir; warning: Abrir; error: Abrir; destroyAll: () => void }

export function useDialogoComVoltar<T extends ApiDeDialogo>(api: T): T {
  const abertas: DialogReactive[] = []
  const haAberta = ref(false)
  useBackButtonClose(haAberta)

  function saiu(d: DialogReactive) {
    const i = abertas.indexOf(d)
    if (i >= 0) abertas.splice(i, 1)
    if (!abertas.length) haAberta.value = false
  }

  // `haAberta` foi a falso com caixa ainda na lista: foi o Voltar. Fecha a de cima.
  watch(haAberta, (v) => {
    if (v || !abertas.length) return
    abertas.pop()!.destroy()
    // Sobrou caixa embaixo: volta a vigiar, para o próximo Voltar fechá-la.
    if (abertas.length) void nextTick(() => { haAberta.value = true })
  })

  const embrulhar = (abrir: Abrir): Abrir => (opcoes) => {
    const aoSair = opcoes.onAfterLeave
    const d: DialogReactive = abrir({
      ...opcoes,
      negativeButtonProps: { ghost: false, secondary: true, ...opcoes.negativeButtonProps },
      onAfterLeave: () => { saiu(d); aoSair?.() },
    })
    abertas.push(d)
    haAberta.value = true
    return d
  }

  return {
    ...api,
    create: embrulhar(api.create),
    info: embrulhar(api.info),
    success: embrulhar(api.success),
    warning: embrulhar(api.warning),
    error: embrulhar(api.error),
    destroyAll: () => { abertas.length = 0; haAberta.value = false; api.destroyAll() },
  }
}
