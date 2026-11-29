import { describe, it, expect } from 'vitest'
import { linhasDoMotivo, temDetalheDoMotivo } from '../motivoBloqueio'

// D110 (2026-11-28): todo bloqueio guarda por que aconteceu; o painel mostra.
describe('linhasDoMotivo', () => {
  it('bloqueio com detalhe: a frase, a regra, quem decidiu, os números e as provas', () => {
    const linha = {
      reason: '5 senhas ou códigos errados em 15 minutos vindos de navegadores desconhecidos (limite: 5), de 2 endereço(s).',
      motivo: {
        regra: 'senhas_erradas', decidido_por: 'sistema',
        numeros: { tentativas: 5, limite: 5, janela_minutos: 15, ips_distintos: 2, ips: ['198.51.100.7', '203.0.113.9'], aparelho_confiavel: false },
        provas: { login_attempt_ids: ['t1', 't2'] },
      },
    }
    expect(temDetalheDoMotivo(linha)).toBe(true)
    const blocos = linhasDoMotivo(linha)
    expect(blocos.map((b) => b.titulo)).toEqual(['O que aconteceu', 'Regra e decisão', 'O que foi contado', 'Registros que serviram de base'])
    expect(blocos[0].linhas[0]).toContain('5 senhas')
    expect(blocos[1].linhas).toEqual(['Regra: Senhas erradas vindas de navegadores desconhecidos', 'Quem decidiu: o sistema, sozinho'])
    expect(blocos[2].linhas).toContain('Tentativas contadas: 5')
    expect(blocos[2].linhas).toContain('Endereços IP: 198.51.100.7, 203.0.113.9')
    expect(blocos[2].linhas).toContain('Aparelho confiável: não')
    expect(blocos[3].linhas).toEqual(['Tentativas de login: t1, t2'])
  })

  it('decisão de uma pessoa aparece como tal', () => {
    const blocos = linhasDoMotivo({ reason: 'Conta bloqueada: suspeita de golpe', motivo: { regra: 'decisao_manual', decidido_por: 'pessoa', numeros: {}, provas: {} } })
    expect(blocos[1].linhas[1]).toBe('Quem decidiu: uma pessoa da administração')
    expect(blocos).toHaveLength(2)
  })

  it('bloqueio antigo, sem detalhe: diz que não era gravado em vez de inventar', () => {
    expect(temDetalheDoMotivo({ reason: 'too_many_failed_attempts' })).toBe(false)
    const blocos = linhasDoMotivo({ reason: null })
    expect(blocos[0].linhas).toEqual(['Motivo não registrado.'])
    expect(blocos[1].linhas[0]).toContain('anterior a 28/11/2026')
  })
})
