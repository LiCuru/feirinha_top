// Mensalidade (D93): a que período pertence cada comprovante.
//
// O confirmado aponta para o período que ele pagou (`mensalidade_id`). O
// recusado não liberou mês nenhum, então não aponta para nada: ele pertence
// ao período que a pessoa estava TENTANDO pagar — o primeiro período pago
// registrado depois do envio dele. Enquanto esse pagamento não acontece, o
// recusado (e o que ainda aguarda conferência) fica sem período.
//
// Puro (sem Vue, sem rede).

export interface ComprovanteRef {
  id: string
  status: 'pendente' | 'confirmado' | 'recusado'
  enviado_em: string
  mensalidade_id?: string | null
}
export interface PeriodoRef {
  id: string
  tipo: 'teste' | 'paga' | 'cortesia'
  created_at?: string | null
  valido_ate?: string | null
}

export function periodoDoComprovante(c: ComprovanteRef, periodos: PeriodoRef[]): string | null {
  if (c.mensalidade_id) return c.mensalidade_id
  if (c.status !== 'recusado') return null
  const enviado = new Date(c.enviado_em).getTime()
  const depois = periodos
    .filter((p) => p.tipo === 'paga' && p.created_at && new Date(p.created_at).getTime() >= enviado)
    .sort((a, b) => new Date(a.created_at!).getTime() - new Date(b.created_at!).getTime())
  return depois[0]?.id ?? null
}

/** Os comprovantes de um período, do mais novo ao mais antigo (o confirmado costuma ser o primeiro). */
export function comprovantesDoPeriodo<T extends ComprovanteRef>(periodoId: string, comprovantes: T[], periodos: PeriodoRef[]): T[] {
  return comprovantes
    .filter((c) => periodoDoComprovante(c, periodos) === periodoId)
    .sort((a, b) => new Date(b.enviado_em).getTime() - new Date(a.enviado_em).getTime())
}

/** Os que ainda não pertencem a período nenhum: aguardando conferência, ou recusados sem pagamento depois. */
export function comprovantesSemPeriodo<T extends ComprovanteRef>(comprovantes: T[], periodos: PeriodoRef[]): T[] {
  return comprovantes.filter((c) => periodoDoComprovante(c, periodos) === null)
}

/**
 * O período que os comprovantes ainda sem período estão tentando pagar: o mês
 * seguinte ao último período do cliente. É só para rotular o dropdown "não
 * pago" — o período de verdade nasce quando a operadora confirma, e aí começa
 * no maior entre o fim do último e o dia da confirmação.
 */
export function periodoNaoPago(periodos: PeriodoRef[]): { de: string; ate: string } | null {
  const fins = periodos.map((p) => (p.valido_ate ? new Date(p.valido_ate).getTime() : NaN)).filter((t) => !Number.isNaN(t))
  if (!fins.length) return null
  const de = new Date(Math.max(...fins))
  const ate = new Date(de)
  ate.setMonth(ate.getMonth() + 1)
  return { de: de.toISOString(), ate: ate.toISOString() }
}
