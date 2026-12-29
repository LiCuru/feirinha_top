import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { api } from '../api'
import { confirmacaoPendente, concluirConfirmacao } from '../confirmacaoDuasEtapas'

/**
 * D166: quando o servidor responde CONFIRMACAO_EXIGIDA, o apiRequest abre a
 * janela do código e, confirmado, repete o MESMO pedido uma vez.
 */
const resposta = (status: number, corpo: unknown, cabecalhos: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', ...cabecalhos } })
const exigida = () => resposta(403, {
  code: 'CONFIRMACAO_EXIGIDA', error: 'confirme',
  confirmacao: { o_que: 'alterar o nome do grupo', metodos: ['email'], pede_senha: false, so_email: false },
})
/** Espera a janela abrir (o apiRequest lê o corpo do 403 antes de abri-la). */
async function janelaAberta() {
  for (let i = 0; i < 50 && !confirmacaoPendente.value; i++) await new Promise((r) => setTimeout(r, 5))
  return confirmacaoPendente.value
}

describe('apiRequest e a confirmação em duas etapas (D166)', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => { if (confirmacaoPendente.value) concluirConfirmacao(false); vi.unstubAllGlobals() })

  it('confirmou: o pedido é repetido com o mesmo corpo e quem chamou recebe a resposta nova', async () => {
    fetchMock.mockResolvedValueOnce(exigida()).mockResolvedValueOnce(resposta(200, { nome: 'Novo' }))
    const chamada = api.put('/auth/grupos/g1/nome', { nome: 'Novo' })
    const pedido = await janelaAberta()
    expect(pedido).toMatchObject({ o_que: 'alterar o nome do grupo', metodos: ['email'], pede_senha: false })
    concluirConfirmacao(true)
    const r = await chamada
    expect(r.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ nome: 'Novo' }))
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT')
    expect(confirmacaoPendente.value).toBeNull()
  })

  it('cancelou: nada é repetido e quem chamou recebe o 403', async () => {
    fetchMock.mockResolvedValueOnce(exigida())
    const chamada = api.put('/auth/profile/bio', { bio: 'x' })
    await janelaAberta()
    concluirConfirmacao(false)
    expect((await chamada).status).toBe(403)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a repetição não abre a janela de novo, mesmo se o servidor insistir', async () => {
    fetchMock.mockResolvedValueOnce(exigida()).mockResolvedValueOnce(exigida())
    const chamada = api.put('/auth/profile/bio', { bio: 'x' })
    await janelaAberta()
    concluirConfirmacao(true)
    expect((await chamada).status).toBe(403)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(confirmacaoPendente.value).toBeNull()
  })

  it('conta sem senha e 2FA ligado agora viram avisos globais', async () => {
    const avisos: string[] = []
    const ouvirSenha = () => avisos.push('senha')
    const ouvirLigado = (e: Event) => avisos.push(`ligado:${(e as CustomEvent).detail}`)
    window.addEventListener('app:senha-nao-cadastrada', ouvirSenha)
    window.addEventListener('app:dois-fatores-ligado', ouvirLigado)
    try {
      fetchMock.mockResolvedValueOnce(resposta(403, { code: 'SENHA_NAO_CADASTRADA', error: 'cadastre' }))
      expect((await api.post('/auth/grupos', { nome: 'G' })).status).toBe(403)
      fetchMock.mockResolvedValueOnce(resposta(201, { id: 'g1' }, { 'x-dois-fatores-ligado': 'grupo' }))
      expect((await api.post('/auth/grupos', { nome: 'G' })).status).toBe(201)
      expect(avisos).toEqual(['senha', 'ligado:grupo'])
    } finally {
      window.removeEventListener('app:senha-nao-cadastrada', ouvirSenha)
      window.removeEventListener('app:dois-fatores-ligado', ouvirLigado)
    }
  })
})
