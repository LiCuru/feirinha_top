import { describe, it, expect } from 'vitest'
import { isValidCnpj, isValidIE, derivarPerfil, mascararCnpjInput, formatarCnpj } from '../documentosFiscais'

// Espelho dos validadores do servidor (API/src/services/fiscal/documentos.ts):
// o form aponta o erro antes do PUT; o servidor valida de novo.

describe('documentosFiscais', () => {
    it('isValidCnpj: DV módulo 11, rejeita sequências iguais', () => {
        expect(isValidCnpj('11.222.333/0001-81')).toBe(true)
        expect(isValidCnpj('11222333000181')).toBe(true)
        expect(isValidCnpj('11222333000182')).toBe(false)
        expect(isValidCnpj('11111111111111')).toBe(false)
        expect(isValidCnpj('123')).toBe(false)
    })
    it('isValidIE: PR com DV; outras UFs só comprimento', () => {
        expect(isValidIE('PR', '123.45678-50')).toBe(true)
        expect(isValidIE('PR', '1234567851')).toBe(false)
        expect(isValidIE('SP', '123456789')).toBe(true)
        expect(isValidIE('SP', '12')).toBe(false)
        expect(isValidIE('XX', '123456789')).toBe(false)
    })
    it('derivarPerfil: os 4 perfis', () => {
        expect(derivarPerfil({})).toBe('nao_contribuinte')
        expect(derivarPerfil({ cnpj: '11222333000181', mei: true })).toBe('mei_dispensado_pf')
        expect(derivarPerfil({ cnpj: '11222333000181', mei: false })).toBe('obrigado_sempre')
        expect(derivarPerfil({ inscricaoEstadual: '1234567850' })).toBe('produtor_ie')
        expect(derivarPerfil({ cnpj: '11222333000181', inscricaoEstadual: '1234567850' })).toBe('obrigado_sempre')
    })
    it('máscara progressiva e formatação', () => {
        expect(mascararCnpjInput('112')).toBe('11.2')
        expect(mascararCnpjInput('11222333000181999')).toBe('11.222.333/0001-81')
        expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81')
    })
})
