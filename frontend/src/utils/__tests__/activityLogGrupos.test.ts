import { describe, it, expect } from 'vitest'
import { agruparActivityLogs, type ActivityLogEntrada } from '../activityLogGrupos'

// Painel de Segurança → User Activity Log. Até 2026-11-28 a sessão era
// descartada neste agrupamento, e a coluna "Sessão" ficava vazia.
const linha = (extra: Partial<ActivityLogEntrada>): ActivityLogEntrada => ({
  id: 'l1', timestamp: '2026-11-28T10:15:02.000Z', timestamp_date: '28/11/2026', timestamp_time: '07:15:02',
  usuarioId: 'u1', email: 'ana@example.com', deviceDetailId: 'd1', sessaoId: 's1', ipAddress: '10.0.0.1',
  httpMethod: 'GET', endpoint: '/auth/produtos', statusCode: 200, tableName: null, tableId: null, ...extra,
})

describe('agruparActivityLogs', () => {
  it('a sessão de cada requisição chega à linha da tabela', () => {
    const [g] = agruparActivityLogs([linha({})])
    expect(g.sessaoId).toBe('s1')
  })

  it('linhas da mesma requisição (uma por tabela tocada) viram uma só, com as tabelas em lista', () => {
    const grupos = agruparActivityLogs([
      linha({ id: 'a', tableName: 'compra', tableId: 'c1' }),
      linha({ id: 'b', timestamp: '2026-11-28T10:15:03.000Z', tableName: 'compra_item', tableId: 'i1' }),
      linha({ id: 'c', timestamp: '2026-11-28T10:15:03.000Z', tableName: 'compra', tableId: 'c1' }),
    ])
    expect(grupos).toHaveLength(1)
    expect(grupos[0].sessaoId).toBe('s1')
    expect(grupos[0].tables).toEqual([{ tableName: 'compra', tableId: 'c1' }, { tableName: 'compra_item', tableId: 'i1' }])
  })

  it('a mesma pessoa em duas sessões, no mesmo minuto, são duas linhas', () => {
    const grupos = agruparActivityLogs([linha({ id: 'a' }), linha({ id: 'b', sessaoId: 's2', deviceDetailId: 'd2' })])
    expect(grupos.map((g) => g.sessaoId)).toEqual(['s1', 's2'])
  })

  it('a porta de origem do IPv4 chega à linha; sem porta, fica nula', () => {
    expect(agruparActivityLogs([linha({ portaOrigem: 51432 })])[0].portaOrigem).toBe(51432)
    expect(agruparActivityLogs([linha({})])[0].portaOrigem).toBeNull()
  })

  it('linha sem sessão (login, ou histórico antigo) continua sem sessão', () => {
    const [g] = agruparActivityLogs([linha({ sessaoId: null, endpoint: '/auth/login', httpMethod: 'POST' })])
    expect(g.sessaoId).toBeNull()
  })
})
