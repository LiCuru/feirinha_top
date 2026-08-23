<template>
  <!--
    A situação da mensalidade de QUEM VENDE (D35) — a mesma caixa no
    onboarding (pessoa) e nos dados do grupo. Quatro estados: nenhuma / ativa /
    cortesia / vencida. Como se paga: Pix manual para a chave da plataforma e
    um operador registra. Com a cobrança desligada (piloto), a caixa diz que é
    grátis e mostra o que valerá depois.
  -->
  <div class="ass-caixa" :class="'ass-' + dto.situacao" data-testid="assinatura-situacao">
    <div class="ass-cabeca">
      <span class="ass-titulo">{{ titulo }}</span>
      <n-tag size="small" round :type="tagType">{{ tagTexto }}</n-tag>
    </div>

    <p v-if="!dto.cobranca_ativa" class="ass-linha">
      Durante o piloto, vender é <strong>gratuito</strong>. Quando a cobrança
      começar (avisada com 3 meses de antecedência), o plano {{ alvoGrupo ? 'deste grupo' : 'seu' }} será
      <strong>{{ planoSugeridoRotulo }}</strong> — {{ formatBRL(dto.valor_sugerido_centavos) }}/mês<span v-if="alvoGrupo && dto.membros != null"> ({{ dto.membros }} {{ dto.membros === 1 ? 'membro' : 'membros' }} hoje)</span>.
    </p>

    <template v-else>
      <p v-if="dto.situacao === 'ativa'" class="ass-linha">
        Plano <strong>{{ dto.plano_rotulo }}</strong>, pago até
        <strong>{{ formatData(dto.valido_ate) }}</strong>
        <span class="ass-sub">({{ dto.dias_restantes }} {{ dto.dias_restantes === 1 ? 'dia' : 'dias' }})</span>.
      </p>
      <p v-else-if="dto.situacao === 'cortesia'" class="ass-linha">
        Cortesia até <strong>{{ formatData(dto.valido_ate) }}</strong> — {{ alvoGrupo ? 'o grupo' : 'você' }} vende sem pagar até lá.
      </p>
      <p v-else-if="dto.situacao === 'vencida'" class="ass-linha ass-aviso">
        A assinatura venceu em <strong>{{ formatData(dto.valido_ate) }}</strong>. Os anúncios no ar
        continuam; para publicar novos, renove.
      </p>
      <p v-else class="ass-linha ass-aviso">
        {{ alvoGrupo ? 'Este grupo ainda não tem' : 'Você ainda não tem' }} assinatura — é uma mensalidade fixa,
        sem comissão por venda.
      </p>

      <div v-if="dto.situacao !== 'cortesia'" class="ass-pagar">
        <div>
          <strong>{{ planoSugeridoRotulo }}</strong> — {{ formatBRL(dto.valor_sugerido_centavos) }}/mês
          <span v-if="alvoGrupo && dto.membros != null" class="ass-sub">· {{ dto.membros }} {{ dto.membros === 1 ? 'membro' : 'membros' }} hoje</span>
        </div>
        <div v-if="dto.pix.chave" class="ass-pix">
          Pague no Pix <code>{{ dto.pix.chave }}</code><span v-if="dto.pix.nome"> ({{ dto.pix.nome }})</span>
          <n-button size="tiny" quaternary @click="copiarPix">copiar</n-button>
          <span class="ass-sub">e mande o comprovante para a plataforma — a gente registra e avisa aqui.</span>
        </div>
        <div v-else class="ass-sub">A chave Pix da plataforma ainda não foi configurada — fale com a coordenação.</div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useMessage } from 'naive-ui'
import { copyText } from '../utils/clipboard'

export interface AssinaturaResumo {
  situacao: 'ativa' | 'cortesia' | 'vencida' | 'nenhuma'
  plano: string | null
  plano_rotulo: string | null
  tipo: 'paga' | 'cortesia' | null
  valido_ate: string | null
  dias_restantes: number | null
  valor_centavos: number | null
  cobranca_ativa: boolean
  pix: { chave: string | null; nome: string | null }
  plano_sugerido: string
  valor_sugerido_centavos: number
  membros?: number | null
}

const PLANO_ROTULO: Record<string, string> = {
  individual: 'Vendedor sozinho (artesão, produtor)',
  grupo_ate_10: 'Grupo até 10 pessoas',
  grupo_ate_25: 'Grupo até 25 pessoas',
  grupo_acima: 'Grupo com mais de 25',
}

const props = defineProps<{ dto: AssinaturaResumo; alvoGrupo?: boolean }>()
const message = useMessage()

const titulo = computed(() => (props.alvoGrupo ? 'Assinatura do grupo' : 'Sua assinatura'))
const planoSugeridoRotulo = computed(() => PLANO_ROTULO[props.dto.plano_sugerido] ?? props.dto.plano_sugerido)
const tagType = computed(() => {
  if (!props.dto.cobranca_ativa) return 'info'
  return props.dto.situacao === 'ativa' ? 'success' : props.dto.situacao === 'cortesia' ? 'info' : props.dto.situacao === 'vencida' ? 'error' : 'warning'
})
const tagTexto = computed(() => {
  if (!props.dto.cobranca_ativa) return 'grátis no piloto'
  return { ativa: 'ativa', cortesia: 'cortesia', vencida: 'vencida', nenhuma: 'sem assinatura' }[props.dto.situacao]
})

function formatBRL(c: number | null | undefined) {
  return ((c ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function formatData(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString('pt-BR') : '—'
}
async function copiarPix() {
  if (!props.dto.pix.chave) return
  await copyText(props.dto.pix.chave)
  message.success('Chave Pix copiada')
}
</script>

<style scoped>
.ass-caixa { border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 8px; padding: 10px 12px; margin: 8px 0; color: #ddd; background: rgba(255, 255, 255, 0.04); font-size: 0.88rem; display: flex; flex-direction: column; gap: 6px; }
.ass-vencida { border-color: #d03050; background: rgba(208, 48, 80, 0.1); }
.ass-nenhuma { border-color: #f0a020; background: rgba(240, 160, 32, 0.1); }
.ass-cabeca { display: flex; align-items: center; gap: 8px; }
.ass-titulo { font-weight: 600; }
.ass-linha { margin: 0; line-height: 1.4; }
.ass-aviso { color: #f5b350; }
.ass-sub { color: #999; font-size: 0.8rem; }
.ass-pagar { display: flex; flex-direction: column; gap: 4px; padding-top: 4px; border-top: 1px dashed rgba(255, 255, 255, 0.15); }
.ass-pix code { font-size: 0.85em; word-break: break-all; }
</style>
