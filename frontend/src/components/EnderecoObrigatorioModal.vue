<template>
  <!--
    Porta do carrinho (2026-10-10). Sem endereço cadastrado, este modal abre
    POR CIMA do carrinho (o carrinho fica visível atrás) com o aviso e os
    campos para cadastrar; só sai da frente depois que a pessoa cadastra ou
    fecha. O endereço é obrigatório mesmo na retirada — é por ele que o
    sistema confere se cada vendedor entrega ou aceita retirada na região da
    pessoa (o servidor recusa a compra sem endereco_id).

    WhatsApp (2026-10-11): sem chat interno, é por ele que o vendedor combina
    a entrega. A mesma porta pede o número quando a pessoa ainda não tem um
    (`precisaWhatsapp`); com endereço já cadastrado só a parte do WhatsApp
    aparece. O servidor recusa a compra de quem não tem número.

    CPF (2026-11-22): a mesma porta pede o CPF de quem ainda não informou
    (`precisaCpf`). Ele é gravado em cada pedido e fica com a venda pelo prazo
    fiscal: é o que quem vende precisa para a nota e para a declaração. O
    servidor recusa a compra pessoal de quem não tem CPF.

    Nome (2026-11-22): a mesma porta pede o nome de quem ainda não tem
    (`precisaNome`) — conta criada por e-mail nasce sem. O servidor recusa a
    compra de quem não tem nome.

    Nome que veio do Google (2026-11-23): quem entra com Google já chega com
    o nome do perfil de lá, e a porta pulava o campo — a pessoa nunca via que
    nome ia no pedido. Agora, na primeira compra (enquanto falta o CPF), o
    campo aparece já preenchido com o nome da conta (`nomeAtual`) para ela
    conferir ou corrigir. Sem mudança, nada é regravado.

    UM botão só (2026-10-11): com dois botões ("Adicionar WhatsApp" e
    "Adicionar endereço") a pessoa clicava num e achava que tinha acabado. O
    botão grava o que falta, na ordem WhatsApp → endereço; o endereço passa
    pela confirmação por extenso antes de gravar (o WhatsApp vai junto no
    texto da confirmação).

    O formulário é o mesmo do "+ Endereço" do perfil (CEP → busca → prévia),
    reduzido ao essencial, para a pessoa não ter que sair do Mercado. Fechar
    (X, fora do modal ou Voltar) é permitido: o carrinho atrás continua com
    o aviso e sem o botão de finalizar.

    z-index fixo acima do padrão dos modais (2000+): o carrinho e a porta
    podem ligar no mesmo tick, e este tem que ficar na frente.

    Teclado do celular (2026-10-11): no navegador do Instagram (e em WebViews
    em geral) a página NÃO encolhe quando o teclado abre, e um modal centrado
    ficava com o campo escondido atrás do teclado. Duas medidas: (1) o cartão
    fica ancorado no TOPO (`align-self`/`margin` sobrescrevem o centrado do
    Naive) e os campos ficam logo abaixo do título, em bloco compacto; (2)
    `visualViewport` diz quanto o teclado tomou da tela — se o campo em foco
    ficar abaixo dessa linha, o cartão inteiro sobe (translateY) o suficiente
    para o campo aparecer, e volta quando o teclado fecha.
  -->
  <n-modal :mask-closable="false"
    :show="show"
    preset="card"
    :title="titulo"
    class="eo-modal"
    style="width: 92vw; max-width: 460px; align-self: flex-start; margin: 12px auto auto;"
    :content-style="{ padding: '12px 20px 18px' }"
    :z-index="3000"
    @update:show="(v: boolean) => emit('update:show', v)"
    @after-enter="ligarTeclado"
    @after-leave="desligarTeclado"
  >
    <div class="eo-form" data-test="porta-do-carrinho" @focusin="onFocoNoCampo" @focusout="onFocoSaiu">
      <p class="eo-texto" data-test="eo-texto">{{ texto }}</p>

      <template v-if="precisaNome">
        <n-input
          :value="nome"
          placeholder="Nome completo"
          maxlength="255"
          :disabled="salvando"
          :input-props="{ autocomplete: 'name' }"
          data-test="eo-nome"
          @update:value="(v: string) => { nome = v; erroNome = null }"
        />
        <p v-if="erroNome" class="eo-erro" data-test="eo-nome-erro">{{ erroNome }}</p>
      </template>

      <template v-if="precisaCpf">
        <!-- inputmode=numeric: CPF é só dígitos. Máscara progressiva
             000.000.000-00; vai para o servidor só os dígitos. -->
        <n-input
          :value="cpf"
          placeholder="CPF — ex: 000.000.000-00"
          maxlength="14"
          :disabled="salvando"
          :input-props="{ inputmode: 'numeric', autocomplete: 'off' }"
          data-test="eo-cpf"
          @update:value="onCpfInput"
        />
        <p class="eo-hint" data-test="eo-cpf-porque">
          O CPF fica no pedido: quem vende usa para emitir a nota fiscal e declarar a venda.
        </p>
        <p v-if="erroCpf" class="eo-erro" data-test="eo-cpf-erro">{{ erroCpf }}</p>
      </template>

      <template v-if="precisaWhatsapp">
        <!-- inputmode=tel: o celular abre o teclado de telefone. Máscara
             progressiva (DD) NNNNN-NNNN; vai para o servidor só os dígitos. -->
        <n-input
          :value="whatsapp"
          placeholder="WhatsApp — ex: (43) 99999-0000"
          maxlength="20"
          :disabled="salvando"
          :input-props="{ inputmode: 'tel', autocomplete: 'tel' }"
          data-test="eo-whatsapp"
          @update:value="onWhatsappInput"
        />
        <p v-if="erroWhatsapp" class="eo-erro" data-test="eo-whatsapp-erro">{{ erroWhatsapp }}</p>
      </template>

      <template v-if="precisaEndereco">
        <!-- inputmode=numeric: CEP é só dígitos, o celular abre o teclado numérico. -->
        <n-input
          :value="form.cep"
          placeholder="CEP — ex: 01001-000"
          maxlength="9"
          :disabled="salvando || buscandoCep"
          :input-props="{ inputmode: 'numeric', autocomplete: 'postal-code' }"
          data-test="eo-cep"
          @update:value="onCepInput"
          @blur="buscarPreview"
        />
        <div v-if="preview" class="eo-hint" data-test="eo-preview">{{ preview }}</div>
        <n-input
          v-model:value="form.complemento"
          placeholder="Complemento (opcional)"
          maxlength="255"
          :disabled="salvando"
        />
        <p v-if="erro" class="eo-erro" data-test="eo-erro">{{ erro }}</p>
      </template>

      <!-- Mesmo esquema do "Pagar com PIX" do carrinho: fundo preto, letras e
           borda azuis (info ghost), largura do texto, centrado. -->
      <n-button
        type="info"
        ghost
        size="small"
        class="cta-pix"
        data-test="eo-adicionar"
        :loading="salvando"
        :disabled="!podeEnviar"
        @click="confirmarOuEnviar"
      >
        {{ rotuloBotao }}
      </n-button>
    </div>
  </n-modal>

  <!-- Confirmação antes de gravar (2026-10-10): mostra o endereço por extenso
       com o complemento (e o WhatsApp, quando vai junto), para a pessoa
       conferir o que vai ficar no cadastro. Só o "Cadastrar" chama a API.
       z-index acima do modal da porta. Voltar do celular fecha só este
       diálogo (useBackButtonClose). "Cadastrar" no mesmo esquema do "Pagar
       com PIX" (info ghost, fundo preto) — via props, porque o diálogo é
       teleportado e o CSS scoped deste componente não chega nele. -->
  <n-modal :mask-closable="false"
    v-model:show="confirmando"
    preset="dialog"
    type="info"
    :title="precisaWhatsapp || precisaCpf || precisaNome ? 'Confirmar cadastro?' : 'Confirmar endereço?'"
    :content="textoConfirmacao"
    positive-text="Cadastrar"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'info', ghost: true, size: 'small', style: 'background-color: rgb(24, 24, 28)', loading: salvando, disabled: salvando }"
    :z-index="3100"
    data-test="eo-confirmar"
    @positive-click="submeter"
  />
