import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// Página da corrida depois da D125 (2026-12-11): abrir é público; pedir exige
// conta com identidade aprovada; os endereços só abrem depois que quem vende
// confirma; o entregador confirmado avisa que entregou. A API é simulada.

const ID = '6a5c1b9e-0f3d-4a7b-9c2e-1d4f5a6b7c8d'
const REF = `${ID}.assinatura`

const get = vi.fn()
const post = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: any[]) => get(...a), post: (...a: any[]) => post(...a), put: vi.fn(), postForm: vi.fn() } }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { ref: REF }, fullPath: `/corrida/${REF}` }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('../../router', () => ({ INICIO: { name: 'mercado', query: { aba: 'inicio' } } }))
vi.mock('../../utils/push', () => ({ pushSuportado: () => false, pushPermissao: () => 'unsupported', ativarPush: vi.fn() }))
const sessao = { isAuthenticated: false }
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => sessao }))
// O sino em tempo real: o teste guarda o ouvinte para simular o aviso de confirmação.
let ouvinte: ((n: unknown) => void) | null = null
vi.mock('../../utils/realtime', () => ({ on: (_e: string, h: (n: unknown) => void) => { ouvinte = h; return () => { ouvinte = null } } }))

import Corrida from '../Corrida.vue'

const resumo = { loja: 'Horta da Lia', retirada: { bairro: 'Savassi', cidade: 'Belo Horizonte', uf: 'MG' }, entrega: { bairro: 'Funcionários', cidade: 'Belo Horizonte', uf: 'MG' }, distancia_km: 4.5, valor: 14, volumes: 2 }
const ponto = { nome: 'Horta da Lia', whatsapp: '31999990001', endereco: { logradouro: 'Rua da Horta', complemento: null, bairro: 'Savassi', cidade: 'Belo Horizonte', uf: 'MG', cep: '30110001' } }
const detalhes = { retirada: ponto, entrega: { ...ponto, nome: 'Pedro' }, itens: [{ titulo: 'Alface', quantidade: 2 }] }
const entregador = (identidade: string, pode: boolean) => ({ nome: 'Zé Moto', cpf: '52998224725', whatsapp: '5531988887777', identidade, identidade_motivo: null, pode })
const aberta = (voce: unknown) => ({ situacao: 'aberta', resumo, voce })
const sua = (avisou: string | null) => ({ situacao: 'sua', avisou_entrega_em: avisou, resumo, detalhes })
const resp = (ok: boolean, status: number, body: unknown) => ({ ok, status, json: async () => body })
const linkStub = { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' }
const montar = () => mount(Corrida, { global: { stubs: { 'router-link': linkStub, RouterLink: linkStub } } })
const URL_ = (acao: string) => `/corrida/${encodeURIComponent(REF)}/${acao}`

beforeEach(() => { get.mockReset(); post.mockReset(); sessao.isAuthenticated = false; ouvinte = null })

describe('Corrida: quem pode pedir', () => {
  it('sem conta: vê o resumo e o caminho para entrar, com volta para esta corrida; não há botão de pedir', async () => {
    post.mockResolvedValueOnce(resp(true, 200, aberta(null)))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="corrida-valor"]').exists()).toBe(true)
    expect(w.find('[data-test="corrida-pedir"]').exists()).toBe(false)
    expect(w.find('[data-test="pe-entrar"]').attributes('data-to')).toContain(`/corrida/${REF}`)
  })

  it('logada sem documento: aparece o envio do documento, não o botão de pedir', async () => {
    sessao.isAuthenticated = true
    post.mockResolvedValueOnce(resp(true, 200, aberta(entregador('nenhum', false))))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="corrida-pedir"]').exists()).toBe(false)
    expect(w.find('[data-test="ei-enviar"]').exists()).toBe(true)
  })

  it('logada com documento em análise: diz que a moderação vai conferir', async () => {
    sessao.isAuthenticated = true
    post.mockResolvedValueOnce(resp(true, 200, aberta(entregador('pendente', false))))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="ei-pendente"]').exists()).toBe(true)
    expect(w.find('[data-test="corrida-pedir"]').exists()).toBe(false)
  })

  it('identidade aprovada: nome da conta fixo, WhatsApp preenchido; pedir manda só o WhatsApp e a página fica aguardando, sem endereço', async () => {
    sessao.isAuthenticated = true
    post.mockResolvedValueOnce(resp(true, 200, aberta(entregador('aprovada', true))))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="corrida-nome"]').text()).toBe('Zé Moto')
    expect((w.find('[data-test="corrida-whatsapp"] input').element as HTMLInputElement).value).toBe('31988887777')
    post.mockResolvedValueOnce(resp(true, 200, { situacao: 'aguardando', resumo }))
    await w.find('[data-test="corrida-pedir"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenLastCalledWith(URL_('pedir'), { whatsapp: '31988887777' })
    expect(w.find('[data-test="corrida-aguardando"]').exists()).toBe(true)
    expect(w.find('[data-test="corrida-ponto-entrega"]').exists()).toBe(false)
  })

  it('aguardando: o aviso de confirmação pelo sino recarrega a página e os endereços aparecem', async () => {
    sessao.isAuthenticated = true
    post.mockResolvedValueOnce(resp(true, 200, { situacao: 'aguardando', resumo }))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="corrida-ponto-entrega"]').exists()).toBe(false)
    post.mockResolvedValueOnce(resp(true, 200, sua(null)))
    ouvinte?.({ tipo: 'corrida_confirmada' })
    await flushPromises()
    expect(w.find('[data-test="corrida-sua"]').exists()).toBe(true)
    expect(w.find('[data-test="corrida-ponto-entrega"]').text()).toContain('Rua da Horta')
  })

  it('outro entregador pediu antes: 409 ao pedir recarrega e mostra "outro entregador pediu"', async () => {
    sessao.isAuthenticated = true
    post.mockResolvedValueOnce(resp(true, 200, aberta(entregador('aprovada', true))))
    const w = montar()
    await flushPromises()
    post.mockResolvedValueOnce(resp(false, 409, { error: 'Outro entregador já pediu esta corrida' }))
    post.mockResolvedValueOnce(resp(true, 200, { situacao: 'reservada' }))
    await w.find('[data-test="corrida-pedir"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="corrida-reservada"]').exists()).toBe(true)
  })
})

