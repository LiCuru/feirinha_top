import { describe, it, expect } from 'vitest'
import { formatarArroba, arrobaPronto, arrobaDeLinkOuTexto } from '../arroba'

// 2026-12-19 (pedido dela): o campo de convidar um grupo formata o @ igual ao
// campo de criar um grupo.
describe('arroba — o @ corrigido enquanto se digita', () => {
    it('minúsculas, sem acento, espaço vira hífen, o resto sai', () => {
        expect(formatarArroba('Feirinha da Esquina')).toBe('feirinha-da-esquina')
        expect(formatarArroba('@Área_Gourmet!')).toBe('area-gourmet')
        expect(formatarArroba('a..b  c')).toBe('a-b-c')
        expect(formatarArroba('--x')).toBe('x')
    })
    it('o hífen do fim fica enquanto se digita e sai ao enviar', () => {
        expect(formatarArroba('feirinha ')).toBe('feirinha-')
        expect(arrobaPronto('feirinha-')).toBe('feirinha')
    })
    it('de um link colado fica só o @', () => {
        expect(arrobaDeLinkOuTexto('https://exemplo.trycloudflare.com/g/feirinha-top')).toBe('feirinha-top')
        expect(arrobaDeLinkOuTexto('https://x.com/g/Feirinha-Top/produtos?aba=1#topo')).toBe('feirinha-top')
        expect(arrobaDeLinkOuTexto('/g/%C3%A1rea-gourmet')).toBe('area-gourmet')
    })
    it('sem link, é o mesmo que digitar', () => {
        expect(arrobaDeLinkOuTexto('@Feirinha Top')).toBe('feirinha-top')
        expect(arrobaDeLinkOuTexto('')).toBe('')
    })
})
