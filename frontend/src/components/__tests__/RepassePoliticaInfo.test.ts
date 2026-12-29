import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import naive from 'naive-ui'
import RepassePoliticaInfo from '../RepassePoliticaInfo.vue'

const { get, push } = vi.hoisted(() => ({ get: vi.fn(), push: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: { get } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

const ok = (body: unknown) => ({ ok: true, json: async () => body })

async function abrir(ciclo: object) {
  get.mockResolvedValueOnce(ok({
    ciclo, tolerancia_dias: 12, prazo_contestacao_dias: 8,
    responsaveis: [], avisos: { produtor: [], gestora: [] },
    canais: [], hora_dos_avisos: '9h de Brasília',
  }))
  const w = mount(RepassePoliticaInfo, {
    props: { grupoId: 'g1', show: false },
    global: {
      plugins: [naive],
      stubs: { teleport: true },
    },
  })
  await w.setProps({ show: true })
  await flushPromises()
  return w
}

afterEach(() => vi.clearAllMocks())

describe('Regras do repasse', () => {
  it('mostra a data e os prazos do grupo e só busca o histórico a pedido', async () => {
    const w = await abrir({ definido: true, descricao: 'todo dia 10', proximo_vencimento: '2026-12-10T03:00:00Z' })
    expect(w.get('time').text()).toBe('10/12/2026')
    expect(w.text()).toContain('todo dia 10')
    expect(w.get('.regras').text()).toContain('8 dias')
    expect(w.get('.regras').text()).toMatch(/12 dias de atraso.*continua vendendo/)
    expect(w.find('details[open]').exists()).toBe(false)
    expect(get).toHaveBeenCalledTimes(1)
    get.mockResolvedValueOnce(ok({ criador: null, concessoes: [] }))
    await w.get('[data-test="politica-historico"]').trigger('click')
    await flushPromises()
    expect(get).toHaveBeenLastCalledWith('/auth/grupos/g1/grants/historico?funcionalidade=financeiro')
    expect(w.text()).toContain('Ninguém mais recebeu acesso')
    w.unmount()
  })

  it('omite prazos, cobrança e avisos quando o dinheiro fica com o grupo', async () => {
    const w = await abrir({ sem_repasse: true, definido: false })
    expect(w.get('[data-test="politica-sem-repasse"]').text()).toContain('fica com o grupo')
    expect(w.text()).not.toMatch(/atraso|Não recebi|Quando o app avisa|Escolher o dia/)
    w.unmount()
  })

  it('leva às configurações quando falta escolher o dia', async () => {
    const w = await abrir({ definido: false })
    await w.get('[data-test="politica-definir-dia"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'atualizar-grupo', params: { grupoId: 'g1' }, hash: '#dia-do-repasse' })
    w.unmount()
  })
})
