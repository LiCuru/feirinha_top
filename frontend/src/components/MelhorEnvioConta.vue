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
    <div class="grupo-campo-titulo">Conta do Melhor Envio</div>
    <template v-if="estado.conectada">
      <p class="campo-explicacao" data-test="melhor-envio-conectada">
        ✓ Conta conectada<template v-if="estado.desde"> desde {{ dataCurta(estado.desde) }}</template>.
        O frete do despacho é cotado na sua conta e você gera a etiqueta pelo
        pedido, na fila de Entregas. O valor da etiqueta sai do saldo da sua
        carteira no Melhor Envio.
      </p>
      <!-- De quem é a conta (2026-12-13): quem conectou no navegador de outra
           pessoa, já logado no Melhor Envio, vê aqui que a conta não é a dela. -->
      <p v-if="estado.conta" class="campo-explicacao" data-test="melhor-envio-de-quem">
        Conta do Melhor Envio: <strong>{{ estado.conta.nome || 'sem nome' }}</strong><template v-if="estado.conta.email"> ({{ estado.conta.email }})</template>.
        As etiquetas saem da carteira dessa conta. Se não for a sua, desconecte e conecte de novo com o seu login de lá.
      </p>
      <p v-else class="campo-explicacao" data-test="melhor-envio-sem-identificacao">
        Não sabemos dizer de quem é esta conta do Melhor Envio (ela foi conectada antes de o site guardar isso). Para aparecer aqui, desconecte e conecte de novo.
      </p>
      <n-alert v-if="estado.tambem_em?.length" type="warning" :show-icon="false" class="me-aviso" data-test="melhor-envio-tambem-em">
        Esta mesma conta do Melhor Envio também está conectada em:
        <strong>{{ estado.tambem_em.map((o) => `${o.nome} (${o.tipo})`).join(', ') }}</strong>.
        As etiquetas de todas saem da mesma carteira. Se isso é o combinado (a sua conta e o seu grupo, por exemplo), não precisa fazer nada.
      </n-alert>
      <n-button v-if="podeEditar" size="small" type="error" ghost :loading="ocupado" data-test="melhor-envio-desconectar" @click="confirmarSaida = true">
        Desconectar a conta
      </n-button>
    </template>
    <template v-else>
      <p class="campo-explicacao">
        Para despachar por transportadora (Correios, Jadlog e outras) é
        preciso conectar a sua conta do Melhor Envio: é por ela que o site
        calcula o frete e gera a etiqueta do pedido. Você paga a etiqueta com
        o saldo da sua carteira de lá; o dinheiro do frete chega a você no Pix
        do pedido. A conta no Melhor Envio é gratuita.
      </p>
      <p class="campo-explicacao">
        Para gerar a etiqueta, o site envia ao Melhor Envio o nome, o CPF, o
        telefone e o endereço de quem vende e de quem comprou.
      </p>
      <n-button v-if="podeEditar" size="small" type="info" ghost :loading="ocupado" data-test="melhor-envio-conectar" @click="conectar">
        Conectar conta do Melhor Envio
      </n-button>
    </template>
    <p v-if="estado.sandbox" class="campo-explicacao">Ambiente de teste do Melhor Envio (sandbox): as etiquetas não valem para envio real.</p>

    <n-modal v-model:show="confirmarSaida" preset="card" title="Desconectar a conta?" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="confirm-form">
        <span class="confirm-hint">
          O despacho por transportadora é desligado: sem a conta não há como
          calcular o frete nem gerar etiqueta, e os seus anúncios deixam de
          ser oferecidos para envio. Etiquetas já compradas continuam valendo,
          mas deixam de ser impressas e canceladas por aqui.
        </span>
        <div class="confirm-acoes">
          <n-button size="small" secondary :disabled="ocupado" @click="confirmarSaida = false">Voltar</n-button>
          <n-button size="small" type="error" :loading="ocupado" data-test="melhor-envio-desconectar-confirmar" @click="desconectar">Desconectar</n-button>
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { NAlert, NButton, NModal, useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { esquecerVolta } from '../utils/rascunhoVendaGrupo'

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
.me-conta { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.me-conta .campo-explicacao { margin: 0; }
.me-aviso { align-self: stretch; font-size: 0.85rem; }
.confirm-form { display: flex; flex-direction: column; gap: 12px; }
.confirm-acoes { display: flex; justify-content: flex-end; gap: 8px; }
</style>
