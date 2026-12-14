/**
 * Motoboy e risco ZARC desligados no servidor (2026-12-12): o app fecha as
 * páginas e tira a sub-aba "Risco ZARC" da faixa e do arrasto.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'

const apiGet = vi.fn()
vi.mock('../api', () => ({ api: { get: (...a: unknown[]) => apiGet(...a) } }))

import {
  carregarRecursos, reiniciarRecursos, motoboy, zarcEClima,
  destinoComRecursoDesligado, rotaDependeDeRecurso,
} from '../recursos'
import { subabasDe, subabaMaisAEsquerda } from '../subabas'

describe('recursos desligados no servidor', () => {
  beforeEach(() => { reiniciarRecursos(); apiGet.mockReset() })

  it('sem resposta do servidor, motoboy e ZARC valem desligados', () => {
    expect(motoboy.value).toBe(false)
    expect(zarcEClima.value).toBe(false)
  })

  it('lê as duas chaves de GET /recursos', async () => {
    apiGet.mockResolvedValue({ ok: true, json: async () => ({ motoboy: true, zarc_e_clima: true }) })
    await carregarRecursos()
    expect(apiGet).toHaveBeenCalledWith('/recursos')
    expect(motoboy.value).toBe(true)
    expect(zarcEClima.value).toBe(true)
  })

  it('servidor antigo, sem as chaves na resposta: desligados', async () => {
    apiGet.mockResolvedValue({ ok: true, json: async () => ({ compra_por_grupo: false }) })
    await carregarRecursos()
    expect(motoboy.value).toBe(false)
    expect(zarcEClima.value).toBe(false)
  })

  it('só as páginas do motoboy e do ZARC dependem de recurso', () => {
    for (const n of ['corrida', 'entregador', 'zarc', 'o-que-plantar', 'risco-zarc-especie']) {
      expect(rotaDependeDeRecurso(n)).toBe(true)
    }
    for (const n of ['mercado', 'plantas', 'gastos', 'perfil', undefined, null]) {
      expect(rotaDependeDeRecurso(n)).toBe(false)
    }
  })

  it('motoboy desligado: /corrida e /entregador voltam para o começo', () => {
    expect(destinoComRecursoDesligado('corrida')).toBe('inicio')
    expect(destinoComRecursoDesligado('entregador')).toBe('inicio')
    motoboy.value = true
    expect(destinoComRecursoDesligado('corrida')).toBeNull()
    expect(destinoComRecursoDesligado('entregador')).toBeNull()
  })

  it('ZARC desligado: as três páginas voltam para a Produção', () => {
    for (const n of ['zarc', 'o-que-plantar', 'risco-zarc-especie']) {
      expect(destinoComRecursoDesligado(n)).toBe('plantas')
    }
    zarcEClima.value = true
    for (const n of ['zarc', 'o-que-plantar', 'risco-zarc-especie']) {
      expect(destinoComRecursoDesligado(n)).toBeNull()
    }
  })

  it('uma chave não mexe na outra', () => {
    motoboy.value = true
    expect(destinoComRecursoDesligado('zarc')).toBe('plantas')
    expect(destinoComRecursoDesligado('mercado')).toBeNull()
  })

  it('ZARC desligado: a sub-aba some da faixa, nas duas lentes', () => {
    expect(subabasDe('plantas', false)).toEqual(['plantas', 'gastos'])
    expect(subabasDe('plantas', true)).toEqual(['repasses', 'plantas', 'minhas-financas', 'gastos'])
    expect(subabasDe('plantas', 'consulta')).toEqual(['gastos'])
    expect(subabaMaisAEsquerda('plantas', false)).toBe('plantas')
  })

  it('ZARC ligado: a sub-aba volta para a ponta esquerda', () => {
    zarcEClima.value = true
    expect(subabasDe('plantas', false)).toEqual(['zarc', 'plantas', 'gastos'])
    expect(subabaMaisAEsquerda('plantas', true)).toBe('zarc')
  })
})
