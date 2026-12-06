<template>
  <!--
    Motoboy pelo WhatsApp no card da fila de Entregas (2026-11-30, D114). Só
    em pedido de Delivery. O site NÃO manda mensagem: monta o texto com o link
    da corrida e abre o WhatsApp de quem toca, que escolhe o grupo dos
    motoboys. O primeiro motoboy que aceitar pelo link aparece aqui. A baixa
    continua no "Registrar entrega".
  -->
  <div class="mb" data-test="chamar-motoboy">
    <template v-if="!motoboy">
      <n-button size="small" type="info" ghost :disabled="disabled" data-test="motoboy-chamar" @click="abrirChamada">
        Chamar motoboy
      </n-button>
      <span class="mb-dica">Envia a corrida ao seu grupo de motoboys no WhatsApp.</span>
    </template>

    <template v-else-if="!motoboy.aceito_em">
      <span class="mb-espera" data-test="motoboy-aguardando">🛵 Motoboy chamado · aguardando alguém aceitar<template v-if="motoboy.valor != null"> · {{ brl(motoboy.valor) }}</template></span>
      <div class="mb-botoes">
        <n-button size="small" type="info" ghost :disabled="disabled" :loading="ocupado" data-test="motoboy-reenviar" @click="reenviar">Enviar de novo</n-button>
        <n-button size="small" type="info" ghost :disabled="disabled || ocupado" data-test="motoboy-atualizar" @click="atualizar">Atualizar</n-button>
        <n-button size="small" type="error" ghost :disabled="disabled || ocupado" data-test="motoboy-cancelar" @click="confirmarCancelar = true">Cancelar chamada</n-button>
      </div>
    </template>

    <template v-else>
      <span class="mb-ok" data-test="motoboy-aceito">✓ Corrida aceita por {{ motoboy.nome }}<template v-if="motoboy.valor != null"> · {{ brl(motoboy.valor) }}</template></span>
      <span class="mb-dica">Combine a retirada e pague a corrida direto a ele. Quando a entrega acontecer, toque em "Registrar entrega".</span>
      <div class="mb-botoes">
        <a v-if="motoboy.whatsapp" :href="linkWhatsapp(motoboy.whatsapp)" target="_blank" rel="noopener noreferrer" class="mb-link" data-test="motoboy-conversar">Conversar com o motoboy ↗</a>
        <n-button size="small" type="error" ghost :disabled="disabled || ocupado" data-test="motoboy-trocar" @click="confirmarCancelar = true">Trocar de motoboy</n-button>
      </div>
    </template>

    <!-- Chamar: primeiro o valor oferecido, depois a mensagem pronta. -->
    <n-modal :show="etapa !== null" preset="card" title="Chamar motoboy" style="width: min(92vw, 440px);" size="small" :bordered="false" @update:show="(v: boolean) => { if (!v) etapa = null }">
      <div v-if="etapa === 'valor'" class="mb-modal">
        <span>
          O site monta a mensagem com os bairros, a distância e o valor da
          corrida, e um link para o motoboy aceitar. Você envia ao grupo pelo
          seu WhatsApp. Rua, nome e telefone de quem comprou só aparecem para
          o motoboy que aceitar.
        </span>
        <label class="mb-rotulo">Valor oferecido pela corrida</label>
        <InputDecimalMascara v-model:value="valor" :min="0" style="width: 150px;" data-test="motoboy-valor" @keydown.enter.prevent="chamar">
          <template #prefix>R$</template>
        </InputDecimalMascara>
        <span class="mb-dica">
          Quem comprou pagou {{ brl(freteValor ?? 0) }} de Delivery<template v-if="distanciaKm != null"> ({{ km(distanciaKm) }})</template>.
          Você paga o motoboy por fora (Pix ou dinheiro); o site não participa desse pagamento.
        </span>
        <div class="mb-acoes">
          <n-button size="small" secondary :disabled="ocupado" @click="etapa = null">Voltar</n-button>
          <n-button size="small" type="primary" :loading="ocupado" data-test="motoboy-confirmar" @click="chamar">Montar a mensagem</n-button>
        </div>
      </div>
      <div v-else-if="etapa === 'enviar'" class="mb-modal">
        <span>Mensagem pronta. Toque no botão, escolha o grupo dos motoboys no WhatsApp e envie.</span>
        <pre class="mb-previa" data-test="motoboy-mensagem">{{ mensagem }}</pre>
        <div class="mb-acoes">
          <n-button size="small" secondary data-test="motoboy-copiar" @click="copiar">Copiar</n-button>
          <!-- Um link de verdade, e não window.open: aberto depois de uma
               espera, o navegador do celular bloqueia a janela nova. -->
          <a :href="linkWhats" target="_blank" rel="noopener noreferrer" class="mb-zap" data-test="motoboy-whatsapp" @click="etapa = null">Enviar no WhatsApp ↗</a>
        </div>
      </div>
    </n-modal>

    <n-modal :show="confirmarCancelar" preset="card" :title="motoboy?.aceito_em ? 'Trocar de motoboy?' : 'Cancelar a chamada?'" style="width: min(92vw, 420px);" size="small" :bordered="false" @update:show="(v: boolean) => { if (!v) confirmarCancelar = false }">
      <div class="mb-modal">
        <span v-if="motoboy?.aceito_em">
          {{ motoboy.nome }} deixa de ver os endereços deste pedido e o link
          antigo para de funcionar. Avise-o pelo WhatsApp. Depois você pode
          chamar outro motoboy ou entregar por conta própria.
        </span>
        <span v-else>
          O link enviado ao grupo para de funcionar. Você pode chamar de novo
          depois ou entregar por conta própria.
        </span>
        <div class="mb-acoes">
          <n-button size="small" secondary :disabled="ocupado" @click="confirmarCancelar = false">Voltar</n-button>
          <n-button size="small" type="error" :loading="ocupado" data-test="motoboy-cancelar-confirmar" @click="cancelar">{{ motoboy?.aceito_em ? 'Trocar de motoboy' : 'Cancelar chamada' }}</n-button>
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { NButton, NModal, useMessage } from 'naive-ui'
import InputDecimalMascara from './InputDecimalMascara.vue'
import { api } from '../utils/api'
import { linkWhatsapp } from '../utils/contatoFormat'
import { brl, km, linkDaCorrida, mensagemDaCorrida, linkCompartilharWhatsapp, type MotoboyChamada, type CorridaResumo } from '../utils/motoboy'

