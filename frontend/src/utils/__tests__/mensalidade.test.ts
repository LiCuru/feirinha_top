import { describe, it, expect } from 'vitest'
import { periodoDoComprovante, comprovantesDoPeriodo, comprovantesSemPeriodo, periodoNaoPago } from '../mensalidade'

// A que período pertence cada comprovante da mensalidade (D93).

const PERIODOS = [
    { id: 'teste', tipo: 'teste' as const, created_at: '2026-10-01T12:00:00.000Z' },
    { id: 'nov', tipo: 'paga' as const, created_at: '2026-11-03T12:00:00.000Z' },
    { id: 'cortesia', tipo: 'cortesia' as const, created_at: '2026-11-20T12:00:00.000Z' },
    { id: 'dez', tipo: 'paga' as const, created_at: '2026-12-05T12:00:00.000Z' },
]
const cp = (id: string, status: 'pendente' | 'confirmado' | 'recusado', enviado_em: string, mensalidade_id: string | null = null) =>
    ({ id, status, enviado_em, mensalidade_id })

describe('periodoDoComprovante', () => {
    it('confirmado: o período que ele pagou', () => {
        expect(periodoDoComprovante(cp('a', 'confirmado', '2026-11-02T12:00:00.000Z', 'nov'), PERIODOS)).toBe('nov')
    })
    it('recusado: o primeiro período PAGO registrado depois do envio (teste e cortesia não contam)', () => {
        expect(periodoDoComprovante(cp('b', 'recusado', '2026-11-01T12:00:00.000Z'), PERIODOS)).toBe('nov')
        expect(periodoDoComprovante(cp('c', 'recusado', '2026-11-10T12:00:00.000Z'), PERIODOS)).toBe('dez')
    })
    it('recusado sem pagamento depois, e o que aguarda conferência: sem período', () => {
        expect(periodoDoComprovante(cp('d', 'recusado', '2026-12-10T12:00:00.000Z'), PERIODOS)).toBeNull()
        expect(periodoDoComprovante(cp('e', 'pendente', '2026-11-01T12:00:00.000Z'), PERIODOS)).toBeNull()
    })
})

describe('listas por período', () => {
    const TODOS = [
        cp('a', 'confirmado', '2026-11-02T12:00:00.000Z', 'nov'),
        cp('b', 'recusado', '2026-11-01T12:00:00.000Z'),
        cp('d', 'recusado', '2026-12-10T12:00:00.000Z'),
        cp('e', 'pendente', '2026-12-11T12:00:00.000Z'),
    ]
    it('o período junta o confirmado e os recusados que vieram antes dele, do mais novo ao mais antigo', () => {
        expect(comprovantesDoPeriodo('nov', TODOS, PERIODOS).map((c) => c.id)).toEqual(['a', 'b'])
        expect(comprovantesDoPeriodo('teste', TODOS, PERIODOS)).toEqual([])
    })
    it('sem período: o recusado ainda não pago e o pendente', () => {
        expect(comprovantesSemPeriodo(TODOS, PERIODOS).map((c) => c.id)).toEqual(['d', 'e'])
    })
})

describe('periodoNaoPago — o rótulo do mês que ainda não foi pago', () => {
    it('é o mês seguinte ao período que termina por último', () => {
        const p = periodoNaoPago([
            { id: 'a', tipo: 'teste', valido_ate: '2026-11-18T12:00:00.000Z' },
            { id: 'b', tipo: 'paga', valido_ate: '2026-12-18T12:00:00.000Z' },
        ])
        expect(p).toEqual({ de: '2026-12-18T12:00:00.000Z', ate: '2027-01-18T12:00:00.000Z' })
    })
    it('sem período nenhum: não há o que rotular', () => {
        expect(periodoNaoPago([])).toBeNull()
    })
})
