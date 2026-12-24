import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h } from 'vue'
import ConfirmarAntes from '../ConfirmarAntes.vue'

// 2026-12-20 (pedido dela): os balõezinhos de confirmação viraram a mesma
// caixa de confirmação do resto do sistema.
describe('ConfirmarAntes — confirmação antes de uma ação', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  function montar(gatilho: () => ReturnType<typeof h>, props: Record<string, unknown> = {}, aoRedor?: () => void) {
    const acao = vi.fn()
    const w = mount({
      render: () => h('div', { onClick: aoRedor }, [h(ConfirmarAntes, { positiveText: 'Tirar', negativeText: 'Voltar', ...props, onPositiveClick: acao }, { trigger: gatilho, default: () => 'Tirar este registro?' })]),
    }, { attachTo: document.body })
    return { w, acao }
  }
  const caixa = () => document.body.querySelector<HTMLElement>('.n-dialog')
  const botao = (teste: string) => document.body.querySelector<HTMLButtonElement>(`[data-test="${teste}"]`)!

  it('tocar no botão abre a caixa com a pergunta; a ação só roda ao confirmar', async () => {
    const { w, acao } = montar(() => h('button', { 'data-test': 'gatilho' }, 'tirar'), { titulo: 'Tirar o convite?' })
    expect(caixa()).toBeNull()
    await w.get('[data-test="gatilho"]').trigger('click')
    await flushPromises()
    expect(caixa()!.textContent).toContain('Tirar o convite?')
    expect(caixa()!.textContent).toContain('Tirar este registro?')
    expect(acao).not.toHaveBeenCalled()
    botao('confirmar-antes-confirmar').click()
    await flushPromises()
    expect(acao).toHaveBeenCalledTimes(1)
    w.unmount()
  })

  it('"Voltar" fecha sem executar a ação', async () => {
    const { w, acao } = montar(() => h('button', { 'data-test': 'gatilho' }, 'tirar'))
    await w.get('[data-test="gatilho"]').trigger('click')
    await flushPromises()
    // Sem título dado, é o texto do botão da ação com "?".
    expect(caixa()!.textContent).toContain('Tirar?')
    botao('confirmar-antes-cancelar').click()
    await flushPromises()
    expect(acao).not.toHaveBeenCalled()
    w.unmount()
  })

  it('o Voltar do celular fecha a caixa sem executar a ação', async () => {
    const { w, acao } = montar(() => h('button', { 'data-test': 'gatilho' }, 'tirar'))
    await w.get('[data-test="gatilho"]').trigger('click')
    await flushPromises()
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
    await flushPromises()
    expect(acao).not.toHaveBeenCalled()
    expect((w.findComponent(ConfirmarAntes).vm as unknown as { aberto: boolean }).aberto).toBe(false)
    w.unmount()
  })

  it('botão desligado ou carregando não abre a caixa', async () => {
    const a = montar(() => h('button', { 'data-test': 'gatilho', disabled: true }, 'tirar'))
    a.w.get('[data-test="gatilho"]').element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushPromises()
    expect(caixa()).toBeNull()
    a.w.unmount()
    const b = montar(() => h('button', { 'data-test': 'gatilho', class: 'n-button n-button--loading' }, h('span', 'tirar')))
    await b.w.get('[data-test="gatilho"] span').trigger('click')
    await flushPromises()
    expect(caixa()).toBeNull()
    b.w.unmount()
  })

  // O botão de remover a foto do perfil tem @click.stop, para o toque não
  // chegar ao avatar em volta (que abre a troca de foto).
  it('gatilho com @click.stop ainda abre a caixa, e o toque não chega ao que está em volta', async () => {
    const aoRedor = vi.fn()
    const { w } = montar(() => h('button', { 'data-test': 'gatilho', onClick: (e: Event) => e.stopPropagation() }, 'x'), {}, aoRedor)
    await w.get('[data-test="gatilho"]').trigger('click')
    await flushPromises()
    expect(caixa()).not.toBeNull()
    expect(aoRedor).not.toHaveBeenCalled()
    w.unmount()
  })
})
