<template>
  <Teleport to="#topmenu-actions-slot">
    <AbasMenu
      :value="venderView"
      :abas="abas"
      :ordem="ordem"
      class="mercado-subtabs abas-venda"
      @update:value="onVenderViewChange"
      @click.capture="onSubTabClick"
    />
  </Teleport>
  <TituloSticky :texto="abas[venderView].titulo" :icone="abas[venderView].icone" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AbasMenu from '../../components/AbasMenu.vue'
import TituloSticky from '../../components/TituloSticky.vue'
import { grupoContexto } from '../../stores/GrupoContexto'
import { podeVer } from '../../stores/GrupoPermissoes'
import { useMercadoCtx } from './useMercado'

const { onSubTabClick, onVenderViewChange, venderView } = useMercadoCtx()

const abas = computed(() => ({
  aprovar: { icone: 'aprovar', rotulo: 'Aprovar', titulo: 'Aprovar Anúncios' },
  anuncios: { icone: 'mercado', rotulo: 'Anúncios', titulo: grupoContexto.value ? 'Anúncios do grupo' : 'Meus anúncios' },
  vendas: { icone: 'compras', rotulo: 'Vendas', titulo: grupoContexto.value ? 'Nossas Vendas' : 'Minhas Vendas' },
  entregas: { icone: 'entregas', rotulo: 'Entregas', titulo: grupoContexto.value ? 'Entregas pendentes do grupo' : 'Entregas pendentes' },
  'entregas-historico': { icone: 'historico', rotulo: 'Histórico', titulo: 'Histórico de entregas' },
} as const))
// Só a aprovação depende da permissão para aparecer. Entregas e histórico
// continuam visíveis para pedir acesso, mesmo sem permissão para ver a lista.
const ordem = computed(() => Object.keys(abas.value).filter(nome =>
  nome !== 'aprovar' || (grupoContexto.value && podeVer('produtos')),
))
</script>