describe('Corrida: avisar que entregou', () => {
  it('o entregador confirmado vê o botão; o toque envia o aviso e a página passa a dizer "Aviso enviado"', async () => {
    sessao.isAuthenticated = true
    post.mockResolvedValueOnce(resp(true, 200, sua(null)))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="corrida-avisou"]').exists()).toBe(false)
    post.mockResolvedValueOnce(resp(true, 200, sua('2026-12-11T17:30:00Z')))
    await w.find('[data-test="corrida-avisar-entrega"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenLastCalledWith(URL_('avisar-entrega'), {})
    expect(w.find('[data-test="corrida-avisou"]').text()).toContain('Aviso enviado')
    expect(w.find('[data-test="corrida-avisar-entrega"]').exists()).toBe(false)
  })

  it('quem vende já registrou a entrega: o aviso volta 409 e a página mostra "encerrada"', async () => {
    sessao.isAuthenticated = true
    post.mockResolvedValueOnce(resp(true, 200, sua(null)))
    const w = montar()
    await flushPromises()
    post.mockResolvedValueOnce(resp(false, 409, { error: 'Esta corrida já foi encerrada' }))
    post.mockResolvedValueOnce(resp(true, 200, { situacao: 'encerrada' }))
    await w.find('[data-test="corrida-avisar-entrega"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="corrida-encerrada"]').exists()).toBe(true)
  })

  it('sem conexão: mostra o erro e deixa tentar de novo', async () => {
    sessao.isAuthenticated = true
    post.mockResolvedValueOnce(resp(true, 200, sua(null)))
    const w = montar()
    await flushPromises()
    post.mockRejectedValueOnce(new Error('rede'))
    await w.find('[data-test="corrida-avisar-entrega"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="corrida-avisar-erro"]').text()).toContain('Sem conexão')
    expect(w.find('[data-test="corrida-avisar-entrega"]').exists()).toBe(true)
  })
})
