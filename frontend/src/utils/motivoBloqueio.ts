/**
 * Painel de Segurança: o porquê de um bloqueio, como o servidor grava desde
 * 2026-11-28 (D110) — a frase (`reason`) e o detalhe (`motivo`: a regra, quem
 * decidiu, os números do momento e os registros que serviram de base).
 * Bloqueios anteriores não têm `motivo`, e alguns nem `reason`.
 */
export interface MotivoDoBloqueio {
  regra: string | null
  decidido_por: string | null
  numeros: Record<string, unknown>
  provas: Record<string, unknown>
}
export interface LinhaComMotivo { reason?: string | null; motivo?: MotivoDoBloqueio | null }

const REGRA: Record<string, string> = {
  senhas_erradas: 'Senhas erradas vindas de navegadores desconhecidos',
  senhas_erradas_no_aparelho_conhecido: 'Senhas erradas vindas de um navegador conhecido',
  deteccao_de_ameaca: 'Detecção de ameaças',
  troca_rapida_de_ip: 'Troca rápida de IP na mesma sessão',
  decisao_manual: 'Decisão de uma pessoa da administração',
}
const ROTULO: Record<string, string> = {
  tentativas: 'Tentativas contadas', limite: 'Limite da regra', janela_minutos: 'Janela (minutos)',
  duracao_minutos: 'Duração do bloqueio (minutos)', duracao_horas: 'Duração do bloqueio (horas)',
  ips_distintos: 'Endereços IP distintos', ips: 'Endereços IP', faixas_de_rede: 'Faixas de rede',
  aparelhos_distintos: 'Aparelhos distintos', motivos_das_falhas: 'Motivos das falhas',
  primeira_tentativa: 'Primeira tentativa', ultima_tentativa: 'Última tentativa', ip_da_ultima: 'IP da última tentativa',
  ameaca: 'Tipo de ameaça', risco: 'Risco (0 a 10)', ip: 'IP',
  codigo: 'Código da regra', trocas_na_sessao: 'Trocas de IP na sessão', ip_anterior: 'IP anterior', ip_novo: 'IP novo',
  aparelho_confiavel: 'Aparelho confiável', tipo_de_aparelho: 'Tipo de aparelho',
  contas_no_identificador_90_dias: 'Contas que usaram o identificador (90 dias)',
  confirmou_identificador_compartilhado: 'Confirmou barrar todas as contas',
  confiancas_revogadas: 'Confianças revogadas', confianca_revogada: 'Confiança revogada',
  outras_contas_no_identificador: 'Outras contas no identificador', indeterminado: 'Tempo indeterminado',
  login_attempt_ids: 'Tentativas de login', login_attempt_id: 'Tentativa de login',
  suspicious_activity_log_id: 'Registro de atividade suspeita', sessao_id: 'Sessão',
  two_factor_attempt_id: 'Tentativa de verificação em duas etapas', aparelho_conhecido_id: 'Navegador conhecido',
}

function valor(v: unknown): string {
  if (v === true) return 'sim'
  if (v === false) return 'não'
  if (Array.isArray(v)) return v.length ? v.map(valor).join(', ') : '—'
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? v : d.toLocaleString('pt-BR')
  }
  return v == null ? '—' : String(v)
}
const pares = (o: Record<string, unknown> | undefined) =>
  Object.entries(o ?? {}).map(([k, v]) => `${ROTULO[k] ?? k}: ${valor(v)}`)

/** Tem detalhe gravado (bloqueio de 28/11/2026 em diante)? */
export const temDetalheDoMotivo = (l: LinhaComMotivo): boolean => !!l.motivo

/** As linhas da janela "Por que foi bloqueado", de cima para baixo. */
export function linhasDoMotivo(l: LinhaComMotivo): { titulo: string; linhas: string[] }[] {
  const m = l.motivo
  const blocos: { titulo: string; linhas: string[] }[] = [
    { titulo: 'O que aconteceu', linhas: [l.reason || 'Motivo não registrado.'] },
  ]
  if (!m) {
    blocos.push({ titulo: 'Detalhe', linhas: ['Bloqueio anterior a 28/11/2026: os números e as provas não eram gravados.'] })
    return blocos
  }
  blocos.push({
    titulo: 'Regra e decisão',
    linhas: [
      `Regra: ${m.regra ? (REGRA[m.regra] ?? m.regra) : '—'}`,
      `Quem decidiu: ${m.decidido_por === 'pessoa' ? 'uma pessoa da administração' : m.decidido_por === 'sistema' ? 'o sistema, sozinho' : '—'}`,
    ],
  })
  const numeros = pares(m.numeros)
  if (numeros.length) blocos.push({ titulo: 'O que foi contado', linhas: numeros })
  const provas = pares(m.provas)
  if (provas.length) blocos.push({ titulo: 'Registros que serviram de base', linhas: provas })
  return blocos
}
