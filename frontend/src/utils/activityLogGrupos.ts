/**
 * Painel de Segurança → "User Activity Log".
 *
 * O servidor devolve uma linha por TABELA tocada em cada requisição. A tela
 * mostra uma linha por requisição: linhas com a mesma pessoa, sessão, método,
 * endpoint, status e minuto viram uma só, e as tabelas viram uma lista.
 *
 * A sessão precisa atravessar este agrupamento: até 2026-11-28 ela era
 * descartada aqui, e a coluna "Sessão" mostrava "—" em toda linha, embora o
 * servidor gravasse e devolvesse o campo.
 */
export interface ActivityLogEntrada {
  id: string
  timestamp: string
  timestamp_date?: string
  timestamp_time?: string
  usuarioId: string
  email: string | null
  deviceDetailId: string | null
  /** Sessão que fez a requisição; null no histórico anterior a 2026-11-03 e no login. */
  sessaoId?: string | null
  ipAddress: string | null
  /** Porta de origem do IPv4 (CGNAT); null em IPv6 ou quando o proxy não informa. */
  portaOrigem?: number | null
  httpMethod: string | null
  endpoint: string | null
  statusCode: number | null
  tableName: string | null
  tableId: string | null
}

export interface ActivityLogRow {
  _groupKey: string
  id: string
  timestamp: string
  _date: string
  _time: string
  timestamp_date: string
  timestamp_time: string
  usuarioId: string
  email: string | null
  deviceDetailId: string | null
  sessaoId: string | null
  ipAddress: string | null
  portaOrigem: number | null
  httpMethod: string | null
  endpoint: string | null
  statusCode: number | null
  tables: { tableName: string; tableId: string | null }[]
  tableName: string | null
}

export function agruparActivityLogs(linhas: ActivityLogEntrada[]): ActivityLogRow[] {
  const grupos = new Map<string, ActivityLogRow>()
  for (const r of linhas) {
    // Até o minuto: linhas da mesma requisição, a 1 ou 2 s uma da outra, se juntam.
    const minuto = (r.timestamp ?? '').slice(0, 16)
    // A sessão entra na chave: a mesma pessoa em dois aparelhos, no mesmo
    // minuto, são duas linhas, cada uma com a sua sessão.
    const chave = `${r.usuarioId}|${r.sessaoId ?? ''}|${r.httpMethod}|${r.endpoint}|${r.statusCode}|${minuto}`

    let g = grupos.get(chave)
    if (!g) {
      g = {
        _groupKey: chave,
        id: r.id,
        timestamp: r.timestamp,
        _date: r.timestamp_date ?? '',
        _time: r.timestamp_time ?? '',
        timestamp_date: r.timestamp_date ?? '',
        timestamp_time: r.timestamp_time ?? '',
        usuarioId: r.usuarioId,
        email: r.email,
        deviceDetailId: r.deviceDetailId,
        sessaoId: r.sessaoId ?? null,
        ipAddress: r.ipAddress,
        portaOrigem: r.portaOrigem ?? null,
        httpMethod: r.httpMethod,
        endpoint: r.endpoint,
        statusCode: r.statusCode,
        tables: [],
        tableName: r.tableName,
      }
      grupos.set(chave, g)
    }
    // Campos que podem faltar numa linha e vir em outra do mesmo grupo.
    if (!g.deviceDetailId && r.deviceDetailId) g.deviceDetailId = r.deviceDetailId
    if (!g.ipAddress && r.ipAddress) g.ipAddress = r.ipAddress
    if (g.portaOrigem == null && r.portaOrigem != null) g.portaOrigem = r.portaOrigem
    if (r.tableName && !g.tables.some((t) => t.tableName === r.tableName && t.tableId === r.tableId)) {
      g.tables.push({ tableName: r.tableName, tableId: r.tableId })
    }
  }
  return [...grupos.values()]
}
