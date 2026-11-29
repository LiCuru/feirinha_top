<template>
  <!--
    Etiqueta do Melhor Envio no card da fila de Entregas (2026-11-29). Só
    aparece em pedido de despacho cuja conta (de quem vende, ou do grupo)
    está conectada. Sem etiqueta: "Gerar etiqueta" (pede confirmação — o
    valor sai da carteira do Melhor Envio). Com etiqueta: abrir para imprimir
    e cancelar. Quem dá a baixa depois não digita rastreio, valor nem anexa
    recibo: tudo vem da etiqueta.
  -->
  <div class="etq" data-test="etiqueta-frete">
    <template v-if="!temEtiqueta">
      <n-button size="small" type="info" ghost :disabled="disabled" :loading="ocupado" data-test="etiqueta-gerar" @click="confirmar = 'gerar'">
        Gerar etiqueta
      </n-button>
      <span class="etq-dica">{{ servico && servico !== 'estimado' ? servico : 'Melhor Envio' }}<template v-if="coleta"> · com coleta</template></span>
    </template>
    <template v-else>
      <span class="etq-ok" data-test="etiqueta-ok">✓ Etiqueta comprada<template v-if="servico && servico !== 'estimado'"> · {{ servico }}</template></span>
      <span class="etq-dica">
        <template v-if="coleta">Este serviço tem coleta: a transportadora busca o pacote no endereço de quem vende. Acompanhe o agendamento no painel do Melhor Envio.</template>
        <template v-else>Cole a etiqueta no pacote e leve a um ponto de postagem da transportadora.</template>
      </span>
      <div class="etq-botoes">
        <a v-if="link" :href="link" target="_blank" rel="noopener noreferrer" class="etq-link" data-test="etiqueta-link">Abrir a etiqueta no Melhor Envio ↗</a>
        <n-button v-else size="small" type="info" ghost :disabled="disabled" :loading="ocupado" data-test="etiqueta-imprimir" @click="imprimir">
          Imprimir etiqueta
        </n-button>
        <n-button size="small" type="error" ghost :disabled="disabled || ocupado" data-test="etiqueta-cancelar" @click="confirmar = 'cancelar'">
          Cancelar etiqueta
        </n-button>
      </div>
      <span v-if="rastreio" class="etq-dica">Rastreio: {{ rastreio }}</span>
    </template>

    <n-modal :show="confirmar !== null" preset="card" :title="confirmar === 'cancelar' ? 'Cancelar a etiqueta?' : 'Gerar a etiqueta?'" style="width: min(92vw, 420px);" size="small" :bordered="false" @update:show="(v: boolean) => { if (!v) confirmar = null }">
      <div class="etq-confirm">
        <span v-if="confirmar === 'gerar'">
          O valor da etiqueta sai agora do saldo da carteira do Melhor Envio
          conectada. Para gerar, o site envia ao Melhor Envio o nome, o CPF, o
          telefone e o endereço de quem vende e de quem comprou.
        </span>
        <span v-else>
          O Melhor Envio devolve o valor para a carteira (segundo eles, em até
          12 horas). Só é possível enquanto o pacote não foi postado nem a
          transportadora avisada.
        </span>
        <div class="etq-acoes">
          <n-button size="small" secondary :disabled="ocupado" @click="confirmar = null">Voltar</n-button>
          <n-button size="small" :type="confirmar === 'cancelar' ? 'error' : 'primary'" :loading="ocupado" data-test="etiqueta-confirmar" @click="confirmar === 'cancelar' ? cancelar() : gerar()">
            {{ confirmar === 'cancelar' ? 'Cancelar etiqueta' : 'Gerar etiqueta' }}
          </n-button>
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NButton, NModal, useMessage } from 'naive-ui'
import { api } from '../utils/api'

const props = withDefaults(defineProps<{
  compraId: string
  temEtiqueta: boolean
  /** Transportadora e serviço cotados (ex.: "Jadlog .Package"). */
  servico?: string | null
  /** O Melhor Envio diz que o serviço busca no endereço de quem vende. */
  coleta?: boolean | null
  disabled?: boolean
}>(), { servico: null, coleta: null, disabled: false })

const emit = defineEmits<{ (e: 'mudou', temEtiqueta: boolean): void }>()

const ocupado = ref(false)
const confirmar = ref<'gerar' | 'cancelar' | null>(null)
const link = ref<string | null>(null)
const rastreio = ref<string | null>(null)
const message = useMessage()

async function chamar(metodo: 'get' | 'post' | 'delete', falha: string): Promise<any | null> {
  if (ocupado.value) return null
  ocupado.value = true
  try {
    const url = `/auth/compras/${props.compraId}/frete-etiqueta`
    const r = metodo === 'post' ? await api.post(url, {}) : metodo === 'delete' ? await api.delete(url) : await api.get(url)
    const body = await r.json().catch(() => ({}))
    if (r.ok) return body
    message.error(body?.error ?? falha, { duration: 8000 })
  } catch { message.error('Erro de conexão') }
  finally { ocupado.value = false }
  return null
}

async function gerar() {
  const ok = await chamar('post', 'Não foi possível gerar a etiqueta')
  confirmar.value = null
  if (!ok) return
  message.success('Etiqueta gerada')
  emit('mudou', true)
}

async function imprimir() {
  const r = await chamar('get', 'Não foi possível abrir a etiqueta')
  if (!r?.url) return
  // Um link para tocar, e não window.open: aberto depois de uma espera, o
  // navegador do celular bloqueia a janela nova.
  link.value = r.url
  rastreio.value = r.rastreio ?? null
}

async function cancelar() {
  const ok = await chamar('delete', 'Não foi possível cancelar a etiqueta')
  confirmar.value = null
  if (!ok) return
  link.value = null
  rastreio.value = null
  message.success('Etiqueta cancelada')
  emit('mudou', false)
}
</script>

<style scoped>
.etq { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; margin: 8px 0; }
.etq-ok { color: #63e2b7; font-weight: 600; }
.etq-dica { font-size: 0.85rem; opacity: 0.8; }
.etq-botoes { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.etq-link { color: #70c0e8; text-decoration: underline; }
.etq-confirm { display: flex; flex-direction: column; gap: 12px; }
.etq-acoes { display: flex; justify-content: flex-end; gap: 8px; }
</style>