</template>

<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { NModal, NInput, NButton } from 'naive-ui'
import { api } from '../utils/api'
import { useBackButtonClose } from '../utils/backButtonClose'
import { mascaraCep, mascaraTelefone } from '../utils/contatoFormat'
import { isValidCpf, mascararCpfInput, somenteDigitos } from '../utils/documentosFiscais'
import { formatEndereco, type EnderecoItem, type WhatsItem } from '../utils/useGrupoContatos'

const props = withDefaults(defineProps<{
  show: boolean
  /** Pede o endereço (padrão). false = a pessoa já tem endereço. */
  precisaEndereco?: boolean
  /** Pede também o WhatsApp (a pessoa ainda não tem número cadastrado). */
  precisaWhatsapp?: boolean
  /** Pede também o CPF (a pessoa ainda não informou). */
  precisaCpf?: boolean
  /** Pede também o nome (a conta ainda não tem, ou é a primeira compra). */
  precisaNome?: boolean
  /** Nome que a conta já tem (ex.: veio do Google) — o campo abre com ele. */
  nomeAtual?: string
}>(), { precisaEndereco: true, precisaWhatsapp: false, precisaCpf: false, precisaNome: false, nomeAtual: '' })
const emit = defineEmits<{
  (e: 'update:show', v: boolean): void
  /** Endereço criado no servidor — o pai o adiciona à lista e abre o carrinho. */
  (e: 'adicionado', endereco: EnderecoItem): void
  /** WhatsApp criado no servidor — o pai o adiciona à lista. */
  (e: 'whatsapp-adicionado', whatsapp: WhatsItem): void
  /** CPF gravado no servidor (só dígitos) — o pai deixa de pedir. */
  (e: 'cpf-adicionado', cpf: string): void
  /** Nome gravado no servidor — o pai deixa de pedir. */
  (e: 'nome-adicionado', nome: string): void
}>()

