import { ref, type ComputedRef, type Ref } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from './api'

/**
 * A grupo's working-hours pair — 'horário dos pedidos' (the weekly window,
 * weekdays + hours, in which the grupo's listings show in the feirinha; null =
 * always visible) and 'horário das entregas' (informational) — in the shape
 * `PerfilHeader`'s `comHorarios` block consumes.
 *
 * Same reasoning as useGrupoContatos: the settings view (AtualizarGrupo) and
 * "Nosso perfil" (GrupoPerfil) show the same header for the same grupo, so the
 * state, the getGrupo projection and the save handler live here once.
 */

/** `dias`: 0 = domingo … 6 = sábado; null = every day. */
export interface JanelaHorario { inicio: string | null; fim: string | null; dias: number[] | null }

export function parseJanela(inicio?: string | null, fim?: string | null, diasCsv?: string | null): JanelaHorario | null {
    const dias = diasCsv
        ? diasCsv.split(',').map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        : null
    const temHoras = !!(inicio && fim)
    if (!temHoras && !dias?.length) return null
    return { inicio: temHoras ? inicio! : null, fim: temHoras ? fim! : null, dias: dias?.length ? dias : null }
}

export function useGrupoHorarios(grupoId: Ref<string> | ComputedRef<string>) {
    const message = useMessage()

    const horarioPedidos = ref<JanelaHorario | null>(null)
    const horarioEntregas = ref<JanelaHorario | null>(null)
    const salvando = ref(false)

    /** Feed the getGrupo payload here — the fields ride on `/auth/grupos/:id`. */
    function aplicarDoGrupo(data: {
        horario_pedidos_inicio?: string | null
        horario_pedidos_fim?: string | null
        horario_pedidos_dias?: string | null
        horario_entregas_inicio?: string | null
        horario_entregas_fim?: string | null
        horario_entregas_dias?: string | null
    }) {
        horarioPedidos.value = parseJanela(data.horario_pedidos_inicio, data.horario_pedidos_fim, data.horario_pedidos_dias)
        horarioEntregas.value = parseJanela(data.horario_entregas_inicio, data.horario_entregas_fim, data.horario_entregas_dias)
    }

    /** PerfilHeader's `salvar-horario` handler. All-null payload clears the window. */
    async function salvarHorario({ tipo, inicio, fim, dias }: { tipo: 'pedidos' | 'entregas'; inicio: string | null; fim: string | null; dias: number[] | null }) {
        salvando.value = true
        try {
            const body = tipo === 'pedidos'
                ? { horario_pedidos_inicio: inicio, horario_pedidos_fim: fim, horario_pedidos_dias: dias }
                : { horario_entregas_inicio: inicio, horario_entregas_fim: fim, horario_entregas_dias: dias }
            const res = await api.put(`/auth/grupos/${grupoId.value}/horarios`, body)
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar horário'); return }
            aplicarDoGrupo(data)
            message.success(inicio || dias ? 'Horário atualizado' : 'Horário removido')
        } catch {
            message.error('Erro de conexão')
        } finally {
            salvando.value = false
        }
    }

    return { horarioPedidos, horarioEntregas, salvando, aplicarDoGrupo, salvarHorario }
}
