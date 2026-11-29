import { describe, it, expect, beforeEach, vi } from 'vitest'

// 2026-10-17: a criadora do grupo "não tinha acesso a gerenciar a produção".
// O servidor sempre respondeu can_manage=true para ela; o que fechava a porta
// era o store: uma resposta 401 (sessão caída, lente ainda salva) ou a API
// reiniciando viravam "Você não tem acesso" e nada recarregava depois do
// login. Estes testes prendem o comportamento novo.

const apiMock = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const resposta = (status: number, body?: unknown) =>
    ({ ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response)

const flush = () => new Promise((r) => setTimeout(r, 0))

import { setGrupoContexto } from '../GrupoContexto'
import {
    acessoDe, podeGerenciar, podeVer, souCriador,
    permissoesProntas, permissoesCarregadas, recarregarPermissoes, emConsulta,
} from '../GrupoPermissoes'

describe('GrupoPermissoes — leitura das permissões da lente', () => {
    beforeEach(() => {
        vi.useRealTimers()
        apiMock.get.mockReset()
        setGrupoContexto(null)
    })

    it('resposta do servidor decide: criadora (can_manage) gerencia tudo', async () => {
        apiMock.get.mockResolvedValueOnce(resposta(200, { can_manage: true, is_creator: true, permissoes: [] }))
        setGrupoContexto({ id: 'g1', nome: 'Grupo' })
        await flush()
        expect(permissoesProntas.value).toBe(true)
        expect(acessoDe('producao')).toBe('gerenciar')
        expect(podeGerenciar('producao')).toBe(true)
        expect(souCriador()).toBe(true)
    })

    it('403 de permissão fecha a porta de verdade (membro sem grant)', async () => {
        apiMock.get.mockResolvedValueOnce(resposta(403, { error: 'sem acesso' }))
        setGrupoContexto({ id: 'g1', nome: 'Grupo' })
        await flush()
        expect(permissoesProntas.value).toBe(true)
        expect(podeVer('producao')).toBe(false)
    })

    it('401 (sessão caída) NÃO vira "sem acesso": fica indeciso até o login recarregar', async () => {
        apiMock.get.mockResolvedValueOnce(resposta(401, { error: 'Token de sessão inválido' }))
        setGrupoContexto({ id: 'g1', nome: 'Grupo' })
        await flush()
        // Antes: prontas=true e podeVer=false → "Você não tem acesso" para a criadora.
        expect(permissoesProntas.value).toBe(false)
        expect(permissoesCarregadas.value).toBe(false)
        expect(apiMock.get).toHaveBeenCalledTimes(1)

        // Login feito (sem reload): o AuthStore chama recarregarPermissoes().
        apiMock.get.mockResolvedValueOnce(resposta(200, { can_manage: true, is_creator: true, permissoes: [] }))
        recarregarPermissoes()
        await flush()
        expect(permissoesProntas.value).toBe(true)
        expect(podeGerenciar('producao')).toBe(true)
    })

    it('API reiniciando (rede / 5xx) tenta de novo em vez de fechar a porta', async () => {
        vi.useFakeTimers()
        apiMock.get
            .mockRejectedValueOnce(new TypeError('Failed to fetch'))
            .mockResolvedValueOnce(resposta(502))
            .mockResolvedValueOnce(resposta(200, { can_manage: false, is_creator: false, permissoes: [{ funcionalidade: 'producao', acesso: 'gerenciar' }] }))
        setGrupoContexto({ id: 'g1', nome: 'Grupo' })
        await vi.advanceTimersByTimeAsync(0)
        expect(permissoesProntas.value).toBe(false)
        await vi.advanceTimersByTimeAsync(400)
        expect(permissoesProntas.value).toBe(false)
        await vi.advanceTimersByTimeAsync(2000)
        expect(apiMock.get).toHaveBeenCalledTimes(3)
        expect(permissoesProntas.value).toBe(true)
        expect(acessoDe('producao')).toBe('gerenciar')
        expect(souCriador()).toBe(false)
    })

    it('troca de lente durante uma espera descarta a carga antiga', async () => {
        vi.useFakeTimers()
        apiMock.get
            .mockResolvedValueOnce(resposta(503))                                   // g1, 1ª tentativa
            .mockResolvedValueOnce(resposta(200, { can_manage: true, permissoes: [] })) // g2
            .mockResolvedValueOnce(resposta(200, { can_manage: false, permissoes: [] })) // g1 tardia (não deve valer)
        setGrupoContexto({ id: 'g1', nome: 'G1' })
        await vi.advanceTimersByTimeAsync(0)
        setGrupoContexto({ id: 'g2', nome: 'G2' })
        await vi.advanceTimersByTimeAsync(10000)
        expect(permissoesProntas.value).toBe(true)
        expect(podeGerenciar('producao')).toBe(true)
    })
})

// D79 (2026-11-01): prestação de contas — quem não é do grupo da plataforma
// recebe `consulta: true` e o nível implícito "consultar" em financeiro.
describe('GrupoPermissoes — lente de consulta (D79)', () => {
    beforeEach(() => {
        vi.useRealTimers()
        apiMock.get.mockReset()
        setGrupoContexto(null)
    })
    it('consultar abre a porta de Finanças (podeVer) sem gerenciar nada, e marca emConsulta', async () => {
        apiMock.get.mockResolvedValueOnce(resposta(200, { can_manage: false, is_creator: false, consulta: true, permissoes: [{ funcionalidade: 'financeiro', acesso: 'consultar' }] }))
        setGrupoContexto({ id: 'plat', nome: 'Feirinha Top', consulta: true })
        await flush()
        expect(permissoesProntas.value).toBe(true)
        expect(emConsulta.value).toBe(true)
        expect(acessoDe('financeiro')).toBe('consultar')
        expect(podeVer('financeiro')).toBe(true)
        expect(podeGerenciar('financeiro')).toBe(false)
        expect(podeVer('producao')).toBe(false)
        expect(souCriador()).toBe(false)
    })
    it('a lente seguinte limpa a marca de consulta', async () => {
        apiMock.get.mockResolvedValueOnce(resposta(200, { can_manage: false, is_creator: false, consulta: true, permissoes: [{ funcionalidade: 'financeiro', acesso: 'consultar' }] }))
        setGrupoContexto({ id: 'plat', nome: 'Feirinha Top', consulta: true })
        await flush()
        expect(emConsulta.value).toBe(true)
        apiMock.get.mockResolvedValueOnce(resposta(200, { can_manage: true, is_creator: true, permissoes: [] }))
        setGrupoContexto({ id: 'g1', nome: 'Meu grupo' })
        await flush()
        expect(emConsulta.value).toBe(false)
        expect(acessoDe('financeiro')).toBe('gerenciar')
    })
})
