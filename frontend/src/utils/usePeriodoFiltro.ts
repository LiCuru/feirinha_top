import { ref, type Ref } from 'vue'
import { inicioDoDia } from './dia'

/**
 * Filtro de período das listas de pedidos (Compras feitas, Vendas feitas,
 * histórico de entregas): atalhos de 7 e 30 dias, "Tudo", e dois seletores de
 * data. Saiu de Mercado.vue em 2026-11-13: eram três cópias iguais do mesmo
 * bloco, cada uma com seus nomes.
 *
 * Abre nos últimos 7 dias (hoje conta como o 7º), como todo filtro de período
 * do app. `from` e `to` são a meia-noite local do primeiro e do último dia;
 * null nos dois = "Tudo".
 *
 * `tocado()` vira true no primeiro gesto da pessoa sobre o período. Enquanto
 * é false, a tela pode trocar sozinha para "Tudo" quando o período padrão
 * viria vazio; depois disso, não mexe mais no que a pessoa escolheu. Quem
 * troca sozinho escreve direto em `preset`, `from` e `to`, sem marcar tocado.
 */
export type PeriodoPreset = '7' | '30' | 'all' | 'custom'

export interface PeriodoFiltro {
  preset: Ref<PeriodoPreset>
  from: Ref<number | null>
  to: Ref<number | null>
  /** Atalho tocado: 7 dias, 30 dias ou tudo. */
  aplicar: (p: 7 | 30 | 'all') => void
  /** Um dos seletores de data mudou. */
  aoMudarData: () => void
  tocado: () => boolean
}

/** Meia-noite local de hoje e de `dias - 1` dias atrás. */
function janelaDeDias(dias: number): { inicio: number; fim: number } {
  const fim = new Date(); fim.setHours(0, 0, 0, 0)
  const inicio = new Date(); inicio.setHours(0, 0, 0, 0); inicio.setDate(inicio.getDate() - (dias - 1))
  return { inicio: inicio.getTime(), fim: fim.getTime() }
}

export function usePeriodoFiltro(): PeriodoFiltro {
  const padrao = janelaDeDias(7)
  const preset = ref<PeriodoPreset>('7')
  const from = ref<number | null>(padrao.inicio)
  const to = ref<number | null>(padrao.fim)
  let foiTocado = false

  function aplicar(p: 7 | 30 | 'all') {
    foiTocado = true
    if (p === 'all') {
      preset.value = 'all'
      from.value = null
      to.value = null
    } else {
      preset.value = String(p) as PeriodoPreset
      const j = janelaDeDias(p)
      from.value = j.inicio
      to.value = j.fim
    }
  }
  function aoMudarData() {
    foiTocado = true
    from.value = inicioDoDia(from.value)
    to.value = inicioDoDia(to.value)
    preset.value = (from.value || to.value) ? 'custom' : 'all'
  }
  return { preset, from, to, aplicar, aoMudarData, tocado: () => foiTocado }
}
