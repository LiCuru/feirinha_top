import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import InputDecimalMascara from '../InputDecimalMascara.vue'

// Teclado Samsung/Android: os dígitos entram em modo de composição, e o
// n-input segura o update:value até o compositionend (que às vezes não vem).
// O campo tem que ler o `input` nativo mesmo assim.
describe('InputDecimalMascara', () => {
  // Último evento emitido (sem Array.prototype.at — fora do lib alvo).
  const ultimo = (ev: unknown[][] | undefined) => ev?.[ev.length - 1]
  async function digitar(el: HTMLInputElement, texto: string) {
    el.dispatchEvent(new CompositionEvent('compositionstart'))
    el.value = texto
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: texto.slice(-1) }))
    await nextTick()
  }

  it('aceita dígitos durante composição (sem compositionend)', async () => {
    const w = mount(InputDecimalMascara, { props: { value: null } })
    const el = w.find('input').element as HTMLInputElement
    await digitar(el, '1')
    expect(el.value).toBe('0,01')
    expect(ultimo(w.emitted('update:value'))).toEqual([0.01])
    await digitar(el, '0,012')
    expect(el.value).toBe('0,12')
    await digitar(el, '0,1250')
    expect(el.value).toBe('12,50')
    expect(ultimo(w.emitted('update:value'))).toEqual([12.5])
  })

  it('backspace tira o último dígito', async () => {
    const w = mount(InputDecimalMascara, { props: { value: 12.5 } })
    const el = w.find('input').element as HTMLInputElement
    expect(el.value).toBe('12,50')
    await digitar(el, '12,5')
    expect(el.value).toBe('1,25')
    expect(ultimo(w.emitted('update:value'))).toEqual([1.25])
  })
  it('repassa prefixo/sufixo (R$, h, un.) e abre o teclado numérico', () => {
    const w = mount(InputDecimalMascara, {
      props: { value: 12.5 },
      slots: { prefix: 'R$', suffix: 'h' },
    })
    expect(w.text()).toContain('R$')
    expect(w.text()).toContain('h')
    const el = w.find('input').element as HTMLInputElement
    expect(el.value).toBe('12,50')
    expect(el.getAttribute('inputmode')).toBe('numeric')
  })
})
