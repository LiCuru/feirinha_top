/**
 * Recursos ligados no servidor (2026-11-28) — par de
 * API/src/services/marketplace/recursos.ts.
 *
 * Hoje só um: a COMPRA EM NOME DO GRUPO, desligada para o lançamento. O app
 * pergunta uma vez ao servidor (`GET /recursos`, público) e esconde o que
 * estiver desligado. Enquanto a resposta não chega — ou se ela falhar — vale
 * "desligado": é o estado do lançamento, e o servidor recusa de qualquer jeito.
 */
import { ref } from 'vue'
import { api } from './api'

/** A compra em nome do grupo está ligada neste servidor? */
export const compraPorGrupo = ref(false)

let pedido: Promise<void> | null = null
/** Busca os recursos uma vez por abertura do app (chamadas seguintes reaproveitam). */
export function carregarRecursos(): Promise<void> {
  pedido ??= (async () => {
    try {
      const r = await api.get('/recursos')
      if (!r.ok) { pedido = null; return }
      const d = await r.json()
      compraPorGrupo.value = d?.compra_por_grupo === true
    } catch { pedido = null /* tenta de novo na próxima tela */ }
  })()
  return pedido
}
/** Para os testes. */
export function reiniciarRecursos() { pedido = null; compraPorGrupo.value = false }