const props = withDefaults(defineProps<{
  compraId: string
  motoboy: MotoboyChamada | null
  /** Taxa de Delivery que quem comprou pagou. */
  freteValor?: number | null
  distanciaKm?: number | null
  disabled?: boolean
}>(), { freteValor: null, distanciaKm: null, disabled: false })

const emit = defineEmits<{ (e: 'mudou', motoboy: MotoboyChamada | null): void }>()

const message = useMessage()
const ocupado = ref(false)
const etapa = ref<'valor' | 'enviar' | null>(null)
const confirmarCancelar = ref(false)
const valor = ref<number | null>(0)
const mensagem = ref('')
const linkWhats = computed(() => linkCompartilharWhatsapp(mensagem.value))

function abrirChamada() {
  valor.value = props.freteValor ?? 0
  etapa.value = 'valor'
}

async function pedir(corpo: Record<string, unknown>): Promise<{ ref: string; motoboy: MotoboyChamada | null; resumo: CorridaResumo } | null> {
  if (ocupado.value) return null
  ocupado.value = true
  try {
    const r = await api.post(`/auth/compras/${props.compraId}/motoboy`, corpo)
    const body = await r.json().catch(() => ({}))
    if (r.ok) { emit('mudou', body.motoboy ?? null); return body }
    message.error(body?.error ?? 'Não foi possível chamar o motoboy', { duration: 8000 })
  } catch { message.error('Erro de conexão') }
  finally { ocupado.value = false }
  return null
}

function mostrarMensagem(r: { ref: string; resumo: CorridaResumo }) {
  mensagem.value = mensagemDaCorrida(r.resumo, linkDaCorrida(r.ref))
  etapa.value = 'enviar'
}

async function chamar() {
  const r = await pedir({ valor: valor.value ?? 0 })
  if (r) mostrarMensagem(r)
}

// A mesma chamada (o link não muda): só mostra a mensagem de novo.
async function reenviar() {
  const r = await pedir({})
  if (!r) return
  if (r.motoboy?.aceito_em) { message.success(`${r.motoboy.nome} já aceitou a corrida`); return }
  mostrarMensagem(r)
}

async function atualizar() {
  const r = await pedir({})
  if (!r) return
  if (r.motoboy?.aceito_em) message.success(`${r.motoboy.nome} aceitou a corrida`)
  else message.info('Ninguém aceitou ainda')
}

async function cancelar() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    const r = await api.delete(`/auth/compras/${props.compraId}/motoboy`)
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? 'Não foi possível cancelar a chamada', { duration: 8000 }); return }
    message.success('Chamada cancelada')
    emit('mudou', null)
  } catch { message.error('Erro de conexão') }
  finally { ocupado.value = false; confirmarCancelar.value = false }
}

async function copiar() {
  try { await navigator.clipboard.writeText(mensagem.value); message.success('Mensagem copiada') }
  catch { message.error('Não foi possível copiar — selecione o texto e copie') }
}
</script>

<style scoped>
.mb { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; margin: 8px 0; }
.mb-ok { color: #63e2b7; font-weight: 600; }
.mb-espera { font-weight: 600; }
.mb-dica { font-size: 0.85rem; opacity: 0.8; }
.mb-rotulo { font-size: 0.9rem; }
.mb-botoes { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.mb-link { color: #70c0e8; text-decoration: underline; }
.mb-modal { display: flex; flex-direction: column; gap: 12px; }
.mb-acoes { display: flex; justify-content: flex-end; align-items: center; gap: 12px; }
.mb-previa { margin: 0; padding: 10px; border-radius: 6px; background: rgba(255, 255, 255, 0.06); white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 0.9rem; }
.mb-zap { color: #70c0e8; font-weight: 600; text-decoration: underline; }
</style>
