import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// Página de cadastro de entregador (D125, 2026-12-11). A API é simulada.

const get = vi.fn()
const put = vi.fn()
const postForm = vi.fn()
vi.mock('../../utils/api', () => ({ api: { get: (...a: any[]) => get(...a), put: (...a: any[]) => put(...a), post: vi.fn(), postForm: (...a: any[]) => postForm(...a) } }))
const sessao = { isAuthenticated: false }
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => sessao }))
vi.mock('../../utils/realtime', () => ({ on: () => () => {} }))
const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('../../router', () => ({ INICIO: { name: 'mercado', query: { aba: 'inicio' } } }))
// Notificações do aparelho: o teste escolhe o que o navegador responde.
const pushApi = { suportado: true, permissao: 'default' as string, ativar: vi.fn() }
vi.mock('../../utils/push', () => ({ pushSuportado: () => pushApi.suportado, pushPermissao: () => pushApi.permissao, ativarPush: (...a: any[]) => pushApi.ativar(...a) }))
const confirmar = vi.fn()
vi.mock('../../utils/confirmarArquivo', () => ({ confirmarArquivo: (...a: any[]) => confirmar(...a) }))
vi.mock('../../utils/imageCompression', () => ({ prepararArquivoParaEnvio: async (f: File) => f }))

import Entregador from '../Entregador.vue'

