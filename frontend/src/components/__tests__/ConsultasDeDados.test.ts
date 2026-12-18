import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const get = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }))

import ConsultasDeDados from '../ConsultasDeDados.vue'

const resposta = (corpo: unknown, ok = true) => ({ ok, json: async () => corpo })

describe('ConsultasDeDados — registro de consultas pela moderação (D139)', () => {
  beforeEach(() => { get.mockReset() })

  it('lista quem consultou, o quê e de quem; conta apagada aparece como tal', async () => {
    get.mockResolvedValue(resposta({
      dias: 30,
      quem_consultou: [{ id: 'm1', nome: 'Moderadora Um' }],
      consultas: [
        { id: 'c1', em: '2026-12-14T12:00:00.000Z', tipo: 'documento', o_que: 'Documento de identidade', por: { id: 'm1', nome: 'Moderadora Um' }, de_quem: { id: 'u1', nome: null, username_slug: 'ana' } },
        { id: 'c2', em: '2026-12-14T11:00:00.000Z', tipo: 'dados', o_que: 'Identidade: CPF e situação do documento', por: null, de_quem: null },
      ],
    }))
    const w = mount(ConsultasDeDados)
    await flushPromises()
    expect(get).toHaveBeenCalledWith('/admin/security/consultas-de-dados?days=30')
    const linhas = w.findAll('[data-test="cd-linha"]')
    expect(linhas).toHaveLength(2)
    expect(linhas[0]!.text()).toContain('Documento aberto')
    expect(linhas[0]!.text()).toContain('Moderadora Um')
    expect(linhas[0]!.text()).toContain('@ana')
    expect(linhas[1]!.text()).toContain('Dados consultados')
    expect(linhas[1]!.text()).toContain('conta apagada')
  })

  it('D141: o nome abre os dados daquela conta, buscados no servidor só nesse momento', async () => {
    get.mockImplementation(async (url: string) => {
      if (url === '/admin/security/consultas-de-dados/pessoa/u1') {
        return resposta({ usuario: { id: 'u1', nome: 'Ana', username_slug: 'ana' }, email: 'ana@example.com', conta_criada_em: '2026-12-01T10:00:00.000Z', cpf: '52998224725', whatsapp: null, cidade: 'Londrina', uf: 'PR', identidade: 'aprovada', acessos: ['moderacao / gerenciar'] })
      }
      return resposta({ dias: 30, quem_consultou: [], consultas: [
        { id: 'c1', em: '2026-12-14T12:00:00.000Z', tipo: 'dados', o_que: 'Pedido de venda', por: { id: 'm1', nome: 'Moderadora Um' }, de_quem: { id: 'u1', nome: 'Ana', username_slug: 'ana' } },
      ] })
    })
    const w = mount(ConsultasDeDados, { attachTo: document.body, global: { stubs: { 'router-link': { template: '<a><slot /></a>' } } } })
    await flushPromises()
    expect(get).toHaveBeenCalledTimes(1)
    await w.find('[data-test="cd-de-quem-link"]').trigger('click')
    await flushPromises()
    expect(get).toHaveBeenLastCalledWith('/admin/security/consultas-de-dados/pessoa/u1')
    expect(document.body.textContent).toContain('ana@example.com')
    expect(document.body.textContent).toContain('529.982.247-25')
    expect(document.body.textContent).toContain('moderacao / gerenciar')
    w.unmount()
  })

  it('sem consultas diz que não há; erro do servidor aparece na tela', async () => {
    get.mockResolvedValueOnce(resposta({ dias: 30, quem_consultou: [], consultas: [] }))
    const w = mount(ConsultasDeDados)
    await flushPromises()
    expect(w.find('[data-test="cd-vazio"]').exists()).toBe(true)

    get.mockResolvedValueOnce(resposta({ error: 'Sem acesso' }, false))
    await w.find('[data-test="cd-atualizar"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="cd-erro"]').text()).toContain('Sem acesso')
  })
})
