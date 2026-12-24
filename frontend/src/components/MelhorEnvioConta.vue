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
      <p data-test="melhor-envio-conectada">
        <strong>✓ Melhor Envio conectado</strong><template v-if="estado.desde"> desde {{ dataCurta(estado.desde) }}</template>
      </p>
      <p v-if="estado.conta" data-test="melhor-envio-de-quem">
        <strong>{{ estado.conta.nome || 'Conta sem nome' }}</strong><template v-if="estado.conta.email"> ({{ estado.conta.email }})</template>
      </p>
      <p>O Melhor Envio calcula o frete. Para gerar a etiqueta, abra o pedido em <strong>Entregas</strong>. O valor sai do saldo desta conta.</p>
      <p v-if="!estado.conta" data-test="melhor-envio-sem-identificacao">
        Não conseguimos identificar o titular da conta.
        {{ podeEditar ? 'Para conferir o nome, desconecte e conecte de novo.' : 'Peça a quem gerencia o grupo para conferir a conexão.' }}
      </p>
      <p v-else-if="podeEditar">Se a conta estiver errada, desconecte e entre de novo com a conta certa.</p>
      <n-alert v-if="estado.tambem_em?.length" type="warning" :show-icon="false" class="me-aviso" data-test="melhor-envio-tambem-em">
        Esta conta também está conectada a <strong>{{ estado.tambem_em.map((o) => `${o.nome} (${o.tipo})`).join(', ') }}</strong>.
        Todas as etiquetas saem da mesma carteira.
        Se vocês combinaram isso, está tudo certo.
      </n-alert>
      <n-button v-if="podeEditar" size="small" type="error" ghost :loading="ocupado" data-test="melhor-envio-desconectar" @click="confirmarSaida = true">
        Desconectar conta
      </n-button>
    </template>
    <template v-else>
      <p>
        Envie pelos Correios, pela Jadlog ou por outras transportadoras.
        O <strong>Melhor Envio</strong> calcula o frete e gera a etiqueta. Criar uma conta é grátis.
      </p>
      <ul class="me-custos">
        <li><strong>Frete</strong> · Quem compra paga o frete junto com o pedido, no Pix.</li>
        <li><strong>Etiqueta</strong> · {{ grupoId ? 'O grupo paga' : 'Você paga' }} a etiqueta com o saldo da carteira do Melhor Envio.</li>
      </ul>
      <p class="me-dados">
        Para gerar a etiqueta, compartilhamos com o Melhor Envio o nome, o CPF ou CNPJ,
        o telefone e o endereço de quem envia e de quem recebe.
      </p>
      <!-- 2026-12-22 (pedido dela): centralizado e no estilo dos outros botões das Configurações ("Ativar 2FA", "Salvar"). -->
      <n-button v-if="podeEditar" size="small" type="primary" class="me-conectar" :loading="ocupado" data-test="melhor-envio-conectar" @click="conectar">
        {{ grupoId ? 'Conectar conta do grupo' : 'Conectar minha conta' }}
      </n-button>
    </template>
    <p v-if="estado.sandbox" class="me-dados">Você está no ambiente de teste. Estas etiquetas não valem para envios reais.</p>

    <n-modal v-model:show="confirmarSaida" preset="card" title="Desconectar a conta?" style="width: min(92vw, 420px);" size="small" :bordered="false">
      <div class="confirm-form">
        <span class="confirm-hint">
          Os anúncios {{ grupoId ? 'do grupo' : 'do seu perfil' }} deixam de oferecer envio por transportadora.
          As etiquetas já compradas continuam válidas, mas você não poderá imprimi-las nem cancelá-las por aqui.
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
.me-conectar { align-self: center; }
.me-custos { display: grid; gap: 8px; padding: 0; margin: 0; list-style: none; }
.me-custos strong { color: var(--secao-cor, #ffcd7e); }
.me-dados { font-size: .85rem; opacity: .85; }
.me-aviso { align-self: stretch; font-size: 0.85rem; }
.confirm-form { display: flex; flex-direction: column; gap: 12px; }
.confirm-acoes { display: flex; justify-content: flex-end; gap: 8px; }
</style>