/** "nome, CPF, WhatsApp e endereço" — só o que falta, na ordem dos campos. */
const oQueFalta = computed(() => {
  const partes = [props.precisaNome ? 'nome' : null, props.precisaCpf ? 'CPF' : null, props.precisaWhatsapp ? 'WhatsApp' : null, props.precisaEndereco ? 'endereço' : null].filter(Boolean) as string[]
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}` : partes[0] ?? ''
})
/** Mais de um item entre os que entraram em 22/11 (nome, CPF) e os antigos. */
const variosItens = computed(() => [props.precisaNome, props.precisaCpf, props.precisaWhatsapp, props.precisaEndereco].filter(Boolean).length > 1)
const titulo = computed(() => {
  if (props.precisaNome || props.precisaCpf) {
    if (variosItens.value) return `${oQueFalta.value[0].toUpperCase()}${oQueFalta.value.slice(1)}`
    return props.precisaNome ? 'Nome para o pedido' : 'CPF para o pedido'
  }
  if (props.precisaEndereco && props.precisaWhatsapp) return 'WhatsApp e endereço'
  if (props.precisaWhatsapp) return 'WhatsApp para o pedido'
  return 'Endereço de entrega'
})
const texto = computed(() => {
  if (props.precisaNome || props.precisaCpf) {
    if (variosItens.value) return `Para comprar, informe ${oQueFalta.value}`
    return props.precisaNome ? 'Para comprar, informe seu nome — é ele que aparece no pedido para quem vende' : 'Para comprar, informe seu CPF'
  }
  if (props.precisaEndereco && props.precisaWhatsapp) return 'Para comprar, informe seu WhatsApp (é por ele que o vendedor combina a entrega) e seu endereço de entrega'
  if (props.precisaWhatsapp) return 'Informe seu WhatsApp para o vendedor combinar a entrega com você'
  return 'Adicione seu endereço para poder receber delivery'
})
const rotuloBotao = computed(() => {
  if (props.precisaNome || props.precisaCpf) {
    if (variosItens.value) return `Cadastrar ${oQueFalta.value}`
    return props.precisaNome ? 'Salvar nome' : 'Salvar CPF'
  }
  if (props.precisaEndereco && props.precisaWhatsapp) return 'Cadastrar WhatsApp e endereço'
  if (props.precisaWhatsapp) return 'Adicionar WhatsApp'
  return 'Adicionar endereço'
})

// ── Nome ──
// Começa com o nome que a conta já tem (vazio quando não tem).
const nome = ref(props.nomeAtual.trim())
const erroNome = ref<string | null>(null)
// Mesma regra do servidor: ao menos 2 caracteres.
const nomeValido = computed(() => nome.value.trim().length >= 2)

// ── CPF ──
const cpf = ref('')
const erroCpf = ref<string | null>(null)
const cpfDigitos = computed(() => somenteDigitos(cpf.value))
const cpfValido = computed(() => isValidCpf(cpfDigitos.value))
function onCpfInput(bruto: string) {
  cpf.value = mascararCpfInput(bruto)
  // Onze dígitos que não fecham a conta: avisa na hora, sem esperar o botão.
  erroCpf.value = cpfDigitos.value.length === 11 && !cpfValido.value ? 'CPF inválido (confira os dígitos)' : null
}

// ── WhatsApp ──
const whatsapp = ref('')
const erroWhatsapp = ref<string | null>(null)
const whatsappDigitos = computed(() => whatsapp.value.replace(/\D/g, ''))
// Mesma regra do servidor: 10 a 13 dígitos.
const whatsappValido = computed(() => whatsappDigitos.value.length >= 10 && whatsappDigitos.value.length <= 13)
function onWhatsappInput(bruto: string) {
  whatsapp.value = mascaraTelefone(bruto)
  erroWhatsapp.value = null
}

// ── Endereço ──
const form = ref({ cep: '', complemento: '' })
const preview = ref<string | null>(null)
const erro = ref<string | null>(null)
const buscandoCep = ref(false)
const salvando = ref(false)
// Diálogo de confirmação — Voltar do celular fecha só ele.
const confirmando = ref(false)
useBackButtonClose(confirmando)
const textoConfirmacao = computed(() => {
  const c = form.value.complemento.trim()
  const partes = [preview.value, c || null, `CEP ${form.value.cep}`]
  if (props.precisaWhatsapp) partes.unshift(`WhatsApp ${whatsapp.value}`)
  if (props.precisaCpf) partes.unshift(`CPF ${cpf.value}`)
  if (props.precisaNome) partes.unshift(nome.value.trim())
  return partes.filter(Boolean).join(' · ')
})

/** O botão único só liga quando TUDO que falta está preenchido e válido. */
const podeEnviar = computed(() =>
  !salvando.value && !buscandoCep.value
  && (!props.precisaNome || nomeValido.value)
  && (!props.precisaCpf || cpfValido.value)
  && (!props.precisaWhatsapp || whatsappValido.value)
  && (!props.precisaEndereco || !!preview.value),
)

// Abrir de novo começa limpo — o rascunho de uma tentativa anterior não
// deve reaparecer.
watch(() => props.show, (aberto) => {
  if (!aberto) return
  form.value = { cep: '', complemento: '' }
  preview.value = null
  erro.value = null
  confirmando.value = false
  whatsapp.value = ''
  erroWhatsapp.value = null
  cpf.value = ''
  erroCpf.value = null
  nome.value = props.nomeAtual.trim()
  erroNome.value = null
})
// O perfil pode chegar com a porta já aberta (ela abre pelo endereço antes):
// preenche o campo se a pessoa ainda não digitou nada.
watch(() => props.nomeAtual, (v) => {
  if (props.show && !nome.value.trim()) nome.value = v.trim()
})

function onCepInput(bruto: string) {
  form.value.cep = mascaraCep(bruto)
  erro.value = null
  const digits = form.value.cep.replace(/\D/g, '')
  if (digits.length === 8) void buscarPreview()
  else preview.value = null
}

/** CEP com 8 dígitos → prévia por extenso (logradouro, bairro, cidade/UF). */
async function buscarPreview() {
  const cep = form.value.cep.replace(/\D/g, '')
  if (cep.length !== 8) { preview.value = null; return }
  buscandoCep.value = true
  try {
    const res = await api.post('/auth/profile/enderecos/preview', { cep })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { preview.value = null; erro.value = data?.error ?? 'CEP não encontrado'; return }
    preview.value = formatEndereco(data)
  } catch {
    preview.value = null
    erro.value = 'Erro de conexão ao buscar CEP'
  } finally {
    buscandoCep.value = false
  }
}

/** Com endereço no pacote, confirma por extenso antes; só WhatsApp grava direto. */
function confirmarOuEnviar() {
  if (!podeEnviar.value) return
  if (props.precisaEndereco) confirmando.value = true
  else void submeter()
}

/** Grava o que falta, na ordem nome → CPF → WhatsApp → endereço. Se o WhatsApp gravar e o
 *  endereço falhar, o pai já recebeu o WhatsApp (a parte dele some daqui) e
 *  o erro do endereço fica à vista para tentar de novo. */
async function submeter() {
  if (salvando.value) return
  salvando.value = true
  erro.value = null
  erroWhatsapp.value = null
  erroCpf.value = null
  erroNome.value = null
  try {
    if (props.precisaNome) {
      // Mesma rota do nome do perfil. Nome conferido sem mudança não é
      // regravado (o histórico de nomes não ganha linha repetida).
      if (nome.value.trim() !== props.nomeAtual.trim()) {
        const res = await api.put('/auth/profile/nome', { nome: nome.value.trim() })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) { erroNome.value = data?.error ?? 'Erro ao salvar o nome'; return }
      }
      emit('nome-adicionado', nome.value.trim())
    }
    if (props.precisaCpf) {
      // Mesma rota do CPF do perfil: valida os dígitos e recusa CPF que já
      // está em outra conta.
      const res = await api.put('/auth/profile/recebimento', { cpf: cpfDigitos.value })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { erroCpf.value = data?.error ?? 'Erro ao salvar o CPF'; return }
      emit('cpf-adicionado', cpfDigitos.value)
    }
    if (props.precisaWhatsapp) {
      // Número do pedido é dado privado — nunca vai para o perfil público.
      const res = await api.post('/auth/profile/whatsapp', { whatsapp_number: whatsappDigitos.value, publico: false })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { erroWhatsapp.value = data?.error ?? 'Erro ao adicionar WhatsApp'; return }
      emit('whatsapp-adicionado', data.whatsapp as WhatsItem)
    }
    if (props.precisaEndereco) {
      const res = await api.post('/auth/profile/enderecos', {
        cep: form.value.cep.replace(/\D/g, ''),
        complemento: form.value.complemento.trim() || undefined,
        // Endereço de entrega é dado privado — nunca vai para o perfil público.
        publico: false,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { erro.value = data?.error ?? 'Erro ao adicionar endereço'; return }
      emit('adicionado', data.endereco as EnderecoItem)
    }
  } catch {
    if (props.precisaNome && !erroNome.value) erroNome.value = 'Erro de conexão'
    else if (props.precisaCpf && !erroCpf.value) erroCpf.value = 'Erro de conexão'
    else if (props.precisaWhatsapp && !erroWhatsapp.value) erroWhatsapp.value = 'Erro de conexão'
    else erro.value = 'Erro de conexão'
  } finally {
    salvando.value = false
    confirmando.value = false
  }
}

// ── Teclado do celular: o cartão sobe para o campo em foco não ficar atrás ──
// `visualViewport.height` encolhe quando o teclado abre mesmo nas WebViews
// que não redimensionam a página (Instagram). Se a base do campo em foco
// passar dessa linha, o cartão inteiro sobe a diferença; sem foco (ou com o
// teclado fechado) volta ao lugar.
let campoEmFoco: HTMLElement | null = null
function cartao(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.eo-modal')
}
function ajustarAoTeclado() {
  const el = cartao()
  if (!el) return
  const vv = window.visualViewport
  if (!campoEmFoco || !vv) { el.style.transform = ''; return }
  const atual = Number(el.dataset.eoDesloc ?? 0)
  const r = campoEmFoco.getBoundingClientRect()
  // Posição que o campo teria sem o deslocamento atual.
  const baseSemDesloc = r.bottom + atual
  const limite = vv.offsetTop + vv.height - 16
  const desloc = Math.max(0, Math.round(baseSemDesloc - limite))
  el.dataset.eoDesloc = String(desloc)
  el.style.transform = desloc > 0 ? `translateY(-${desloc}px)` : ''
}
function onFocoNoCampo(e: FocusEvent) {
  const alvo = e.target as HTMLElement | null
  if (!alvo || !/^(INPUT|TEXTAREA)$/.test(alvo.tagName)) return
  campoEmFoco = alvo
  // O teclado leva ~300 ms para subir; mede de novo depois disso.
  ajustarAoTeclado()
  window.setTimeout(ajustarAoTeclado, 350)
}
function onFocoSaiu() {
  campoEmFoco = null
  window.setTimeout(ajustarAoTeclado, 100)
}
function ligarTeclado() {
  window.visualViewport?.addEventListener('resize', ajustarAoTeclado)
  window.visualViewport?.addEventListener('scroll', ajustarAoTeclado)
}
function desligarTeclado() {
  window.visualViewport?.removeEventListener('resize', ajustarAoTeclado)
  window.visualViewport?.removeEventListener('scroll', ajustarAoTeclado)
  campoEmFoco = null
}
onBeforeUnmount(desligarTeclado)
</script>

<style scoped lang="sass">
.eo-form
  display: flex
  flex-direction: column
  gap: 10px

.eo-texto
  margin: 0 0 2px
  font-size: 14px
  line-height: 1.35

.eo-hint
  font-size: 13px
  opacity: 0.8

.eo-erro
  margin: 0
  font-size: 13px
  color: #e88080

// Igual ao .cta-pix do Mercado (fundo preto, largura do texto, centrado).
.cta-pix
  display: flex
  margin: 8px auto 0
  width: max-content
  background-color: rgb(24, 24, 28)
</style>