const resp = (ok: boolean, body: unknown) => ({ ok, json: async () => body })
const linkStub = { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' }
const modalStub = { props: ['show'], template: '<div v-if="show" class="modal"><slot /></div>' }
const montar = () => mount(Entregador, { global: { stubs: { 'router-link': linkStub, RouterLink: linkStub, NModal: modalStub, Modal: modalStub } } })

beforeEach(() => {
  get.mockReset(); put.mockReset(); postForm.mockReset(); push.mockReset(); confirmar.mockReset(); pushApi.ativar.mockReset()
  pushApi.suportado = true; pushApi.permissao = 'default'; sessao.isAuthenticated = false
})

// O estado de quem está logado, como o servidor devolve.
const eu = (o: Record<string, unknown> = {}) => ({ nome: 'Zé Moto', cpf: '52998224725', whatsapp: null, identidade: 'nenhum', identidade_motivo: null, pode: false, ...o })

describe('Cadastro de entregador', () => {
  it('sem conta: explica o caminho e manda entrar, com volta para esta página; não consulta o servidor', async () => {
    const w = montar()
    await flushPromises()
    expect(get).not.toHaveBeenCalled()
    expect(w.text()).toContain('não contrata')
    expect(w.find('[data-test="pe-entrar"]').attributes('data-to')).toContain('/entregador')
  })

  it('logada sem documento: mostra o envio do documento', async () => {
    sessao.isAuthenticated = true
    get.mockResolvedValueOnce(resp(true, eu()))
    const w = montar()
    await flushPromises()
    expect(get).toHaveBeenCalledWith('/auth/entregador')
    expect(w.find('[data-test="ei-enviar"]').exists()).toBe(true)
    expect(w.find('[data-test="entregador-pronto"]').exists()).toBe(false)
  })

  it('conta nova, sem nome e sem documento: o nome se cadastra aqui mesmo, com Salvar, ao lado do envio do documento', async () => {
    sessao.isAuthenticated = true
    get.mockResolvedValueOnce(resp(true, eu({ nome: null, cpf: null })))
    const w = montar()
    await flushPromises()
    // Os dois na mesma tela.
    expect(w.find('[data-test="pe-nome"]').exists()).toBe(true)
    expect(w.find('[data-test="ei-enviar"]').exists()).toBe(true)
    // Salvar só habilita com nome digitado.
    expect(w.find('[data-test="pe-nome-salvar"]').attributes('disabled')).toBeDefined()
    await w.find('[data-test="pe-nome"] input').setValue('  Zé Moto da Silva ')
    put.mockResolvedValueOnce(resp(true, {}))
    get.mockResolvedValueOnce(resp(true, eu({ nome: 'Zé Moto da Silva', cpf: null })))
    await w.find('[data-test="pe-nome-salvar"]').trigger('click')
    await flushPromises()
    expect(put).toHaveBeenCalledWith('/auth/profile/nome', { nome: 'Zé Moto da Silva' })
    // A página relê o estado e o campo continua na tela, agora como salvo.
    expect(get).toHaveBeenCalledTimes(2)
    expect(w.find('[data-test="pe-nome-ok"]').exists()).toBe(true)
    expect(w.find('[data-test="ei-enviar"]').exists()).toBe(true)
  })

  it('nome recusado pelo servidor: mostra o erro e não relê', async () => {
    sessao.isAuthenticated = true
    get.mockResolvedValueOnce(resp(true, eu({ nome: null, identidade: 'aprovada' })))
    const w = montar()
    await flushPromises()
    await w.find('[data-test="pe-nome"] input').setValue('Zé')
    put.mockResolvedValueOnce(resp(false, { error: 'Nome deve ter ao menos 2 caracteres' }))
    await w.find('[data-test="pe-nome-salvar"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="pe-nome-erro"]').text()).toContain('ao menos 2')
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('documento recusado: mostra o motivo e deixa enviar outro', async () => {
    sessao.isAuthenticated = true
    get.mockResolvedValueOnce(resp(true, eu({ identidade: 'rejeitada', identidade_motivo: 'foto ilegível' })))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="ei-rejeitada"]').text()).toContain('foto ilegível')
    expect(w.find('[data-test="ei-enviar"]').exists()).toBe(true)
  })

  it('identidade aprovada: diz que está tudo certo', async () => {
    sessao.isAuthenticated = true
    get.mockResolvedValueOnce(resp(true, eu({ whatsapp: '31988887777', identidade: 'aprovada', pode: true })))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="entregador-pronto"]').text()).toContain('Zé Moto')
  })

  it('CPF: valida os dígitos, salva pelo mesmo caminho do perfil e mostra o erro do servidor', async () => {
    sessao.isAuthenticated = true
    get.mockResolvedValueOnce(resp(true, eu({ cpf: null })))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="pe-cpf-salvar"]').attributes('disabled')).toBeDefined()
    // Dígito verificador errado: não chama o servidor.
    await w.find('[data-test="pe-cpf"] input').setValue('529.982.247-99')
    await w.find('[data-test="pe-cpf-salvar"]').trigger('click')
    await flushPromises()
    expect(put).not.toHaveBeenCalled()
    expect(w.find('[data-test="pe-cpf-erro"]').text()).toContain('CPF inválido')
    // CPF de outra conta: o servidor recusa e a tela mostra o motivo.
    await w.find('[data-test="pe-cpf"] input').setValue('529.982.247-25')
    put.mockResolvedValueOnce(resp(false, { error: 'Este CPF já está em outra conta' }))
    await w.find('[data-test="pe-cpf-salvar"]').trigger('click')
    await flushPromises()
    expect(put).toHaveBeenCalledWith('/auth/profile/recebimento', { cpf: '52998224725' })
    expect(w.find('[data-test="pe-cpf-erro"]').text()).toContain('outra conta')
    // Agora dá certo: a página relê e o CPF aparece como salvo.
    put.mockResolvedValueOnce(resp(true, {}))
    get.mockResolvedValueOnce(resp(true, eu()))
    await w.find('[data-test="pe-cpf-salvar"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="pe-cpf-ok"]').exists()).toBe(true)
    // Falta o documento: o modal de "dados enviados" ainda não abre.
    expect(w.find('[data-test="pe-enviado-texto"]').exists()).toBe(false)
  })

  it('completou nome, CPF e documento nesta visita: abre "Dados enviados", oferece as notificações e, ao fechar, vai ao início', async () => {
    sessao.isAuthenticated = true
    get.mockResolvedValueOnce(resp(true, eu()))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="pe-enviado-texto"]').exists()).toBe(false)
    // Envia o documento (com a confirmação da foto).
    confirmar.mockResolvedValueOnce(true)
    postForm.mockResolvedValueOnce(resp(true, { status: 'pendente', enviado_em: '2026-12-11T19:00:00Z', motivo: null }))
    get.mockResolvedValueOnce(resp(true, eu({ identidade: 'pendente' })))
    const input = w.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'rg.jpg', { type: 'image/jpeg' })], configurable: true })
    await input.trigger('change')
    await flushPromises()
    expect(w.find('[data-test="pe-enviado-texto"]').text()).toContain('você será')
    expect(w.find('[data-test="pe-enviado-texto"]').text()).toContain('e-mail')
    // Convite às notificações: o toque pede a permissão e a tela confirma.
    pushApi.ativar.mockResolvedValueOnce('ok')
    await w.find('[data-test="pe-push-ativar"]').trigger('click')
    await flushPromises()
    expect(pushApi.ativar).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="pe-push-ligado"]').exists()).toBe(true)
    // Fechar leva à tela inicial.
    expect(push).not.toHaveBeenCalled()
    await w.find('[data-test="pe-enviado-fechar"]').trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'mercado', query: { aba: 'inicio' } })
  })

  it('notificações bloqueadas no navegador: o modal não oferece o botão e diz que o aviso vai por e-mail', async () => {
    sessao.isAuthenticated = true
    pushApi.permissao = 'denied'
    get.mockResolvedValueOnce(resp(true, eu({ nome: null, identidade: 'pendente' })))
    const w = montar()
    await flushPromises()
    await w.find('[data-test="pe-nome"] input').setValue('Zé Moto')
    put.mockResolvedValueOnce(resp(true, {}))
    get.mockResolvedValueOnce(resp(true, eu({ identidade: 'pendente' })))
    await w.find('[data-test="pe-nome-salvar"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="pe-enviado-texto"]').exists()).toBe(true)
    expect(w.find('[data-test="pe-push-ativar"]').exists()).toBe(false)
    expect(w.find('[data-test="pe-push-negado"]').text()).toContain('e-mail')
  })

  it('quem volta à página com tudo já enviado não vê o modal de novo', async () => {
    sessao.isAuthenticated = true
    get.mockResolvedValueOnce(resp(true, eu({ identidade: 'pendente' })))
    const w = montar()
    await flushPromises()
    expect(w.find('[data-test="pe-enviado-texto"]').exists()).toBe(false)
    expect(w.find('[data-test="ei-pendente"]').exists()).toBe(true)
  })
})
