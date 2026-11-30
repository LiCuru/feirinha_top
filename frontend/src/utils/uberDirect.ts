/** Estados de uma entrega do Uber Direct, em português (2026-11-29). */
const ROTULOS: Record<string, string> = {
  pedindo: 'pedindo o entregador',
  pending: 'procurando entregador',
  pickup: 'entregador a caminho de quem vende',
  pickup_complete: 'pedido com o entregador',
  dropoff: 'entregador a caminho de quem comprou',
  delivered: 'entregue',
  canceled: 'cancelada',
  returned: 'devolvida a quem vende',
}

export function rotuloStatusUber(status: string | null | undefined): string {
  return ROTULOS[status ?? ''] ?? 'em andamento'
}
