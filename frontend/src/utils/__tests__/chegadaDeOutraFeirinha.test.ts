import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive from 'naive-ui'
import VoltarParaOFeed from '../../components/VoltarParaOFeed.vue'
import { useChegadaDeOutraFeirinha } from '../chegadaDeOutraFeirinha'

// D116 (2026-12-06): quem chega pelo cartão "De outra feirinha" abre a página
// numa aba nova, sem histórico. A página de destino oferece o Voltar para o
// feed DESTA feirinha, pelo botão e pelo Voltar do navegador.

const Pagina = defineComponent({
  setup() {
    const { chegou, irAoFeed } = useChegadaDeOutraFeirinha()
    return () => h('div', [chegou.value ? h(VoltarParaOFeed, { onVoltar: irAoFeed }) : null, h('p', 'anúncio')])
  },
})
const Feed = defineComponent({ render: () => h('p', 'feed') })

async function abrir(endereco: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: Feed }, { path: '/produto/:id', component: Pagina }],
  })
  await router.push(endereco)
  await router.isReady()
  const w = mount(Pagina, { global: { plugins: [router, naive] }, attachTo: document.body })
  await flushPromises()
  return { w, router }
}

beforeEach(() => { sessionStorage.clear(); history.replaceState(null, '') })

describe('Chegada vinda de outra feirinha', () => {
  it('com a marca no link: mostra o Voltar com o nome da feirinha, tira a marca do endereço e o botão leva ao feed', async () => {
    const { w, router } = await abrir('/produto/abc?de=feirinha&x=1')
    const botao = w.find('[data-test="voltar-para-o-feed"]')
    expect(botao.exists()).toBe(true)
    expect(botao.text()).toContain('Voltar')
    expect(botao.text()).toContain('Feirinha Top')
    // A marca sai (não vai junto num compartilhamento); o resto do endereço fica.
    expect(router.currentRoute.value.fullPath).toBe('/produto/abc?x=1')

    await botao.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    expect(w.find('[data-test="voltar-para-o-feed"]').exists()).toBe(false)
    w.unmount()
  })

  it('o Voltar do navegador também leva ao feed', async () => {
    const { w, router } = await abrir('/produto/abc?de=feirinha')
    expect(history.state?.chegadaDeFora).toBe(true)
    // O navegador volta uma entrada: some o marcador e a página reage.
    history.replaceState({}, '')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    w.unmount()
  })

  it('sem a marca, a página é a de sempre: sem botão e sem mexer no histórico', async () => {
    const { w, router } = await abrir('/produto/abc')
    expect(w.find('[data-test="voltar-para-o-feed"]').exists()).toBe(false)
    expect(history.state?.chegadaDeFora).toBeUndefined()
    window.dispatchEvent(new PopStateEvent('popstate'))
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/produto/abc')
    w.unmount()
  })

  it('a chegada fica lembrada na aba até a pessoa ir ao feed (do anúncio para a produção, o Voltar continua)', async () => {
    const primeira = await abrir('/produto/abc?de=feirinha')
    primeira.w.unmount()
    const segunda = await abrir('/produto/outra')
    expect(segunda.w.find('[data-test="voltar-para-o-feed"]').exists()).toBe(true)
    await segunda.w.find('[data-test="voltar-para-o-feed"]').trigger('click')
    await flushPromises()
    segunda.w.unmount()
    const terceira = await abrir('/produto/abc')
    expect(terceira.w.find('[data-test="voltar-para-o-feed"]').exists()).toBe(false)
    terceira.w.unmount()
  })
})
