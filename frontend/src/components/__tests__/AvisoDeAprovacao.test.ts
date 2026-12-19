import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'

// D151: o toque num aviso de aprovação abre o app com `?aviso=<id>` e o modal
// diz a boa notícia. O texto sai do aviso buscado na conta, nunca do link.

const get = vi.fn()
const post = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: any[]) => get(...a), post: (...a: any[]) => post(...a) } }))
const route = reactive<{ query: Record<string, any> }>({ query: {} })
vi.mock('vue-router', () => ({ useRoute: () => route }))
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => ({ isAuthenticated: true }) }))
const refreshCount = vi.fn()
vi.mock('../../stores/NotificacoesStore', () => ({ useNotificacoesStore: () => ({ refreshCount }) }))
vi.mock('../../utils/backButtonClose', () => ({ useBackButtonClose: () => {} }))

import AvisoDeAprovacao from '../AvisoDeAprovacao.vue'

const NModal = {
  props: ['show', 'title'],
  template: '<div v-if="show"><h1>{{ title }}</h1><slot /></div>',
}
const stubs = { NModal, 'n-modal': NModal, 'n-space': { template: '<div><slot /></div>' }, 'n-button': { template: '<button><slot /></button>' } }
const resp = (body: unknown) => ({ ok: true, json: async () => body })
const lista = [
  { id: 'a1', tipo: 'identidade_aprovada', dados: null, lida: false },
  { id: 'a2', tipo: 'vendedor_autorizado', dados: { evento: 'aprovada' }, lida: true },
  { id: 'a3', tipo: 'grupo_vendedor_autorizado', dados: { evento: 'aprovada', grupo: { id: 'g', nome: 'Horta Unida' } }, lida: true },
  { id: 'a4', tipo: 'vendedor_autorizado', dados: null, lida: true }, // recusa / revogação
]

// Cada montagem simula uma abertura do app: a anterior sai antes (senão ela
// também reagiria à troca de endereço).
let montado: ReturnType<typeof mount> | null = null
async function abrirCom(aviso: string | undefined) {
  montado?.unmount()
  route.query = aviso ? { aviso } : {}
  const w = montado = mount(AvisoDeAprovacao, { global: { stubs } })
  await flushPromises()
  return w
}

beforeEach(() => {
  get.mockReset(); post.mockReset(); refreshCount.mockReset(); sessionStorage.clear()
  get.mockResolvedValue(resp(lista)); post.mockResolvedValue(resp({ ok: true }))
})

describe('AvisoDeAprovacao', () => {
  it('identidade aprovada: mostra a frase pedida e marca o aviso como lido', async () => {
    const w = await abrirCom('a1')
    expect(w.find('[data-test="aviso-de-aprovacao-texto"]').text()).toBe('Sua identificação foi reconhecida pela moderação.')
    expect(post).toHaveBeenCalledWith('/auth/notificacoes/a1/lida', {})
  })

  it('pessoa autorizada a vender', async () => {
    const w = await abrirCom('a2')
    expect(w.text()).toContain('autorizou você a vender na feirinha')
    expect(post).not.toHaveBeenCalled()
  })

  it('grupo autorizado a vender: diz o nome do grupo', async () => {
    const w = await abrirCom('a3')
    expect(w.text()).toContain('autorizou o grupo Horta Unida a vender na feirinha')
  })

  it('não abre: sem o parâmetro, aviso de recusa, id que não é da conta', async () => {
    expect((await abrirCom(undefined)).find('[data-test="aviso-de-aprovacao"]').exists()).toBe(false)
    expect(get).not.toHaveBeenCalled()
    expect((await abrirCom('a4')).find('[data-test="aviso-de-aprovacao"]').exists()).toBe(false)
    expect((await abrirCom('de-outra-pessoa')).find('[data-test="aviso-de-aprovacao"]').exists()).toBe(false)
  })

  it('recarregar a página com o mesmo endereço não repete o modal', async () => {
    const w1 = await abrirCom('a2')
    expect(w1.find('[data-test="aviso-de-aprovacao"]').exists()).toBe(true)
    expect((await abrirCom('a2')).find('[data-test="aviso-de-aprovacao"]').exists()).toBe(false)
  })
})
