<template>
  <!--
    Confirmação de "comprar em nome do grupo" (plano C.3, item 2). É
    confirmação de ATO, não porta trancada — por isso modal, e só abre para
    quem tem `compras/gerenciar` (quem não tem vê o GrupoAcessoPainel no
    checkout, não isto).

    Três pré-requisitos, todos mostrados aqui antes de qualquer chamada ao
    servidor: CNPJ do grupo (a nota sai para ele), um endereço do grupo (a
    entrega é no grupo, nunca na pessoa) e nenhum item de vendedor informal
    (quem não emite nota não pode vender a CNPJ). "Continuar como grupo" só
    habilita com os três; sem CNPJ/endereço o modal aponta para o perfil do
    grupo (link só para quem pode editá-lo); itens informais têm [Remover e
    continuar] / [Comprar como pessoa].

    Erros 422 do checkout (o servidor é quem decide: auto-compra, CNPJ
    removido entre a abertura e o clique…) voltam para `erro` e aparecem
    inline, não como toast genérico.
  -->
  <n-modal :show="show" preset="card" style="width: 92vw; max-width: 460px;" title="Comprar em nome do grupo" @update:show="(v: boolean) => !v && emit('cancelar')">
    <p class="ccg-texto">
      <strong>Você está comprando em nome do grupo {{ nomeGrupo }}.</strong>
      O pedido, a nota fiscal e os comprovantes ficam no grupo, visíveis para
      quem tem acesso a <em>compras</em>. Seu nome fica registrado como quem fez
      a compra. Comprar como grupo exige o <strong>CNPJ</strong> do grupo — a
      nota fiscal sai para ele.
    </p>

    <!-- CNPJ -->
    <div class="ccg-bloco" data-test="bloco-cnpj">
      <n-tag v-if="cnpjFormatado" type="success" size="small" round>CNPJ {{ cnpjFormatado }} ✓</n-tag>
      <template v-else>
        <n-tag type="warning" size="small" round>⚠ Este grupo ainda não tem CNPJ cadastrado</n-tag>
        <p class="ccg-sub">
          Peça a quem gerencia o perfil do grupo para preencher o cadastro fiscal.
          <router-link v-if="grupo.perfil_gerenciar" :to="`/grupos/${grupo.id}/perfil`" data-test="link-perfil">Ir ao perfil do grupo</router-link>
        </p>
      </template>
    </div>

    <!-- Endereço do grupo -->
    <div class="ccg-bloco" data-test="bloco-endereco">
      <label class="campo-label">Endereço de entrega (do grupo)</label>
      <n-spin v-if="carregandoEnderecos" size="small" />
      <n-select
        v-else-if="enderecos.length"
        :value="enderecoSel"
        :options="enderecoOptions"
        placeholder="escolha um endereço do grupo"
        data-test="select-endereco"
        @update:value="(v: string | null) => (enderecoSel = v)"
      />
      <template v-else>
        <n-tag type="warning" size="small" round>⚠ O grupo não tem endereço cadastrado</n-tag>
        <p class="ccg-sub">
          A compra do grupo é entregue no endereço do grupo, não no seu.
          <router-link v-if="grupo.perfil_gerenciar" :to="`/grupos/${grupo.id}/perfil`">Cadastrar endereço no perfil do grupo</router-link>
        </p>
      </template>
    </div>

    <!-- Itens de vendedor informal -->
    <div v-if="itensInformais.length" class="ccg-bloco" data-test="bloco-informais">
      <n-alert type="warning" :show-icon="false">
        Estes itens não podem ser comprados em nome de empresa (o vendedor não emite nota fiscal):
        <ul class="ccg-lista">
          <li v-for="i in itensInformais" :key="i.varianteId">{{ i.titulo }}</li>
        </ul>
      </n-alert>
      <n-space size="small" style="margin-top: 8px;">
        <n-button size="small" :loading="removendo" data-test="btn-remover" @click="emit('remover-informais')">Remover e continuar</n-button>
        <n-button size="small" tertiary data-test="btn-como-pessoa" @click="emit('comprar-como-pessoa')">Comprar como pessoa</n-button>
      </n-space>
    </div>

    <n-alert v-if="erro" type="error" :show-icon="false" style="margin-top: 8px;" data-test="erro-servidor">{{ erro }}</n-alert>

    <template #footer>
      <n-space justify="end" size="small">
        <n-button @click="emit('cancelar')">Cancelar</n-button>
        <n-button type="primary" :disabled="!podeContinuar" data-test="btn-continuar" @click="continuar">Continuar como grupo</n-button>
      </n-space>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { NModal, NTag, NSelect, NSpin, NAlert, NSpace, NButton } from 'naive-ui'
