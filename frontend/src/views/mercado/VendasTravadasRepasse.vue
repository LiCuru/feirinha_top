<!--
  D171 (2026-12-27): o grupo cobra comissão e não tem dia de repasse. O
  servidor recusa a lista de vendas (REPASSE_NAO_CADASTRADO) e esta tela entra
  no lugar da aba Vendas: a janela explica o que falta e por quê; fechada, a
  explicação curta continua na página, com o mesmo caminho.
-->
<template>
  <div class="painel-venda" data-test="vendas-travadas">
    <n-alert type="warning" title="Vendas travadas: falta o dia do repasse">
      O grupo cobra comissão, mas ainda não disse quando paga quem produziu.
      <div class="acoes">
        <n-button type="info" ghost data-test="vendas-travadas-porque" @click="aberto = true">Por que travou?</n-button>
        <n-button v-if="podeCadastrar" type="primary" @click="cadastrar">Cadastrar o repasse</n-button>
      </div>
    </n-alert>

    <n-modal
      v-model:show="aberto" preset="card" :mask-closable="false" title="Cadastre o dia do repasse"
      style="width: 92vw; max-width: 440px;" data-test="vendas-travadas-modal"
    >
      <p>
        <strong>O que falta:</strong> escolher o dia em que o grupo paga quem produziu, toda semana ou todo mês.
      </p>
      <p>
        <strong>Por quê:</strong> o grupo cobra comissão. A comissão fica com o grupo, e o restante de cada venda é de
        quem produziu. O dinheiro cai inteiro no Pix do grupo, então quem produziu precisa saber quando recebe a sua parte.
      </p>
      <p>
        Com o dia cadastrado, a aba Vendas abre de novo na hora. Enquanto isso, as entregas continuam funcionando em
        <strong>Entregas</strong>.
      </p>
      <p v-if="!podeCadastrar" data-test="vendas-travadas-pedir">
        Quem cadastra é quem administra o grupo ou cuida das finanças dele. Avise essa pessoa.
      </p>
      <div class="acoes fim">
        <n-button quaternary @click="aberto = false">{{ podeCadastrar ? 'Agora não' : 'Entendi' }}</n-button>
        <n-button v-if="podeCadastrar" type="primary" data-test="vendas-travadas-cadastrar" @click="cadastrar">Cadastrar o repasse</n-button>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NAlert, NButton, NModal } from 'naive-ui'
import { grupoContexto } from '../../stores/GrupoContexto'
import { acessoDe } from '../../stores/GrupoPermissoes'
import { useBackButtonClose } from '../../utils/backButtonClose'

const router = useRouter()
const aberto = ref(true)
useBackButtonClose(aberto)
/** O dia do repasse é de `financeiro / gerenciar` (quem administra também passa). */
const podeCadastrar = computed(() => acessoDe('financeiro') === 'gerenciar')

function cadastrar() {
  aberto.value = false
  if (!grupoContexto.value) return
  void router.push({ name: 'atualizar-grupo', params: { grupoId: grupoContexto.value.id }, query: { repasse: '1' } })
}
</script>

<style scoped>
.acoes { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.fim { justify-content: flex-end; }
p { margin: 0 0 10px; line-height: 1.5; }
</style>
