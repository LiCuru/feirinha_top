<template>
  <!--
    Nota fiscal do pedido — o mesmo bloco nos dois lados:
      vendedor: estado (não exigida / pendente + motivo / anexada) + input da
                chave (44 dígitos, DV local) + anexar PDF/foto (bucket privado);
      comprador: estado + "Quero nota fiscal" quando `pode_solicitar` (MEI /
                 produtor dispensado), com o texto do plano B.4.
    A trava de entregue/postado é do servidor; aqui só se explica.
  -->
  <div class="nf-bloco" :class="{ 'nf-pendente': dto.exigida && !dto.anexada }">
    <div class="nf-cabeca">
      <span class="nf-titulo">🧾 Nota fiscal</span>
      <n-tag v-if="dto.anexada" size="tiny" type="success" round>anexada</n-tag>
      <n-tag v-else-if="dto.exigida" size="tiny" type="warning" round>pendente</n-tag>
      <n-tag v-else size="tiny" round>não exigida</n-tag>
    </div>

    <!-- Estado -->
    <p v-if="dto.anexada" class="nf-linha">
      <template v-if="dto.chave">
        Chave <code class="nf-chave">{{ formatarChaveNfe(dto.chave) }}</code>
        <n-button size="tiny" quaternary @click="copiarChave">copiar</n-button>
        <span v-if="dto.modelo" class="nf-sub">· modelo {{ dto.modelo }}</span>
      </template>
      <!-- Baixar o arquivo anexado (PDF/foto). Botão com fetch autenticado →
           blob → save: um <a href> puro não carrega o Authorization e o
           bucket é privado — o link antigo "ver arquivo" morria num 401. -->
      <n-button v-if="dto.arquivo_url" size="tiny" quaternary :loading="baixandoArquivo" class="nf-arquivo" data-test="baixar-nota" @click="baixarArquivo">
        📎 baixar nota
      </n-button>
      <span v-if="dto.anexada_em" class="nf-sub">· {{ formatData(dto.anexada_em) }}</span>
    </p>
    <p v-else-if="dto.exigida" class="nf-linha nf-aviso">
      <template v-if="papel === 'vendedor'">{{ dto.mensagem ?? 'A lei exige nota fiscal nesta venda — anexe a chave ou o arquivo' }}</template>
      <template v-else>{{ mensagemComprador }}</template>
      <span v-if="dto.modelo_exigido" class="nf-sub">· comprador CNPJ: NF-e modelo {{ dto.modelo_exigido }}</span>
    </p>
    <p v-else-if="papel === 'comprador' && dto.solicitada_em" class="nf-linha nf-sub">Você pediu a nota em {{ formatData(dto.solicitada_em) }}.</p>
    <p v-else-if="papel === 'comprador' && !dto.pode_solicitar" class="nf-linha nf-sub">
      {{ dto.vendedor_perfil_fiscal === 'nao_contribuinte' ? 'Venda informal (só CPF): não há nota a emitir.' : 'Nota não exigida neste pedido.' }}
    </p>

    <!-- Vendedor: anexar. O formulário (chave + PDF/foto + ajuda) abre pelo
         checkbox "Nota fiscal" que mora NA FILEIRA do workflow do card
         (Pago / Separado / … — prop `formAberto`, controlada pelo chamador);
         o estado (pendente/aviso/anexada) acima é sempre visível. -->
    <div v-if="papel === 'vendedor' && podeAnexar && formAberto" class="nf-form">
      <n-input
        :value="chaveInput"
        size="small"
        :input-props="{ inputmode: 'numeric' }"
        placeholder="Chave de acesso (44 dígitos)"
        :disabled="enviando"
        :status="erroChave ? 'error' : undefined"
        @update:value="(v: string) => chaveInput = somenteDigitosChave(v)"
      />
      <span v-if="erroChave" class="nf-erro">{{ erroChave }}</span>
      <div class="nf-acoes">
        <n-button size="small" type="primary" :loading="enviando" :disabled="!chaveInput || !!erroChave" @click="enviarChave">
          {{ dto.chave ? 'Trocar chave' : 'Anexar chave' }}
        </n-button>
        <input :id="inputId" type="file" accept="image/*,application/pdf" style="display:none" :disabled="enviando" @change="onPick" />
        <n-button size="small" tertiary tag="label" :for="inputId" :loading="enviando" :disabled="enviando">
          📎 {{ dto.tem_arquivo ? 'Trocar PDF/foto' : 'Anexar PDF/foto' }}
        </n-button>
      </div>
      <span v-if="erroServidor" class="nf-erro">{{ erroServidor }}</span>
      <details class="nf-ajuda">
        <summary>O que é a chave de acesso?</summary>
        Toda nota eletrônica sai com uma chave de 44 dígitos, impressa no DANFE/cupom e no PDF — é o
        "número" da nota em versão longa. É pública, não é segredo. Ao anexar o PDF ou uma foto da
        nota, a chave é lida automaticamente (do texto, do código de barras ou do QR) sempre que
        possível — cole aqui só se a leitura não der certo. O site nunca pede
        certificado digital nem senha da SEFAZ.
        <router-link :to="{ name: 'ajuda-nota-fiscal' }">Saiba mais</router-link>
      </details>
    </div>

    <!-- Comprador: pedir -->
    <div v-if="papel === 'comprador' && dto.pode_solicitar" class="nf-form">
      <p class="nf-sub">
        Este vendedor é dispensado de emitir nota para pessoa física, mas você tem direito a pedir.
        Ao pedir, a nota passa a ser obrigatória antes de o pedido ser marcado como entregue.
      </p>
      <n-button size="small" type="primary" secondary :loading="enviando" @click="solicitar">Quero nota fiscal</n-button>
      <span v-if="erroServidor" class="nf-erro">{{ erroServidor }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from '../utils/api'
import { copyText } from '../utils/clipboard'
import { enviarNotaFiscalArquivo, ehTimeout } from '../utils/comprovante'
import { confirmarArquivo } from '../utils/confirmarArquivo'
import { erroChaveNfe, formatarChaveNfe, somenteDigitosChave } from '../utils/chaveNfe'
import { extrairChaveDaNota } from '../utils/chaveDaNota'

export interface NotaFiscalDto {
  exigida: boolean
  motivo: 'correios' | 'perfil' | 'solicitada' | 'comprador_cnpj' | null
  mensagem: string | null
  vendedor_perfil_fiscal: string
  modelo_exigido: '55' | null
  chave: string | null
  modelo: string | null
  tem_arquivo: boolean
  arquivo_url: string | null
  anexada: boolean
  anexada_em: string | null
  solicitada_em: string | null
  pode_solicitar: boolean
}

const props = withDefaults(defineProps<{
  compraId: string
  dto: NotaFiscalDto
  papel: 'vendedor' | 'comprador'
  /** Pedido em estado que aceita anexar (pago/separado/conferido/entregue). */
  podeAnexar?: boolean
  /** Vendedor: o form de anexar/trocar está aberto? (checkbox do chamador). */
  formAberto?: boolean
}>(), { podeAnexar: true, formAberto: false })

const emit = defineEmits<{ (e: 'atualizado', compra: any): void }>()
const message = useMessage()

/** Lado comprador: a mesma regra, na voz de quem compra (não "anexe"). */
const mensagemComprador = computed(() => {
  switch (props.dto.motivo) {
    case 'correios': return 'Envio pelos Correios: a lei exige nota fiscal nesta venda — o vendedor deve anexá-la.'
    case 'comprador_cnpj': return 'Compra em nome de empresa: a lei exige NF-e (modelo 55) — o vendedor deve anexá-la.'
    case 'solicitada': return 'Você pediu a nota — o vendedor deve anexá-la a este pedido.'
    default: return 'Este vendedor é obrigado a emitir nota fiscal — ela deve ser anexada a este pedido.'
  }
})

const chaveInput = ref('')
const enviando = ref(false)
const erroServidor = ref<string | null>(null)
const inputId = computed(() => `nf-arquivo-${props.compraId}`)
const erroChave = computed(() => erroChaveNfe(chaveInput.value))
/** Download autenticado do arquivo da nota (bucket privado — só via api). */
const baixandoArquivo = ref(false)
async function baixarArquivo() {
  if (!props.dto.arquivo_url || baixandoArquivo.value) return
  baixandoArquivo.value = true
  try {
    const r = await api.get(props.dto.arquivo_url)
    if (!r.ok) { message.error('Não foi possível baixar a nota'); return }
    const blob = await r.blob()
    const ext = blob.type === 'application/pdf' ? 'pdf' : blob.type === 'image/png' ? 'png' : 'jpg'
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `nota-fiscal-${props.compraId}.${ext}`
    document.body.appendChild(a)
    a.click()
    a.remove()
    // Revoga depois de o navegador ter iniciado o download.
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  } catch { message.error('Erro de conexão') }
  finally { baixandoArquivo.value = false }
}

function formatData(s: string) {
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('pt-BR')
}

async function copiarChave() {
  if (!props.dto.chave) return
  await copyText(props.dto.chave)
  message.success('Chave copiada')
}

async function enviarChave() {
  if (!chaveInput.value || erroChave.value) return
  enviando.value = true
  erroServidor.value = null
  try {
    const r = await api.post(`/auth/compras/${props.compraId}/nota-fiscal`, { chave: chaveInput.value })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { erroServidor.value = data?.error ?? 'Não foi possível anexar a chave'; return }
    chaveInput.value = ''
    message.success('Chave da nota anexada — o comprador foi avisado')
    emit('atualizado', data)
  } catch { erroServidor.value = 'Erro de conexão' }
  finally { enviando.value = false }
}

async function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!(await confirmarArquivo(file, { titulo: 'Anexar esta nota fiscal?', confirmar: 'É esta, anexar' }))) { input.value = ''; return }
  enviando.value = true
  erroServidor.value = null
  try {
    // Chave: a que o vendedor digitou vence; senão, tenta LER do próprio
    // arquivo (texto do PDF, código de barras/QR da foto) — ninguém deveria
    // ter que digitar 44 dígitos que já estão no que acabou de anexar.
    const digitada = chaveInput.value && !erroChave.value ? chaveInput.value : null
    const lida = digitada ? null : await extrairChaveDaNota(file)
    let r = await enviarNotaFiscalArquivo(props.compraId, file, digitada ?? lida)
    let data = await r.json().catch(() => ({}))
    // A chave LIDA foi recusada (emitente/UF/modelo…)? O anexo do arquivo não
    // pode pagar por uma leitura ruim: reenvia só o arquivo e explica.
    let avisoChaveLida: string | null = null
    if (!r.ok && lida) {
      avisoChaveLida = data?.error ?? 'a chave lida no arquivo não passou na validação'
      r = await enviarNotaFiscalArquivo(props.compraId, file, null)
      data = await r.json().catch(() => ({}))
    }
    if (!r.ok) { erroServidor.value = data?.error ?? 'Não foi possível enviar a nota'; return }
    chaveInput.value = ''
    if (avisoChaveLida) {
      message.warning(`Nota anexada. A chave lida no arquivo foi recusada (${avisoChaveLida}) — confira e cole a chave manualmente.`, { duration: 8000 })
    } else if (lida) {
      message.success(`Nota fiscal anexada — chave ${formatarChaveNfe(lida)} lida do arquivo. O comprador foi avisado.`)
    } else {
      message.success('Nota fiscal anexada — o comprador foi avisado')
    }
    emit('atualizado', data)
  } catch (err) {
    erroServidor.value = ehTimeout(err) ? 'O envio demorou demais — tente de novo' : 'Erro ao enviar a nota'
  } finally {
    enviando.value = false
    input.value = ''
  }
}

