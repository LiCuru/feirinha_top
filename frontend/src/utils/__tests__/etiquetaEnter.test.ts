import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h, ref } from 'vue'
import { NDynamicTags } from 'naive-ui'
import { instalarEnterDaEtiqueta } from '../etiquetaEnter'

// 2026-11-29: no teclado do celular o Enter chega sem `key` no keydown
// (composição); o keyup / beforeinput tem de bastar para a etiqueta entrar.
describe('Enter no campo de etiqueta', () => {
  instalarEnterDaEtiqueta()

  async function abrirCampo() {
    const tags = ref<string[]>(['Curso'])
    const wrapper = mount({ render: () => h(NDynamicTags, { class: 'etiquetas-campo', value: tags.value, 'onUpdate:value': (v: string[]) => { tags.value = v } }) }, { attachTo: document.body })
    await wrapper.find('.n-button').trigger('click')
    await flushPromises()
    const input = wrapper.find('input')
    await input.setValue('Teste')
    ;(input.element as HTMLInputElement).focus()
    return { tags, wrapper, input }
  }

  it('keydown sem tecla identificada (celular) + keyup Enter adiciona a etiqueta', async () => {
    const { tags, wrapper, input } = await abrirCampo()
    await input.trigger('keydown', { key: 'Unidentified', keyCode: 229 })
    expect(tags.value).toEqual(['Curso'])
    await input.trigger('keyup', { key: 'Unidentified', keyCode: 13 })
    await flushPromises()
    expect(tags.value).toEqual(['Curso', 'Teste'])
    wrapper.unmount()
  })

  it('beforeinput de quebra de linha também adiciona; fora do campo de etiqueta nada acontece', async () => {
    const { tags, wrapper, input } = await abrirCampo()
    input.element.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertLineBreak', bubbles: true }))
    await flushPromises()
    expect(tags.value).toEqual(['Curso', 'Teste'])
    wrapper.unmount()

    const outro = document.createElement('input')
    document.body.appendChild(outro)
    outro.focus()
    outro.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }))
    expect(document.activeElement).toBe(outro)
    outro.remove()
  })
})
