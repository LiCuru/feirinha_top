import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h, ref } from 'vue'
import { NDynamicTags } from 'naive-ui'

const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn() } }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

import EtiquetaInput from '../EtiquetaInput.vue'

const ok = (body: unknown) => ({ ok: true, json: async () => body })

// 2026-11-29: ao começar a escrever uma etiqueta, sugere as que já existem.
describe('EtiquetaInput — sugestão das etiquetas que já existem', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMock.get.mockImplementation(async (url: string) => url === '/auth/tags'
      ? ok([{ id: 't1', nome: 'Hortaliças', anuncios: 2 }, { id: 't2', nome: 'Curso', anuncios: 1 }])
      : ok([{ chave: 'hortalicas', nome: 'hortaliças', anuncios: 9 }, { chave: 'horta urbana', nome: 'Horta urbana', anuncios: 3 }, { chave: 'doces', nome: 'Doces', anuncios: 5 }]))
  })

  async function abrir(inicial: string[] = [], soDaFeira = false) {
    const tags = ref<string[]>(inicial)
    const wrapper = mount({
      render: () => h(NDynamicTags, { class: 'etiquetas-campo', value: tags.value, 'onUpdate:value': (v: string[]) => { tags.value = v } }, {
        input: ({ submit }: { submit: (v?: string) => void }) => h(EtiquetaInput, { submit, escolhidas: tags.value, soDaFeira }),
      }),
    }, { attachTo: document.body })
    await wrapper.find('.n-button').trigger('click')
    await flushPromises()
    return { tags, wrapper, input: wrapper.find('input') }
  }
  const opcoes = (w: ReturnType<typeof mount>) => (w.findComponent(EtiquetaInput).vm as unknown as { opcoes: { value: string }[] }).opcoes.map((o) => o.value)

  it('nada digitado não sugere; digitando, sugere as que combinam (sem acento), as do dono primeiro e sem repetir', async () => {
    const { wrapper, input } = await abrir()
    expect(apiMock.get).toHaveBeenCalledWith('/auth/tags')
    expect(apiMock.get).toHaveBeenCalledWith('/auth/tags/sugestoes')
    expect(opcoes(wrapper)).toEqual([])
    await input.setValue('hort')
    // "Hortaliças" (do dono) e "hortaliças" (da feira) são uma só.
    expect(opcoes(wrapper)).toEqual(['Hortaliças', 'Horta urbana'])
    await input.setValue('urb')
    expect(opcoes(wrapper)).toEqual(['Horta urbana'])
    wrapper.unmount()
  })

  // No teclado do celular a palavra fica em composição e o Naive segura o
  // valor até ela terminar; a sugestão tem de sair a cada tecla mesmo assim.
  it('sugere no meio da composição do teclado do celular, e já na primeira letra numa segunda abertura', async () => {
    const { wrapper, input } = await abrir()
    const el = input.element as HTMLInputElement
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    el.value = 'hor'
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
    await flushPromises()
    expect(opcoes(wrapper)).toEqual(['Hortaliças', 'Horta urbana'])
    // O que foi digitado continua no campo (a sugestão aparecer não pode apagar).
    expect(el.value).toBe('hor')
    el.value = 'hort'
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
    await flushPromises()
    expect(el.value).toBe('hort')
    wrapper.unmount()

    // Segunda abertura com o servidor lento: usa o que ficou guardado.
    apiMock.get.mockImplementation(() => new Promise(() => {}))
    const b = await abrir()
    await b.input.setValue('d')
    expect(opcoes(b.wrapper)).toEqual(['Doces'])
    b.wrapper.unmount()
  })

  it('não sugere a etiqueta que já está posta; na moderação, só as da feira', async () => {
    const a = await abrir(['hortaliças'])
    await a.input.setValue('hort')
    expect(opcoes(a.wrapper)).toEqual(['Horta urbana'])
    a.wrapper.unmount()

    vi.clearAllMocks()
    const b = await abrir([], true)
    expect(apiMock.get).not.toHaveBeenCalledWith('/auth/tags')
    await b.input.setValue('cur')
    expect(opcoes(b.wrapper)).toEqual([])
    b.wrapper.unmount()
  })

  it('Enter adiciona o que foi digitado; escolher a sugestão adiciona a que já existe', async () => {
    vi.useFakeTimers()
    const a = await abrir(['Curso'])
    await a.input.setValue('Teste')
    await a.input.trigger('keydown', { key: 'Enter' })
    vi.runAllTimers()
    expect(a.tags.value).toEqual(['Curso', 'Teste'])
    a.wrapper.unmount()

    const b = await abrir()
    await b.input.setValue('hort')
    ;(b.wrapper.findComponent({ name: 'AutoComplete' }).vm as unknown as { $emit: (e: string, v: string) => void }).$emit('select', 'Hortaliças')
    // O campo perde o foco logo depois; o pedaço digitado ("hort") não pode entrar.
    await b.input.trigger('blur')
    vi.runAllTimers()
    expect(b.tags.value).toEqual(['Hortaliças'])
    b.wrapper.unmount()
    vi.useRealTimers()
  })
})
