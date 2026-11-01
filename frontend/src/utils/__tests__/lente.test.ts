import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { Router } from 'vue-router'

const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn() } }))
vi.mock('../api', () => ({ api: apiMock }))

import { abrirNaLente, aplicarLente, lenteAtual, lenteDe, LENTE_PESSOAL } from '../lente'
import { grupoContexto, setGrupoContexto } from '../../stores/GrupoContexto'

const ok = (body: unknown) => ({ ok: true, json: async () => body })

describe('lente da URL (deep-link do push e do sino)', () => {
  beforeEach(() => {
    setGrupoContexto(null)
    apiMock.get.mockReset()
  })

  it('lenteDe: grupo → id; sem grupo → pessoal', () => {
    expect(lenteDe({ id: 'g1' })).toBe('g1')
    expect(lenteDe(null)).toBe(LENTE_PESSOAL)
    expect(lenteAtual()).toBe(LENTE_PESSOAL)
  })

  it('"eu" sai da lente de grupo sem consultar a API', async () => {
    setGrupoContexto({ id: 'g1', nome: 'Grupo 1' })
    expect(await aplicarLente('eu')).toBe(true)
    expect(grupoContexto.value).toBeNull()
    expect(apiMock.get).not.toHaveBeenCalled()
  })

  it('id de grupo entra na lente com nome e logo vindos de /auth/grupos', async () => {
    apiMock.get.mockResolvedValue(ok([{ id: 'g1', nome: 'Feira do Bairro', logo_url: '/l.png' }]))
    expect(await aplicarLente('g1')).toBe(true)
    expect(grupoContexto.value).toEqual({ id: 'g1', nome: 'Feira do Bairro', logo_url: '/l.png' })
    expect(apiMock.get).toHaveBeenCalledWith('/auth/grupos')
  })

  it('grupo de que a pessoa não participa mais: não troca', async () => {
    setGrupoContexto({ id: 'g1', nome: 'Grupo 1' })
    apiMock.get.mockResolvedValue(ok([{ id: 'g1', nome: 'Grupo 1' }]))
    expect(await aplicarLente('g2')).toBe(false)
    expect(grupoContexto.value?.id).toBe('g1')
  })

  it('mesma lente: nada a fazer', async () => {
    setGrupoContexto({ id: 'g1', nome: 'Grupo 1' })
    expect(await aplicarLente('g1')).toBe(false)
    expect(apiMock.get).not.toHaveBeenCalled()
  })
})

describe('abrirNaLente (clique no sino)', () => {
  const push = vi.fn()
  const router = { push } as unknown as Router
  const assign = vi.fn()
  beforeEach(() => {
    setGrupoContexto(null)
    push.mockReset()
    assign.mockReset()
    vi.stubGlobal('location', { ...window.location, assign })
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('mesma lente: navega pelo router, sem recarregar', () => {
    abrirNaLente(router, '/mercado?venda=c1', 'eu')
    expect(push).toHaveBeenCalledWith('/mercado?venda=c1')
    expect(assign).not.toHaveBeenCalled()
  })

  it('outra lente: recarrega com ?lente= para o router aplicar antes de montar', () => {
    abrirNaLente(router, '/mercado?venda=c1', 'g1')
    expect(push).not.toHaveBeenCalled()
    expect(assign).toHaveBeenCalledWith('/mercado?venda=c1&lente=g1')
  })

  it('da lente do grupo para a pessoal: idem, com lente=eu', () => {
    setGrupoContexto({ id: 'g1', nome: 'Grupo 1' })
    abrirNaLente(router, '/grupos', 'eu')
    expect(assign).toHaveBeenCalledWith('/grupos?lente=eu')
  })
})

import { destinoNaConsulta } from '../lente'
// D79 (2026-11-01): na lente de consulta só Finanças abre — nem por link.
describe('destinoNaConsulta', () => {
    const consulta = { id: 'plat', consulta: true }
    const auth = { requiresAuth: true }
    it('fora da consulta nada muda', () => {
        expect(destinoNaConsulta(null, { name: 'mercado', meta: auth })).toBeNull()
        expect(destinoNaConsulta({ id: 'g1' }, { name: 'mercado', meta: auth })).toBeNull()
    })
    it('na consulta, qualquer tela logada que não seja Finanças cai em Finanças', () => {
        expect(destinoNaConsulta(consulta, { name: 'mercado', meta: auth })).toEqual({ name: 'gastos' })
        expect(destinoNaConsulta(consulta, { name: 'plantas', meta: auth })).toEqual({ name: 'gastos' })
        expect(destinoNaConsulta(consulta, { name: 'perfil', meta: auth })).toEqual({ name: 'gastos' })
        expect(destinoNaConsulta(consulta, { name: 'gastos', meta: auth })).toBeNull()
    })
    it('telas públicas e as do estado da conta continuam abrindo', () => {
        expect(destinoNaConsulta(consulta, { name: 'grupo-publico', meta: {} })).toBeNull()
        expect(destinoNaConsulta(consulta, { name: 'termos', meta: auth })).toBeNull()
        expect(destinoNaConsulta(consulta, { name: 'conta-em-exclusao', meta: auth })).toBeNull()
    })
})
