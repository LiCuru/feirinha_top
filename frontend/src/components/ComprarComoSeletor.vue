<template>
  <!--
    "Comprar como" — o seletor do checkout que decide EM NOME DE QUEM o pedido
    é fechado: a própria pessoa (padrão) ou um dos grupos de que ela é
    membro. Compra em nome do grupo é no CNPJ do grupo, entregue no endereço
    do grupo, com nota em nome do grupo — por isso é um ato explícito aqui,
    nunca herdado da lente.

    Cada grupo mostra o nível da pessoa em `compras` com a mesma linguagem
    das tags de acesso do app (verde = gerenciar, azul = visualizar, vermelho
    = "Você não tem acesso"). O grupo SEM `compras/gerenciar` continua
    selecionável de propósito: escolher é como o membro descobre a porta e
    pede acesso (o chamador mostra o GrupoAcessoPainel no lugar do botão de
    fechar pedido). AcessoTag (fixa no topo da tela) não cabe dentro de uma
    lista — as tags aqui são inline, com o mesmo vocabulário.
  -->
  <div class="comprar-como">
    <label class="campo-label">Comprar como</label>
    <n-radio-group :value="modelValue ?? ''" name="comprar-como" @update:value="onEscolha">
      <n-space vertical size="small">
        <n-radio value="" class="comprar-como-opcao" data-test="opcao-eu">
          Eu ({{ nomePessoa }})
        </n-radio>
        <n-radio
          v-for="g in grupos"
          :key="g.id"
          :value="g.id"
          class="comprar-como-opcao"
          :data-test="`opcao-grupo-${g.id}`"
        >
          <span class="comprar-como-grupo">
            <span class="comprar-como-nome">{{ g.nome ?? g.username_slug ?? 'Grupo' }}</span>
            <n-tag
              size="tiny"
              round
              :type="g.compras_acesso === 'gerenciar' ? 'success' : g.compras_acesso === 'visualizar' ? 'info' : 'error'"
              class="comprar-como-tag"
            >
              {{ g.compras_acesso === 'gerenciar' ? 'compras / gerenciar' : g.compras_acesso === 'visualizar' ? 'compras / visualizar' : 'Você não tem acesso' }}
            </n-tag>
          </span>
        </n-radio>
      </n-space>
    </n-radio-group>
    <p v-if="grupos.length === 0" class="comprar-como-sub">
      Você não participa de nenhum grupo — a compra é sempre no seu nome.
    </p>
  </div>
</template>

<script setup lang="ts">
import { NRadioGroup, NRadio, NSpace, NTag } from 'naive-ui'

export interface GrupoComprador {
  id: string
  nome: string | null
  username_slug: string | null
  /** CNPJ cru ou formatado, como vem de GET /auth/grupos; null = sem CNPJ. */
  cnpj: string | null
  /** Nível da pessoa em `compras` neste grupo (GET /auth/grupos). */
  compras_acesso: 'gerenciar' | 'visualizar' | null
  /** Pode editar o perfil do grupo (link "Ir ao perfil do grupo" no modal). */
  perfil_gerenciar: boolean
}

defineProps<{
  /** `null` = a própria pessoa; senão o id do grupo escolhido. */
  modelValue: string | null
  nomePessoa: string
  grupos: GrupoComprador[]
}>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string | null): void }>()

function onEscolha(v: string) {
  emit('update:modelValue', v === '' ? null : v)
}
</script>

<style scoped>
.comprar-como { margin-bottom: 12px; }
.campo-label { display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 6px; }
.comprar-como-grupo { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.comprar-como-sub { font-size: 0.8rem; opacity: 0.75; margin: 6px 0 0; }
</style>
