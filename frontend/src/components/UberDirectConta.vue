<template>
  <!--
    Conta do Uber Direct (2026-11-29) — fica logo abaixo do Delivery, em
    Configurações da pessoa e do grupo. Quem vende cadastra as credenciais da
    PRÓPRIA conta do Uber Direct; a partir daí, na fila de Entregas, pode
    chamar um entregador da Uber para o pedido. A Uber cobra a corrida na
    conta dela. Diferente do Melhor Envio, a Uber não tem tela de "autorizar":
    a pessoa copia três valores do painel deles. Some por inteiro quando o
    servidor não tem a integração (`disponivel: false`).
  -->
  <div v-if="estado?.disponivel" class="uber-conta" data-test="uber-direct-conta">
    <div class="grupo-campo-titulo">Entregador pelo Uber Direct</div>
    <template v-if="estado.conectada">
      <p class="campo-explicacao" data-test="uber-direct-conectada">
        ✓ Conta cadastrada<template v-if="estado.desde"> desde {{ dataCurta(estado.desde) }}</template>.
        Na fila de Entregas, cada pedido de Delivery ganha o botão "Chamar
        entregador da Uber". A Uber cobra a corrida na sua conta de lá; a taxa
        do Delivery que o comprador paga continua sendo a que você definiu
        acima.
      </p>
      <n-button v-if="podeEditar" size="small" type="error" ghost :loading="ocupado" data-test="uber-direct-desconectar" @click="confirmarSaida = true">
        Remover a conta
      </n-button>
    </template>
    <template v-else>
      <p class="campo-explicacao">
        Se você tem conta no Uber Direct (o serviço de entregas da Uber para
        quem vende), pode chamar o entregador direto pelo pedido. A Uber cobra
        a corrida na sua conta de lá. O comprador continua pagando a você a
        taxa do Delivery definida acima: confira se ela cobre o que a Uber
        costuma cobrar.
      </p>
      <p class="campo-explicacao">
        Para pedir o entregador, o site envia à Uber o nome, o telefone e o
        endereço de quem vende e de quem comprou, e a lista dos itens.
      </p>
      <template v-if="podeEditar">
        <p class="campo-explicacao">
          No painel do Uber Direct, abra a aba Developer e copie os três
          valores abaixo.
        </p>
        <n-form-item label="Customer ID" :show-feedback="false">
          <n-input v-model:value="form.customer_id" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" :disabled="ocupado" data-test="uber-direct-customer-id" />
        </n-form-item>
        <n-form-item label="Client ID" :show-feedback="false">
          <n-input v-model:value="form.client_id" :disabled="ocupado" data-test="uber-direct-client-id" />
        </n-form-item>
        <n-form-item label="Client Secret" :show-feedback="false">
          <n-input v-model:value="form.client_secret" type="password" show-password-on="click" :disabled="ocupado" :input-props="{ autocomplete: 'off' }" data-test="uber-direct-client-secret" />
        </n-form-item>
        <n-button strong size="small" type="primary" :disabled="!preenchido" :loading="ocupado" data-test="uber-direct-salvar" @click="conectar">
          Salvar
        </n-button>
        <p class="campo-explicacao">
          Os três valores ficam guardados cifrados e não aparecem de novo em
          tela nenhuma. Para trocar, remova a conta e cadastre outra vez.
        </p>
      </template>
    </template>
    <p v-if="estado.robo" class="campo-explicacao">Modo de teste: a Uber simula o entregador (nenhuma corrida real acontece com credenciais de teste).</p>

    <n-modal v-model:show="confirmarSaida" preset="card" title="Remover a conta?" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="confirm-form">
        <span class="confirm-hint">
          O botão de chamar entregador some da fila de Entregas. Corridas já
          pedidas continuam valendo na Uber, mas deixam de ser acompanhadas e
          canceladas por aqui.
        </span>
        <div class="confirm-acoes">
          <n-button size="small" secondary :disabled="ocupado" @click="confirmarSaida = false">Voltar</n-button>
          <n-button size="small" type="error" :loading="ocupado" data-test="uber-direct-desconectar-confirmar" @click="desconectar">Remover</n-button>
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { NButton, NModal, NInput, NFormItem, useMessage } from 'naive-ui'
import { api } from '../utils/api'

const props = withDefaults(defineProps<{
  /** Conta do GRUPO (quem gerencia o grupo cadastra); sem isto, a da própria pessoa. */
  grupoId?: string | null
  podeEditar?: boolean
}>(), { grupoId: null, podeEditar: true })

interface Estado { disponivel: boolean; conectada: boolean; desde: string | null; robo?: boolean }
const estado = ref<Estado | null>(null)
const ocupado = ref(false)
const confirmarSaida = ref(false)
const form = ref({ customer_id: '', client_id: '', client_secret: '' })
const message = useMessage()

const preenchido = computed(() =>
  form.value.customer_id.trim().length >= 32 && form.value.client_id.trim().length >= 8 && form.value.client_secret.trim().length >= 8)

const sufixo = () => (props.grupoId ? `?grupo_id=${encodeURIComponent(props.grupoId)}` : '')
function dataCurta(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR')
}

async function carregar() {
  try {
    const r = await api.get(`/auth/uber-direct${sufixo()}`)
    estado.value = r.ok ? await r.json() : null
  } catch { estado.value = null }
}

async function conectar() {
  if (ocupado.value || !preenchido.value) return
  ocupado.value = true
  try {
    const r = await api.post('/auth/uber-direct', {
      ...(props.grupoId ? { grupo_id: props.grupoId } : {}),
      customer_id: form.value.customer_id.trim(),
      client_id: form.value.client_id.trim(),
      client_secret: form.value.client_secret.trim(),
    })
    const body = await r.json().catch(() => ({}))
    if (r.ok) {
      form.value = { customer_id: '', client_id: '', client_secret: '' }
      message.success('Conta do Uber Direct cadastrada')
      await carregar()
    } else {
      message.error(body?.error ?? 'Não foi possível cadastrar a conta', { duration: 8000 })
    }
  } catch { message.error('Erro de conexão') }
  finally { ocupado.value = false }
}

async function desconectar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    const r = await api.delete(`/auth/uber-direct${sufixo()}`)
    if (r.ok) {
      message.success('Conta do Uber Direct removida')
      confirmarSaida.value = false
      await carregar()
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível remover')
    }
  } catch { message.error('Erro de conexão') }
  finally { ocupado.value = false }
}

onMounted(carregar)
watch(() => props.grupoId, carregar)
</script>

<style scoped>
.uber-conta { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.uber-conta .campo-explicacao { margin: 0; }
.uber-conta :deep(.n-form-item) { width: 100%; max-width: 420px; }
.confirm-form { display: flex; flex-direction: column; gap: 12px; }
.confirm-acoes { display: flex; justify-content: flex-end; gap: 8px; }
</style>
