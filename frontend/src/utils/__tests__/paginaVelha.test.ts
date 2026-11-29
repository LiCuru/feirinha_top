import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ehFalhaDePedaco, recarregarEm, conferirVersao } from '../paginaVelha'

// Página velha (2026-11-28): a aba abre vazia quando o menu é de uma versão do
// código e o pedaço da aba é de outra. O remédio é carregar a página de novo.
describe('paginaVelha', () => {
  it('reconhece a falha de baixar um pedaço do app, nos textos de cada navegador', () => {
    expect(ehFalhaDePedaco(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Mercado-abc.js'))).toBe(true)
    expect(ehFalhaDePedaco(new TypeError('error loading dynamically imported module'))).toBe(true)
    expect(ehFalhaDePedaco(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(ehFalhaDePedaco(new Error('Unable to preload CSS for /assets/Mercado-abc.css'))).toBe(true)
    expect(ehFalhaDePedaco(new Error('Sessão expirada'))).toBe(false)
    expect(ehFalhaDePedaco(undefined)).toBe(false)
  })

  describe('recarregarEm', () => {
    const assign = vi.fn()
    beforeEach(() => {
      sessionStorage.clear()
      assign.mockClear()
      vi.stubGlobal('location', { ...window.location, assign })
    })
    afterEach(() => { vi.unstubAllGlobals() })

    it('recarrega no destino, mas não de novo em menos de 15 s (sem laço se o servidor caiu)', () => {
      expect(recarregarEm('/plantas', 100_000)).toBe(true)
      expect(assign).toHaveBeenCalledWith('/plantas')
      expect(recarregarEm('/plantas', 105_000)).toBe(false)
      expect(assign).toHaveBeenCalledTimes(1)
      expect(recarregarEm('/mercado', 120_000)).toBe(true)
      expect(assign).toHaveBeenLastCalledWith('/mercado')
    })
  })

  describe('conferirVersao', () => {
    it('mesma versão do servidor: a página está em dia', async () => {
      expect(await conferirVersao(async () => 'a:1', () => 'a:1', 0)).toBe(false)
    })
    it('servidor fora do ar ou versão ainda desconhecida: não acusa', async () => {
      expect(await conferirVersao(async () => null, () => 'a:1', 0)).toBe(false)
      expect(await conferirVersao(async () => 'a:2', () => null, 0)).toBe(false)
    })
    it('a mudança chegou pelo canal normal durante a espera: nada foi perdido', async () => {
      let conhecida = 'a:1'
      const p = conferirVersao(async () => 'a:2', () => conhecida, 5)
      conhecida = 'a:2'
      expect(await p).toBe(false)
    })
    it('o servidor andou e a página não: ficou velha', async () => {
      expect(await conferirVersao(async () => 'a:2', () => 'a:1', 0)).toBe(true)
      // Servidor reiniciado também conta.
      expect(await conferirVersao(async () => 'b:0', () => 'a:9', 0)).toBe(true)
    })
  })
})
