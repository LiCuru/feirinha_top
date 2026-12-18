import { describe, it, expect, beforeEach } from 'vitest'
import { lerVisto, marcarVisto, novosDesde } from '../vistoNaSeguranca'

describe('vistoNaSeguranca — "novo desde a última vez que você abriu"', () => {
  beforeEach(() => localStorage.clear())

  it('sem marca, tudo o que tem data conta como novo', () => {
    expect(novosDesde(['2026-12-01T10:00:00Z', null, '2026-12-02T10:00:00Z'], null)).toBe(2)
  })

  it('com marca, só o que chegou depois dela', () => {
    expect(novosDesde(['2026-12-01T10:00:00Z', '2026-12-03T10:00:00Z'], '2026-12-02T00:00:00Z')).toBe(1)
    expect(novosDesde(['2026-12-01T10:00:00Z'], '2026-12-02T00:00:00Z')).toBe(0)
  })

  it('a marca é por conta e por aba, e fica no aparelho', () => {
    expect(lerVisto('u1', 'trocas')).toBeNull()
    const iso = marcarVisto('u1', 'trocas', new Date('2026-12-18T12:00:00Z'))
    expect(lerVisto('u1', 'trocas')).toBe(iso)
    expect(lerVisto('u1', 'reembolsos')).toBeNull()
    expect(lerVisto('u2', 'trocas')).toBeNull()
  })
})
