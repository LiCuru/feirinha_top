<template>
  <!--
    Bloco do checkout sob a LENTE do grupo: a compra é em nome do grupo
    porque a lente diz — não há "Comprar como", não há confirmação. O bloco
    só mostra o que a compra em nome de empresa exige, todo inline, antes de
    qualquer chamada ao servidor:

      · CNPJ do grupo (a NF-e sai para ele — nota obrigatória, sem opção);
      · um endereço DO GRUPO (a entrega é no grupo, nunca na pessoa);
      · nenhum item de vendedor informal (quem não emite nota não vende a
        CNPJ) — com [Remover] no lugar do antigo "Comprar como pessoa", que
        sob a lente não existe: para comprar como pessoa, sai-se da lente.

    `update:pronto` diz ao chamador se o botão de fechar pode habilitar;
    `update:enderecoId` entrega o endereço do grupo que vai no checkout.
    Erros 422/403 do servidor voltam por `erro` e aparecem inline.
  -->
  <div class="cpg" data-test="compra-pelo-grupo">
    <p class="cpg-texto">
      <strong>Comprando em nome do grupo {{ nomeGrupo }}.</strong>
      O pedido, a nota fiscal e os comprovantes ficam no grupo, visíveis para
      quem tem acesso a <em>compras</em>; seu nome fica registrado como quem
      fez a compra. Compra no CNPJ exige <strong>nota fiscal (NF-e)</strong> de
      cada vendedor — não é opcional.
    </p>

    <!-- CNPJ -->
    <div class="cpg-bloco" data-test="bloco-cnpj">
      <n-tag v-if="cnpjFormatado" type="success" size="small" round>CNPJ {{ cnpjFormatado }} ✓</n-tag>
      <template v-else>
        <n-tag type="warning" size="small" round>⚠ Este grupo ainda não tem CNPJ cadastrado</n-tag>
        <p class="cpg-sub">
          Sem CNPJ o grupo não compra: a nota fiscal sai para ele. Peça a quem gerencia o perfil do grupo para preencher o cadastro fiscal.
          <router-link v-if="grupo.perfil_gerenciar" :to="`/grupos/${grupo.id}/perfil`" data-test="link-perfil">Ir ao perfil do grupo</router-link>
        </p>
      </template>
    </div>

    <!-- Endereço do grupo -->
    <div class="cpg-bloco" data-test="bloco-endereco">
      <label class="campo-label">Entrega no endereço do grupo</label>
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
        <p class="cpg-sub">
          A compra do grupo é entregue no endereço do grupo, não no seu.
          <router-link v-if="grupo.perfil_gerenciar" :to="`/grupos/${grupo.id}/perfil`">Cadastrar endereço no perfil do grupo</router-link>
        </p>
      </template>
    </div>

    <!-- Itens de vendedor informal -->
    <div v-if="itensInformais.length" class="cpg-bloco" data-test="bloco-informais">
      <n-alert type="warning" :show-icon="false">
        Estes itens não podem ser comprados em nome de empresa (o vendedor não emite nota fiscal):
        <ul class="cpg-lista">
          <li v-for="i in itensInformais" :key="i.varianteId">{{ i.titulo }}</li>
        </ul>
      </n-alert>
      <n-space size="small" style="margin-top: 8px;">
        <n-button size="small" :loading="removendo" data-test="btn-remover" @click="emit('remover-informais')">Remover do carrinho</n-button>
      </n-space>
    </div>

    <n-alert v-if="erro" type="error" :show-icon="false" style="margin-top: 8px;" data-test="erro-servidor">{{ erro }}</n-alert>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { NTag, NSelect, NSpin, NAlert, NSpace, NButton } from 'naive-ui'
import { api } from '../utils/api'
import { somenteDigitos, formatarCnpj } from '../utils/documentosFiscais'

export interface GrupoComprador {
  id: string
  nome: string | null
  username_slug: string | null
  /** CNPJ cru ou formatado, como vem de GET /auth/grupos; null = sem CNPJ. */
  cnpj: string | null
  /** Nível da pessoa em `compras` neste grupo (GET /auth/grupos). */
  compras_acesso: 'gerenciar' | 'visualizar' | null
  /** Pode editar o perfil do grupo (link "Ir ao perfil do grupo"). */
  perfil_gerenciar: boolean
}
export interface ItemInformal { varianteId: string; titulo: string }
interface EnderecoGrupo { id: string; cep: string; logradouro: string | null; bairro: string | null; localidade: string | null; uf: string | null; principal?: boolean }

const props = defineProps<{
  grupo: GrupoComprador
  itensInformais: ItemInformal[]
  /** Mensagem 422/403 do servidor, mostrada inline. */
  erro?: string | null
  removendo?: boolean
}>()
const emit = defineEmits<{
  (e: 'update:enderecoId', v: string | null): void
  (e: 'update:pronto', v: boolean): void
  (e: 'remover-informais'): void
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

watch(() => props.grupo.id, () => { void carregarEnderecos() }, { immediate: true })
watch(enderecoSel, (v) => emit('update:enderecoId', v), { immediate: true })

/** Os três pré-requisitos batem? O chamador habilita o fechar por aqui. */
const pronto = computed(() => !!cnpjFormatado.value && !!enderecoSel.value && props.itensInformais.length === 0)
watch(pronto, (v) => emit('update:pronto', v), { immediate: true })
</script>

<style scoped>
.cpg { margin-bottom: 12px; }
.cpg-texto { font-size: 0.9rem; line-height: 1.45; margin: 0 0 12px; }
.cpg-bloco { margin-bottom: 12px; }
.cpg-sub { font-size: 0.8rem; opacity: 0.85; margin: 6px 0 0; }
.cpg-lista { margin: 6px 0 0 18px; padding: 0; }
.campo-label { display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 6px; }
</style>
