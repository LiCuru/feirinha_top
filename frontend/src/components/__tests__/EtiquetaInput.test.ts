import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h, ref } from 'vue'
import { NDynamicTags } from 'naive-ui'

const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn() } }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

import EtiquetaInput from '../EtiquetaInput.vue'

const ok = (body: unknown) => ({ ok: true, json: async () => body })

// 2026-12-20 (pedido dela): tocar no "+" abre uma janela para escrever o nome
// da etiqueta ou escolher uma que já existe. Antes (2026-11-29) era um campo
// pequeno no lugar do "+", com a sugestão abrindo embaixo.
describe('EtiquetaInput — janela de adicionar etiqueta', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    document.body.innerHTML = ''
    apiMock.get.mockImplementation(async (url: string) => url === '/auth/tags'
      ? ok([{ id: 't1', nome: 'Hortaliças', anuncios: 2 }, { id: 't2', nome: 'Curso', anuncios: 1 }])
      : ok([{ chave: 'hortalicas', nome: 'hortaliças', anuncios: 9 }, { chave: 'horta urbana', nome: 'Horta urbana', anuncios: 3 }, { chave: 'doces', nome: 'Doces', anuncios: 5 }]))
  })

  async function abrir(inicial: string[] = [], soDaFeira = false, max?: number) {
    const tags = ref<string[]>(inicial)
    const wrapper = mount({
      render: () => h(NDynamicTags, { class: 'etiquetas-campo', value: tags.value, 'onUpdate:value': (v: string[]) => { tags.value = v } }, {
        input: ({ submit }: { submit: (v?: string) => void }) => h(EtiquetaInput, { submit, escolhidas: tags.value, soDaFeira, max }),
      }),
    }, { attachTo: document.body })
    await wrapper.find('.n-button').trigger('click')
    await flushPromises()
    return { tags, wrapper }
  }
  // A janela é desenhada no fim da página, fora do componente.
  const janela = () => document.body.querySelector<HTMLElement>('[data-test="etiqueta-modal"]')
  const campo = () => document.body.querySelector<HTMLInputElement>('[data-test="etiqueta-input"]')!
  const existentes = () => [...document.body.querySelectorAll<HTMLElement>('[data-test="etiqueta-opcao"]')].map((b) => b.textContent)
  const botao = (teste: string) => document.body.querySelector<HTMLButtonElement>(`[data-test="${teste}"]`)!
  async function escrever(texto: string) {
    campo().value = texto
    campo().dispatchEvent(new InputEvent('input', { bubbles: true }))
    await flushPromises()
  }

  it('o "+" abre a janela já com as etiquetas que existem: as do dono primeiro, sem repetir', async () => {
    const { wrapper } = await abrir()
    expect(janela()).not.toBeNull()
    expect(apiMock.get).toHaveBeenCalledWith('/auth/tags')
    expect(apiMock.get).toHaveBeenCalledWith('/auth/tags/sugestoes')
    // "Hortaliças" (do dono) e "hortaliças" (da feira) são uma só.
    expect(existentes()).toEqual(['Hortaliças', 'Curso', 'Horta urbana', 'Doces'])
    wrapper.unmount()
  })

  // 2026-12-20: a janela tem o desenho de cartão dos outros modais e diz o limite do campo.
  it('mostra quantas etiquetas já estão no campo e quantas ainda cabem; sem limite informado, não diz nada', async () => {
    const com = await abrir(['Doces', 'Curso', 'Pães'], false, 4)
    expect(janela()!.classList.contains('n-card')).toBe(true)
    expect(document.body.querySelector('[data-test="etiqueta-limite"]')!.textContent).toBe('3 de 4 etiquetas. Cabe mais 1.')
    com.wrapper.unmount(); document.body.innerHTML = ''
    const sem = await abrir()
    expect(document.body.querySelector('[data-test="etiqueta-limite"]')).toBeNull()
    sem.wrapper.unmount()
  })

  it('escrever filtra a lista (sem acento), as que começam com o escrito primeiro', async () => {
    const { wrapper } = await abrir()
    await escrever('hort')
    expect(existentes()).toEqual(['Hortaliças', 'Horta urbana'])
    await escrever('urb')
    expect(existentes()).toEqual(['Horta urbana'])
    wrapper.unmount()
  })

  // No teclado do celular a palavra fica em composição; a lista tem de filtrar a cada tecla.
  it('filtra no meio da composição do teclado do celular, sem apagar o que foi escrito', async () => {
    const { wrapper } = await abrir()
    const el = campo()
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    el.value = 'hor'
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
    await flushPromises()
    expect(existentes()).toEqual(['Hortaliças', 'Horta urbana'])
    expect(campo().value).toBe('hor')
    wrapper.unmount()
  })

  it('tocar numa etiqueta que já existe adiciona e fecha a janela', async () => {
    const { tags, wrapper } = await abrir(['Curso'])
    // A que já está no campo não é oferecida.
    expect(existentes()).toEqual(['Hortaliças', 'Horta urbana', 'Doces'])
    document.body.querySelectorAll<HTMLElement>('[data-test="etiqueta-opcao"]')[1]!.click()
    await flushPromises()
    expect(tags.value).toEqual(['Curso', 'Horta urbana'])
    expect(wrapper.findComponent(EtiquetaInput).exists()).toBe(false)
    wrapper.unmount()
  })

  it('"Adicionar" e Enter adicionam o que foi escrito; vazio, o botão fica desligado', async () => {
    const a = await abrir()
    expect(botao('etiqueta-adicionar').disabled).toBe(true)
    await escrever('  Pão   caseiro ')
    botao('etiqueta-adicionar').click()
    await flushPromises()
    expect(a.tags.value).toEqual(['Pão caseiro'])
    a.wrapper.unmount()

    const b = await abrir()
    await escrever('Geleia')
    campo().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await flushPromises()
    expect(b.tags.value).toEqual(['Geleia'])
    b.wrapper.unmount()
  })

  it('escrita igual a uma que já existe (só muda maiúscula ou acento) usa a que existe', async () => {
    const { tags, wrapper } = await abrir()
    await escrever('hortalicas')
    botao('etiqueta-adicionar').click()
    await flushPromises()
    expect(tags.value).toEqual(['Hortaliças'])
    wrapper.unmount()
  })

  it('a que já está no campo não entra de novo; "Cancelar" fecha sem adicionar', async () => {
    const { tags, wrapper } = await abrir(['Curso'])
    await escrever('curso')
    expect(document.body.querySelector('[data-test="etiqueta-repetida"]')).not.toBeNull()
    expect(botao('etiqueta-adicionar').disabled).toBe(true)
    botao('etiqueta-cancelar').click()
    await flushPromises()
    expect(tags.value).toEqual(['Curso'])
    expect(wrapper.findComponent(EtiquetaInput).exists()).toBe(false)
    wrapper.unmount()
  })

  it('na moderação, só as da feira; numa segunda abertura com o servidor lento, usa as guardadas', async () => {
    const a = await abrir([], true)
    expect(apiMock.get).not.toHaveBeenCalledWith('/auth/tags')
    expect(existentes()).toEqual(['hortaliças', 'Horta urbana', 'Doces'])
    a.wrapper.unmount()
    document.body.innerHTML = ''

    apiMock.get.mockImplementation(() => new Promise(() => {}))
    const b = await abrir([], true)
    expect(existentes()).toEqual(['hortaliças', 'Horta urbana', 'Doces'])
    b.wrapper.unmount()
  })
})
