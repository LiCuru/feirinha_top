<template>
  <button
    type="button"
    role="switch"
    class="opcao-privacidade"
    :aria-checked="value"
    :aria-labelledby="id"
    :aria-describedby="descricao ? id + '-descricao' : undefined"
    :aria-busy="loading"
    :disabled="disabled || loading"
    @click="emit('update:value', !value)"
  >
    <span class="icone" aria-hidden="true"><component :is="icone" /></span>
    <span class="texto">
      <span :id="id" class="titulo">{{ titulo }}</span>
      <span v-if="descricao" :id="id + '-descricao'" class="descricao" :data-test="tipo === 'anuncios' ? 'anuncios-viajam-hint' : undefined">
        {{ descricao }}
      </span>
    </span>
    <n-spin v-if="loading" class="salvando" :size="19" aria-hidden="true" />
    <span v-else class="trilho" aria-hidden="true">
      <span class="botao"><CheckmarkOutline v-if="value" /></span>
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { CheckmarkOutline, EarthOutline, EyeOutline, LockClosedOutline, PeopleOutline } from '@vicons/ionicons5'

const props = defineProps<{
  tipo: 'pessoa' | 'grupo' | 'grupos' | 'anuncios' | 'contato'
  value: boolean
  semArroba?: boolean
  loading?: boolean
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:value': [valor: boolean] }>()
const id = useId()
const titulo = computed(() => ({
  pessoa: 'Perfil público',
  grupo: 'Perfil público do grupo',
  grupos: 'Meus grupos no perfil',
  anuncios: 'Anúncios em outras feirinhas',
  contato: 'Mostrar no perfil público',
})[props.tipo])
const icone = computed(() => {
  if (props.tipo === 'grupos') return PeopleOutline
  if (props.tipo === 'anuncios') return EarthOutline
  return props.value ? EyeOutline : LockClosedOutline
})
const descricao = computed(() => {
  const { tipo, value, semArroba } = props
  switch (tipo) {
    case 'pessoa':
      if (!value) return semArroba ? 'Nome, foto e contatos ficam ocultos.' : 'Seu @ continua visível. Nome, foto e contatos ficam ocultos.'
      return semArroba ? 'Defina seu @ para publicar o perfil.' : 'Qualquer pessoa pode ver seu perfil.'
    case 'grupo':
      if (!value) return 'Só quem fez login vê a página, sem os contatos.'
      return semArroba ? 'Defina o @ do grupo para criar o link.' : 'Qualquer pessoa pode ver a página do grupo.'
    case 'grupos':
      return value ? 'Inclui os anúncios que você fez pelos grupos.' : 'Seus grupos e os anúncios deles ficam ocultos.'
    case 'anuncios':
      return value ? 'A venda continua nesta feirinha.' : 'Os anúncios aparecem só nesta feirinha.'
    default:
      return ''
  }
})
</script>

<style scoped>
.opcao-privacidade {
  --cor: #b5bfc9;
  display: flex;
  align-items: center;
  width: 100%;
  gap: 12px;
  padding: 13px 14px;
  background: transparent;
  border: 0;
  text-align: left;
  cursor: pointer;
  color: #f1f4f6;
  font: inherit;
}
.opcao-privacidade[aria-checked="true"] { --cor: var(--janela-destaque, #83e7ae); }
.opcao-privacidade:disabled { cursor: default; opacity: .7; }
.opcao-privacidade:focus-visible { outline: 2px solid var(--janela-destaque); outline-offset: -3px; }
@media (hover: hover) {
  .opcao-privacidade:enabled:hover { background: #ffffff08; }
}
.icone, .botao { display: grid; place-items: center; }
.icone {
  flex: 0 0 34px;
  height: 34px;
  border-radius: 11px;
  color: var(--cor);
  background: color-mix(in srgb, var(--cor) 11%, transparent);
}
.icone svg { width: 20px; height: 20px; }
.texto { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.titulo { display: block; font-size: .94rem; font-weight: 600; line-height: 1.3; }
.descricao { display: block; margin-top: 3px; color: #c3cbd3; font-size: .84rem; line-height: 1.4; }
.trilho, .salvando { flex: 0 0 44px; }
.trilho {
  box-sizing: border-box;
  height: 25px;
  padding: 3px;
  border-radius: 20px;
  background: #606977;
}
.botao {
  width: 19px;
  height: 19px;
  background: white;
  border-radius: 50%;
}
[aria-checked="true"] .trilho { background: var(--cor); }
[aria-checked="true"] .botao { transform: translateX(19px); background: #17231e; color: var(--cor); }
.botao svg { width: 15px; height: 15px; }
@media (prefers-reduced-motion: no-preference) {
  .botao { transition: transform .15s ease; }
}
@media (max-width: 380px) {
  .opcao-privacidade { padding: 12px 10px; gap: 9px; }
  .icone { flex-basis: 28px; height: 28px; border-radius: 9px; }
  .icone svg { width: 17px; height: 17px; }
}
</style>
