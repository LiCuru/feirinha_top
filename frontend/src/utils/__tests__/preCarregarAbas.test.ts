import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { preCarregarAbas, redePermitePreCarga, reiniciarPreCarga } from '../preCarregarAbas'

// Pré-carga das abas do menu (2026-11-27): em fila, uma vez só, e nunca com
// economia de dados ou rede 2G.

beforeEach(() => { vi.useFakeTimers(); reiniciarPreCarga() })
afterEach(() => { vi.useRealTimers() })

describe('redePermitePreCarga', () => {
    it('sem informação de rede, permite; economia de dados e 2G, não', () => {
        expect(redePermitePreCarga({})).toBe(true)
        expect(redePermitePreCarga({ connection: { effectiveType: '4g' } })).toBe(true)
        expect(redePermitePreCarga({ connection: { saveData: true, effectiveType: '4g' } })).toBe(false)
        expect(redePermitePreCarga({ connection: { effectiveType: '2g' } })).toBe(false)
        expect(redePermitePreCarga({ connection: { effectiveType: 'slow-2g' } })).toBe(false)
    })
})

describe('preCarregarAbas', () => {
    it('espera a primeira tela, baixa um pedaço por vez, segue depois de uma falha e roda uma vez só', async () => {
        const ordem: string[] = []
        const a = vi.fn(async () => { ordem.push('a') })
        const b = vi.fn(async () => { ordem.push('b'); throw new Error('rede') })
        const c = vi.fn(async () => { ordem.push('c') })
        expect(preCarregarAbas([a, b, c])).toBe(true)
        expect(preCarregarAbas([a])).toBe(false) // segunda navegação não agenda de novo
        await vi.advanceTimersByTimeAsync(2000)
        expect(a).not.toHaveBeenCalled() // ainda dentro da espera inicial
        await vi.advanceTimersByTimeAsync(1000 + 1500)
        expect(ordem).toEqual(['a'])
        await vi.advanceTimersByTimeAsync(1500 * 3)
        expect(ordem).toEqual(['a', 'b', 'c'])
        expect(a).toHaveBeenCalledTimes(1)
    })
})
