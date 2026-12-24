import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h } from 'vue'
import { NModal } from 'naive-ui'
import fonte from '../mercado/ModaisVenda.vue?raw'

// 2026-12-22: a janela "Confirmar etapa?" abre outras por cima (prévia da foto
// da conferência, recibo da postagem, foto em tela cheia). O `@mask-click` do
// Naive dispara em qualquer toque fora da janela, inclusive nos botões dessas
// outras: com ele, confirmar a prévia da foto fechava a janela de baixo e não
// dava para marcar "Conferido" com foto.
describe('ModaisVenda — janela de confirmar etapa', () => {
  it('o Naive chama mask-click da janela de baixo num toque dentro da janela de cima', async () => {
    const aoTocarFora = vi.fn()
    const w = mount({
      render: () => [
        h(NModal, { show: true, maskClosable: false, onMaskClick: aoTocarFora }, { default: () => h('div', { id: 'de-baixo' }, 'baixo') }),
        h(NModal, { show: true, maskClosable: false }, { default: () => h('button', { id: 'de-cima' }, 'É esta, usar') }),
      ],
    }, { attachTo: document.body })
    await flushPromises()
    const botao = document.getElementById('de-cima')!
    for (const tipo of ['mousedown', 'mouseup', 'click']) botao.dispatchEvent(new MouseEvent(tipo, { bubbles: true }))
    await flushPromises()
    expect(aoTocarFora).toHaveBeenCalled()
    w.unmount()
  })

  it('por isso a janela da etapa não tem @mask-click', () => {
    const inicio = fonte.indexOf('class="workflow-dialog"')
    expect(inicio).toBeGreaterThan(-1)
    const abertura = fonte.slice(fonte.lastIndexOf('<n-modal', inicio), fonte.indexOf('>\n', inicio))
    expect(abertura).toContain('@positive-click="confirmarWorkflow"')
    expect(abertura).not.toContain('@mask-click')
  })
})
