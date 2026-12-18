import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useDialogoComVoltar } from '../dialogoComVoltar'

function apiFalsa() {
  const criadas: Array<{ destroy: ReturnType<typeof vi.fn>; opcoes: any }> = []
  const abrir = (opcoes: any) => { const d = { destroy: vi.fn(), opcoes }; criadas.push(d); return d as any }
  return { criadas, api: { create: abrir, info: abrir, success: abrir, warning: abrir, error: abrir, destroyAll: vi.fn() } }
}
async function voltar() {
  window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  await nextTick(); await nextTick(); await nextTick()
}
function montar(api: any) {
  let dialog: any
  const w = mount(defineComponent({ setup() { dialog = useDialogoComVoltar(api); return () => h('div') } }))
  return { w, dialog: dialog as typeof api }
}

describe('dialogoComVoltar — caixas de confirmação fecham no Voltar', () => {
  it('o Voltar fecha a caixa aberta, sem executar a ação', async () => {
    const { criadas, api } = apiFalsa()
    const { w, dialog } = montar(api)
    const acao = vi.fn()
    dialog.warning({ title: 'Confirma?', onPositiveClick: acao })
    await nextTick()
    await voltar()
    expect(criadas[0]!.destroy).toHaveBeenCalledTimes(1)
    expect(acao).not.toHaveBeenCalled()
    w.unmount()
  })

  it('duas caixas: um Voltar fecha só a de cima; o segundo fecha a outra', async () => {
    const { criadas, api } = apiFalsa()
    const { w, dialog } = montar(api)
    dialog.info({ title: 'A' })
    dialog.warning({ title: 'B' })
    await nextTick()
    await voltar()
    expect(criadas[1]!.destroy).toHaveBeenCalledTimes(1)
    expect(criadas[0]!.destroy).not.toHaveBeenCalled()
    await voltar()
    expect(criadas[0]!.destroy).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('caixa fechada pelo botão não é fechada de novo no Voltar, e o onAfterLeave da tela continua valendo', async () => {
    const { criadas, api } = apiFalsa()
    const { w, dialog } = montar(api)
    const aoSair = vi.fn()
    dialog.create({ title: 'A', onAfterLeave: aoSair })
    await nextTick()
    criadas[0]!.opcoes.onAfterLeave()
    await nextTick()
    expect(aoSair).toHaveBeenCalledTimes(1)
    await voltar()
    expect(criadas[0]!.destroy).not.toHaveBeenCalled()
    w.unmount()
  })
})