import { api } from '../utils/api'
import { somenteDigitos, formatarCnpj } from '../utils/documentosFiscais'
import type { GrupoComprador } from './ComprarComoSeletor.vue'

export interface ItemInformal { varianteId: string; titulo: string }
interface EnderecoGrupo { id: string; cep: string; logradouro: string | null; bairro: string | null; localidade: string | null; uf: string | null; principal?: boolean }

const props = defineProps<{
  show: boolean
  grupo: GrupoComprador
  itensInformais: ItemInformal[]
  /** Mensagem 422 do servidor, mostrada inline. */
  erro?: string | null
  removendo?: boolean
}>()
const emit = defineEmits<{
  (e: 'cancelar'): void
  (e: 'continuar', payload: { grupoId: string; enderecoId: string }): void
  (e: 'remover-informais'): void
  (e: 'comprar-como-pessoa'): void
}>()

const nomeGrupo = computed(() => props.grupo.nome ?? props.grupo.username_slug ?? 'do grupo')
const cnpjFormatado = computed(() => {
  const d = somenteDigitos(props.grupo.cnpj)
  return d.length === 14 ? formatarCnpj(d) : null
})

const enderecos = ref<EnderecoGrupo[]>([])
const enderecoSel = ref<string | null>(null)
const carregandoEnderecos = ref(false)
function enderecoLabel(e: EnderecoGrupo): string {
  const cidade = e.localidade && e.uf ? `${e.localidade}/${e.uf}` : e.localidade ?? ''
  const base = [e.logradouro, e.bairro, cidade].filter(Boolean).join(', ') || e.cep
  return e.principal ? `${base} (principal)` : base
}
const enderecoOptions = computed(() => enderecos.value.map((e) => ({ label: enderecoLabel(e), value: e.id })))

async function carregarEnderecos() {
  carregandoEnderecos.value = true
  try {
    const r = await api.get(`/auth/grupos/${props.grupo.id}/enderecos`)
    const lista: EnderecoGrupo[] = r.ok ? await r.json() : []
    enderecos.value = Array.isArray(lista) ? lista : []
    // Principal pré-selecionado; senão o primeiro.
    const principal = enderecos.value.find((e) => e.principal) ?? enderecos.value[0] ?? null
    enderecoSel.value = principal?.id ?? null
  } catch {
    enderecos.value = []
    enderecoSel.value = null
  } finally {
    carregandoEnderecos.value = false
  }
}

watch(() => [props.show, props.grupo.id] as const, ([show]) => { if (show) void carregarEnderecos() }, { immediate: true })

const podeContinuar = computed(() => !!cnpjFormatado.value && !!enderecoSel.value && props.itensInformais.length === 0)

function continuar() {
  if (!podeContinuar.value || !enderecoSel.value) return
  emit('continuar', { grupoId: props.grupo.id, enderecoId: enderecoSel.value })
}
</script>

<style scoped>
.ccg-texto { font-size: 0.9rem; line-height: 1.45; margin: 0 0 12px; }
.ccg-bloco { margin-bottom: 12px; }
.ccg-sub { font-size: 0.8rem; opacity: 0.85; margin: 6px 0 0; }
.ccg-lista { margin: 6px 0 0 18px; padding: 0; }
.campo-label { display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 6px; }
</style>
