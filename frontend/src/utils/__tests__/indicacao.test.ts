import { describe, it, expect, beforeEach } from 'vitest'
import { guardarIndicacaoDaUrl, indicacaoSlug, limparIndicacao, INDICACAO_JANELA_MS } from '../indicacao'

// Afiliação (2026-10-23): o link `/?v=@slug` fica guardado 30 dias; a
// PRIMEIRA indicação vale; fora da janela, some.
describe('indicacao', () => {
    beforeEach(() => limparIndicacao())

    it('guarda o @ do link (sem o @, minúsculo) e devolve enquanto estiver na janela', () => {
        const t0 = 1_700_000_000_000
        expect(guardarIndicacaoDaUrl('?v=%40Amiga.Vende&aba=produtos', t0)).toBe('amiga.vende')
        expect(indicacaoSlug(t0 + 29 * 24 * 3600 * 1000)).toBe('amiga.vende')
        expect(indicacaoSlug(t0 + INDICACAO_JANELA_MS + 1)).toBeNull()
        expect(indicacaoSlug(t0 + INDICACAO_JANELA_MS + 2)).toBeNull() // apagou
    })

    it('a primeira indicação vale: um segundo link não troca; sem ?v= não mexe', () => {
        const t0 = 1_700_000_000_000
        guardarIndicacaoDaUrl('?v=@primeira', t0)
        expect(guardarIndicacaoDaUrl('?v=@segunda', t0 + 1000)).toBe('primeira')
        expect(guardarIndicacaoDaUrl('?aba=produtos', t0 + 2000)).toBe('primeira')
        expect(indicacaoSlug(t0 + 3000)).toBe('primeira')
    })

    it('ignora valor inválido e storage vazio', () => {
        expect(guardarIndicacaoDaUrl('?v=' + encodeURIComponent('<script>'))).toBeNull()
        expect(guardarIndicacaoDaUrl('?v=')).toBeNull()
        expect(indicacaoSlug()).toBeNull()
    })
})
