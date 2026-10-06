import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import { NInputNumber } from 'naive-ui'
import { vStepperButtonsNoFocus } from '../stepperButtonsNoFocus'

// O stepper do card: + e − mudam a quantidade sem focar o campo (no celular o
// foco é o que sobe o teclado numérico); tocar no número continua focando.
describe('vStepperButtonsNoFocus', () => {
  function montar(comDiretiva: boolean) {
    const Stepper = defineComponent({
      setup() {
        const valor = ref<number | null>(1)
        return () => {
          const vnode = h(NInputNumber, {
            value: valor.value,
            min: 0,
            max: 10,
            showButton: true,
            buttonPlacement: 'both',
            'onUpdate:value': (n: number | null) => { valor.value = n },
          })
          return comDiretiva ? withDirectives(vnode, [[vStepperButtonsNoFocus]]) : vnode
        }
      },
    })
    const w = mount(Stepper, { attachTo: document.body })
    const input = w.find('input').element as HTMLInputElement
    const botoes = w.findAll('button').map((b) => b.element as HTMLButtonElement)
    return { w, input, menos: botoes[0]!, mais: botoes[1]! }
  }
  const apertar = (el: HTMLElement) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))

  it('sem a diretiva, apertar + foca o campo (o comportamento do naive-ui)', () => {
    const { w, input, mais } = montar(false)
    apertar(mais)
    expect(document.activeElement).toBe(input)
    w.unmount()
  })

  it('com a diretiva, apertar + ou − não foca o campo', () => {
    const { w, input, menos, mais } = montar(true)
    apertar(mais)
    expect(document.activeElement).not.toBe(input)
    apertar(menos)
    expect(document.activeElement).not.toBe(input)
    w.unmount()
  })

  it('com a diretiva, + e − continuam mudando a quantidade', async () => {
    const { w, input, menos, mais } = montar(true)
    apertar(mais)
    mais.click()
    await nextTick()
    expect(input.value).toBe('2')
    apertar(menos)
    menos.click()
    await nextTick()
    expect(input.value).toBe('1')
    w.unmount()
  })

  it('com a diretiva, tocar no número ainda foca o campo', () => {
    const { w, input } = montar(true)
    apertar(input)
    input.focus()
    expect(document.activeElement).toBe(input)
    w.unmount()
  })

  it('com o campo já focado, apertar + não tira o foco', () => {
    const { w, input, mais } = montar(true)
    input.focus()
    const ev = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    mais.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(input)
    w.unmount()
  })
})