async function solicitar() {
  enviando.value = true
  erroServidor.value = null
  try {
    const r = await api.post(`/auth/compras/${props.compraId}/solicitar-nota`, {})
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { erroServidor.value = data?.error ?? 'Não foi possível pedir a nota'; return }
    message.success('Pedido de nota enviado ao vendedor')
    emit('atualizado', data)
  } catch { erroServidor.value = 'Erro de conexão' }
  finally { enviando.value = false }
}
</script>

<style scoped>
/* O card do pedido herda color preto do container; o tema é escuro — cor explícita. */
.nf-bloco { border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 8px; padding: 8px 10px; margin-top: 8px; display: flex; flex-direction: column; gap: 6px; font-size: 0.85rem; color: #ddd; background: rgba(255, 255, 255, 0.04); }
.nf-pendente { border-color: #f0a020; background: rgba(240, 160, 32, 0.12); }
.nf-pendente .nf-aviso { color: #f5b350; }
.nf-chave { color: inherit; }
.nf-cabeca { display: flex; align-items: center; gap: 8px; }
.nf-titulo { font-weight: 600; }
.nf-linha { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.nf-aviso { color: #f5b350; }
.nf-sub { color: #777; font-size: 0.78rem; }
.nf-chave { font-size: 0.78rem; word-break: break-all; }
.nf-form { display: flex; flex-direction: column; gap: 6px; }
.nf-acoes { display: flex; gap: 8px; flex-wrap: wrap; }
.nf-erro { color: #d03050; font-size: 0.78rem; }
.nf-ajuda { font-size: 0.78rem; color: #666; }
.nf-ajuda summary { cursor: pointer; }
</style>
