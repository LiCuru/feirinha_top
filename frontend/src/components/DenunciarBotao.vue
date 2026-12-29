<template>
  <!--
    "Denunciar" uma pessoa ou um grupo (D180, 2026-12-27). Um componente só
    para os três lugares: perfil público da pessoa, página do grupo e o pedido
    de quem comprou (aí vai o `compraId`, e a moderação abre a compra direto da
    fila). O anúncio tem o seu próprio "denunciar", no cartão do produto.
  -->
  <n-button type="error" quaternary size="small" data-test="denunciar-abrir" @click="abrir">
    <template #icon>
      <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M13,14H11V10H13M13,18H11V16H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z"/></svg></n-icon>
    </template>
    {{ rotulo }}
  </n-button>
  <n-modal v-model:show="aberto" :mask-closable="false" preset="card" :title="`Denunciar ${nome}`" style="width: 92vw; max-width: 460px;">
    <p style="margin: 0 0 12px;">
      A denúncia vai para a moderação, que não conta quem denunciou.
      <template v-if="compraId">Este pedido vai junto.</template>
    </p>
    <n-form-item label="Motivo" :show-feedback="false" style="margin-bottom: 12px;">
      <n-radio-group v-model:value="motivo">
        <n-space vertical>
          <n-radio v-for="m in MOTIVOS" :key="m.value" :value="m.value">{{ m.label }}</n-radio>
        </n-space>
      </n-radio-group>
    </n-form-item>
    <n-form-item label="O que aconteceu (obrigatório)" :show-feedback="false">
      <n-input v-model:value="detalhe" type="textarea" :rows="3" maxlength="2000" show-count placeholder="Conte com as suas palavras" />
    </n-form-item>
    <template #footer>
      <div class="acoes-confirmacao">
        <n-button secondary @click="aberto = false">Cancelar</n-button>
        <n-button type="error" data-test="denunciar-enviar" :loading="enviando" :disabled="!motivo || !detalhe.trim()" @click="enviar">Enviar denúncia</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'

const props = withDefaults(defineProps<{
  tipo: 'usuario' | 'grupo'
  alvoId: string
  nome: string
  compraId?: string | null
  rotulo?: string
}>(), { compraId: null, rotulo: 'Denunciar' })

const MOTIVOS = [
  { value: 'golpe', label: 'Golpe, ou produto diferente do anunciado' },
  { value: 'assedio', label: 'Assédio' },
  { value: 'ofensivo', label: 'Comportamento ofensivo' },
  { value: 'spam', label: 'Spam' },
  { value: 'outro', label: 'Outro' },
]

const message = useMessage()
const aberto = ref(false)
const enviando = ref(false)
const motivo = ref<string | null>(null)
const detalhe = ref('')
useBackButtonClose(aberto)

function abrir() {
  motivo.value = null
  detalhe.value = ''
  aberto.value = true
}
async function enviar() {
  if (!motivo.value || !detalhe.value.trim() || enviando.value) return
  enviando.value = true
  try {
    const base = props.tipo === 'grupo' ? 'grupos' : 'usuarios'
    const r = await api.post(`/auth/${base}/${props.alvoId}/denuncias`, {
      motivo: motivo.value, detalhe: detalhe.value.trim(), ...(props.compraId ? { compra_id: props.compraId } : {}),
    })
    if (r.ok) { message.success('Denúncia enviada. A moderação vai analisar.'); aberto.value = false }
    else { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Não foi possível enviar a denúncia') }
  } catch { message.error('Erro de conexão') }
  finally { enviando.value = false }
}
</script>
