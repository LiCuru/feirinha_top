import { describe, it, expect } from 'vitest'
import { aplicarMascara, formatarNumero } from '../mascaraDecimal'

describe('mascaraDecimal', () => {
  it('preenche pela direita com vírgula e duas casas', () => {
    expect(aplicarMascara('1')).toEqual({ display: '0,01', valor: 0.01 })
    expect(aplicarMascara('12')).toEqual({ display: '0,12', valor: 0.12 })
    expect(aplicarMascara('125')).toEqual({ display: '1,25', valor: 1.25 })
    expect(aplicarMascara('1250')).toEqual({ display: '12,50', valor: 12.5 })
    expect(aplicarMascara('123456')).toEqual({ display: '1234,56', valor: 1234.56 })
  })
  it('vazio → null; ignora não-dígitos e zeros à esquerda', () => {
    expect(aplicarMascara('')).toEqual({ display: '', valor: null })
    expect(aplicarMascara('R$ 12,50')).toEqual({ display: '12,50', valor: 12.5 })
    expect(aplicarMascara('0,0')).toEqual({ display: '0,00', valor: 0 })
    expect(aplicarMascara('12,5a')).toEqual({ display: '1,25', valor: 1.25 })
  })
  it('backspace na máscara tira o último dígito', () => {
    expect(aplicarMascara('12,5').display).toBe('1,25')
  })
  it('formata número de fora (abrir edição)', () => {
    expect(formatarNumero(3)).toBe('3,00')
    expect(formatarNumero(0.5)).toBe('0,50')
    expect(formatarNumero(19.99)).toBe('19,99')
    expect(formatarNumero(null)).toBe('')
  })
})
