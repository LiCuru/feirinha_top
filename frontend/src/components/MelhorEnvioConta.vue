<template>
  <!--
    Conta do Melhor Envio (2026-11-29) — fica no bloco "Despacho por
    transportadora", em Configurações da pessoa e do grupo. Quem vende conecta
    a PRÓPRIA conta: o frete é cotado lá e a etiqueta é comprada pelo pedido,
    com o saldo da carteira dela.

    D117 (2026-12-05): é o ÚNICO caminho do despacho. Fica sempre à vista (não
    só com o despacho ligado) e avisa a tela de fora, por `estado`, se a conta
    está conectada: sem ela a chave de despacho não liga. Some por inteiro
    quando o servidor não tem a integração configurada (`disponivel: false`).
  -->
  <div v-if="estado?.disponivel" class="me-conta" data-test="melhor-envio-conta">
    <template v-if="estado.conectada">
      <AvisoConfiguracao tipo="ok" tom="sucesso">
        <strong data-test="melhor-envio-conectada">Melhor Envio conectado<template v-if="estado.desde"> desde {{ dataCurta(estado.desde) }}</template></strong>
        <div v-if="estado.conta" data-test="melhor-envio-de-quem">
          {{ estado.conta.nome || 'Conta sem nome' }}<template v-if="estado.conta.email"> · {{ estado.conta.email }}</template>
        </div>
      </AvisoConfiguracao>
      <AvisoConfiguracao v-if="!estado.conta" tipo="alerta" tom="atencao" data-test="melhor-envio-sem-identificacao">
        Titular não identificado. {{ podeEditar ? 'Desconecte e conecte de novo para conferir.' : 'Peça ao responsável pelo grupo para conferir.' }}
      </AvisoConfiguracao>
      <AvisoConfiguracao v-if="estado.tambem_em?.length" tipo="carteira" tom="atencao" data-test="melhor-envio-tambem-em">
        {{ grupoId ? 'O grupo usa' : 'Você usa' }} a <strong>mesma carteira</strong> que {{ estado.tambem_em.map((o) => `${o.nome} (${o.tipo})`).join(', ') }}.
      </AvisoConfiguracao>
      <p class="me-dados">Gere a etiqueta em <strong>Entregas</strong> com o saldo desta conta.</p>
      <n-button v-if="podeEditar" size="small" type="error" ghost :loading="ocupado" data-test="melhor-envio-desconectar" @click="confirmarSaida = true">
        Desconectar conta
      </n-button>
    </template>
    <template v-else>
      <AvisoConfiguracao tipo="carteira" detalhes="Quais dados são enviados?">
        <strong>Melhor Envio</strong> calcula o frete e gera etiquetas. Cadastro grátis.
        <p>Quem compra paga o frete junto com o pedido, no Pix. {{ grupoId ? 'O grupo paga' : 'Você paga' }} a etiqueta com o saldo da carteira.</p>
        <template #detalhes>
          Para gerar a etiqueta, o Melhor Envio recebe o nome, o CPF ou CNPJ, o telefone e o endereço de quem envia e de quem recebe.
        </template>
      </AvisoConfiguracao>
      <n-button v-if="podeEditar" size="small" type="primary" :loading="ocupado" data-test="melhor-envio-conectar" @click="conectar">
        {{ grupoId ? 'Conectar conta do grupo' : 'Conectar minha conta' }}
      </n-button>
    </template>
    <AvisoConfiguracao v-if="estado.sandbox" tipo="alerta" tom="atencao">Etiquetas de teste não valem para envios reais.</AvisoConfiguracao>

    <n-modal v-model:show="confirmarSaida" preset="card" title="Desconectar o Melhor Envio?" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="confirm-form">
        <span class="confirm-hint">
          Os anúncios {{ grupoId ? 'do grupo' : 'do seu perfil' }} deixam de oferecer envio por transportadora.
        </span>
        <AvisoConfiguracao tipo="alerta" tom="atencao">
          As etiquetas já compradas continuam válidas. Você não poderá imprimi-las nem cancelá-las pela Feirinha.
        </AvisoConfiguracao>
      </div>
      <template #footer>
        <div class="acoes-confirmacao">
          <n-button secondary :disabled="ocupado" @click="confirmarSaida = false">Cancelar</n-button>
          <n-button type="error" :loading="ocupado" data-test="melhor-envio-desconectar-confirmar" @click="desconectar">Desconectar</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { NButton, NModal, useMessage } from 'naive-ui'
import AvisoConfiguracao from './AvisoConfiguracao.vue'
import { api } from '../utils/api'
import { esquecerVolta } from '../utils/rascunhoVendaGrupo'
import { esquecerVoltaPessoa } from '../utils/rascunhoVendaPessoa'

const props = withDefaults(defineProps<{
  /** Conta do GRUPO (quem gerencia o grupo conecta); sem isto, a da própria pessoa. */
  grupoId?: string | null
  podeEditar?: boolean
}>(), { grupoId: null, podeEditar: true })

interface Estado {
  disponivel: boolean; conectada: boolean; desde: string | null; sandbox?: boolean
  /** De quem é a conta do Melhor Envio; null = não identificada (conexão antiga). */
  conta?: { email: string | null; nome: string | null } | null
  /** Outras pessoas e grupos da Feirinha com a MESMA conta do Melhor Envio conectada. */
  tambem_em?: { tipo: 'pessoa' | 'grupo'; nome: string }[]
}
const emit = defineEmits<{ (e: 'estado', v: { disponivel: boolean; conectada: boolean }): void }>()
const estado = ref<Estado | null>(null)
const ocupado = ref(false)
const confirmarSaida = ref(false)
// 2026-12-26: o botão voltar do celular fecha esta janela.
useBackButtonClose(confirmarSaida)
const message = useMessage()

const sufixo = () => (props.grupoId ? `?grupo_id=${encodeURIComponent(props.grupoId)}` : '')
function dataCurta(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR')
}

async function carregar() {
  try {
    const r = await api.get(`/auth/melhor-envio${sufixo()}`)
    estado.value = r.ok ? await r.json() : null
  } catch { estado.value = null }
  emit('estado', { disponivel: estado.value?.disponivel === true, conectada: estado.value?.conectada === true })
}

async function conectar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    const r = await api.post('/auth/melhor-envio/conectar', props.grupoId ? { grupo_id: props.grupoId } : {})
    const body = await r.json().catch(() => ({}))
    if (r.ok && typeof body?.url === 'string') {
      esquecerVolta()
      esquecerVoltaPessoa()
      // Sai do site: a autorização acontece na página do Melhor Envio, que
      // devolve a pessoa para /melhor-envio/retorno.
      window.location.assign(body.url)
      return
    }
    message.error(body?.error ?? 'Não foi possível iniciar a conexão')
  } catch { message.error('Erro de conexão') }
  ocupado.value = false
}

async function desconectar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    const r = await api.delete(`/auth/melhor-envio${sufixo()}`)
    if (r.ok) {
      message.success('Conta do Melhor Envio desconectada')
      confirmarSaida.value = false
      await carregar()
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível desconectar')
    }
  } catch { message.error('Erro de conexão') }
  finally { ocupado.value = false }
}

onMounted(carregar)
watch(() => props.grupoId, carregar)
</script>

<style scoped>
.me-conta { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; line-height: 1.5; overflow-wrap: anywhere; }
.me-conta p { margin: 0; }
.me-conta > .n-button { align-self: center; min-height: 36px; }
.me-dados { font-size: .85rem; opacity: .85; }
.confirm-form { display: flex; flex-direction: column; gap: 12px; }
</style>
