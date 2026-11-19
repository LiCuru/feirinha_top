<template>
  <!--
    Aviso de mensalidade pendente (D93, 2026-11-18) — abre ao entrar em Minhas
    Vendas / Nossas Vendas quando a mensalidade está vencida (na tolerância) ou
    suspensa e não há comprovante aguardando conferência. Sob a lente do grupo
    só aparece para quem administra o grupo (os demais não pagam por ele: a
    API responde 403 e o aviso fica calado). Fechar não muda nada; o botão
    leva a Configurações → Mensalidade, onde se paga.
  -->
  <n-modal
    v-model:show="aberto"
    preset="card"
    :mask-closable="false"
    :title="suspensa ? 'Mensalidade vencida: anúncios fora da vitrine' : 'Mensalidade vencida'"
    style="width: 92vw; max-width: 440px;"
    data-test="mensalidade-aviso"
  >
    <p class="aviso-texto" data-test="mensalidade-aviso-texto">
      <template v-if="suspensa">
        A mensalidade {{ grupoId ? 'do grupo' : '' }} venceu em <strong>{{ formatData(dto?.valido_ate) }}</strong> e o prazo de tolerância acabou.
        Os anúncios estão fora da vitrine e não entram pedidos novos. Os pedidos abaixo, os repasses e os seus dados seguem normais.
      </template>
      <template v-else>
        A mensalidade {{ grupoId ? 'do grupo' : '' }} venceu em <strong>{{ formatData(dto?.valido_ate) }}</strong>.
        Nada muda até <strong>{{ formatData(dto?.tolerancia_ate) }}</strong>; depois disso os anúncios saem da vitrine até o pagamento.
      </template>
    </p>
    <p v-if="dto?.pagamento?.valor_centavos" class="aviso-texto">
      Valor: <strong>{{ formatBRL(dto.pagamento.valor_centavos) }}</strong> por mês, pago por Pix com o comprovante anexado.
    </p>
    <div class="aviso-acoes">
      <n-button type="info" ghost class="aviso-cta" data-test="mensalidade-aviso-pagar" @click="pagar">Pagar agora</n-button>
      <n-button quaternary data-test="mensalidade-aviso-depois" @click="aberto = false">Agora não</n-button>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NModal } from 'naive-ui'
import { api } from '../utils/api'
import type { MensalidadeResumo } from './MensalidadeCaixa.vue'

/** `grupoId`: a lente do grupo; ausente, a mensalidade da própria pessoa. */
const props = defineProps<{ grupoId?: string | null }>()
const router = useRouter()

const dto = ref<MensalidadeResumo | null>(null)
const aberto = ref(false)
const suspensa = computed(() => dto.value?.situacao === 'suspensa')

async function conferir() {
  aberto.value = false
  try {
    const r = await api.get(`/auth/mensalidade${props.grupoId ? `?grupo_id=${props.grupoId}` : ''}`)
    if (!r.ok) return
    const d: MensalidadeResumo = await r.json()
    dto.value = d
    aberto.value = (d.situacao === 'vencida' || d.situacao === 'suspensa') && !d.comprovante_pendente
  } catch { /* sem rede: sem aviso */ }
}
onMounted(conferir)
watch(() => props.grupoId, conferir)

function pagar() {
  aberto.value = false
  // `mensalidade=1`: a caixa da mensalidade rola até ela mesma ao carregar.
  if (props.grupoId) router.push({ name: 'atualizar-grupo', params: { grupoId: props.grupoId }, query: { mensalidade: '1' } })
  else router.push({ name: 'perfil', query: { mensalidade: '1' } })
}
function formatBRL(c: number) {
  return (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function formatData(iso: string | null | undefined) {
  return iso ? new Date(iso).toLocaleDateString('pt-BR') : ''
}
</script>

<style scoped>
.aviso-texto { margin: 0 0 10px; line-height: 1.45; }
.aviso-acoes { display: flex; flex-direction: column; align-items: center; gap: 6px; margin-top: 6px; }
.aviso-cta { background: rgb(24, 24, 28); width: max-content; }
</style>
