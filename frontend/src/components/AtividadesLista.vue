<script setup lang="ts">
// Lista "Atividades" de um card (planta ou produto artesanal) em MinhasPlantas:
// linhas com chip do tipo (Plantio / Colheita / Fabricação (subtipo)), ordenadas
// por data desc, alternando entre ativas e excluídas (restaurar). Presentational
// — o pai carrega e faz as chamadas.
import {
  type AtividadeResumo, TIPO_ICON_PATHS, VIS_LABELS, VIS_PATHS,
  atividadeRotulo, fmtDataAtividade as fmtDate,
} from '../utils/atividade'
import UserChip from './UserChip.vue'
import { grupoContexto } from '../stores/GrupoContexto'

withDefaults(defineProps<{
  atividades: AtividadeResumo[]
  excluidas?: AtividadeResumo[]
  vendoExcluidas?: boolean
  loading?: boolean
  excluidasLoading?: boolean
  podeEditar?: boolean
  /** id da atividade sendo excluída/restaurada (spinner na linha). */
  actionId?: string | null
}>(), {
  excluidas: () => [], vendoExcluidas: false, loading: false, excluidasLoading: false, podeEditar: false, actionId: null,
})

const emit = defineEmits<{
  (e: 'open', a: AtividadeResumo): void
  (e: 'delete', a: AtividadeResumo): void
  (e: 'restore', a: AtividadeResumo): void
  (e: 'toggle-excluidas'): void
  (e: 'create'): void
}>()
</script>

<template>
  <div class="plantios-list">
    <div class="plantios-list-header">
      <span style="display: flex; align-items: center; gap: 6px;">
        <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M19,3H5C3.89,3 3,3.89 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5C21,3.89 20.1,3 19,3M19,19H5V5H19V19M17,17H7V15H17V17M17,13H7V11H17V13M17,9H7V7H17V9Z"/></svg>
        <span>Atividades{{ vendoExcluidas ? ' excluídas' : '' }} ({{ vendoExcluidas ? excluidas.length : atividades.length }})</span>
      </span>
      <n-button text size="tiny" :loading="excluidasLoading" @click="emit('toggle-excluidas')">
        {{ vendoExcluidas ? '↩ Ver ativas' : '🗑 Ver excluídas' }}
      </n-button>
    </div>

    <!-- ATIVAS -->
    <template v-if="!vendoExcluidas">
      <n-spin v-if="loading" size="small" />
      <n-empty v-else-if="atividades.length === 0" description="Nenhuma atividade cadastrada" size="small" style="padding: 8px 0;" />
      <div
        v-for="a in atividades"
        :key="a.id"
        class="plantio-row plantio-row-clickable"
        role="button"
        tabindex="0"
        @click="emit('open', a)"
        @keyup.enter="emit('open', a)"
      >
        <div v-if="a.imagem_url" class="plantio-row-thumb"><img :src="a.imagem_url" alt="" /></div>
        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" :d="TIPO_ICON_PATHS[a.tipo]" /></svg></n-icon>
        <div class="plantio-row-body">
          <div class="plantio-row-meta">
            <n-tag size="tiny" :bordered="false" class="atividade-chip">{{ atividadeRotulo(a) }}</n-tag>
            <span class="plantio-row-date">{{ fmtDate(a.data, 'Data não informada') }}</span>
            <span v-if="a.tipo === 'colheita' && a.quantidade != null" class="atividade-qty">{{ a.quantidade }}{{ a.unidade ? ` ${a.unidade.unidade}` : '' }}</span>
            <span v-if="a.tipo === 'fabricacao' && a.lote" class="atividade-qty">lote {{ a.lote }}</span>
            <span v-if="!grupoContexto && a.horas" class="atividade-qty" title="Horas trabalhadas">{{ a.horas }} h</span>
            <UserChip v-if="a.creator" :user="a.creator" />
          </div>
          <div v-if="a.descricao" class="plantio-row-desc">{{ a.descricao }}</div>
        </div>
        <svg class="plantio-row-action" :title="VIS_LABELS[a.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
          <path fill="currentColor" :d="VIS_PATHS[a.visibility]" />
        </svg>
        <n-button
          v-if="podeEditar" text size="tiny" type="error" class="plantio-row-action"
          title="Excluir atividade" :loading="actionId === a.id" @click.stop="emit('delete', a)"
        >
          <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
        </n-button>
      </div>
    </template>

    <!-- EXCLUÍDAS -->
    <template v-else>
      <n-empty v-if="excluidas.length === 0" description="Nenhuma atividade excluída" size="small" style="padding: 8px 0;" />
      <div v-for="a in excluidas" :key="a.id" class="plantio-row plantio-row-deleted">
        <div v-if="a.imagem_url" class="plantio-row-thumb"><img :src="a.imagem_url" alt="" /></div>
        <n-icon v-else :size="20" style="align-self: center; flex-shrink: 0; opacity: 0.5;"><svg viewBox="0 0 24 24"><path fill="currentColor" :d="TIPO_ICON_PATHS[a.tipo]" /></svg></n-icon>
        <div class="plantio-row-body">
          <div class="plantio-row-meta">
            <n-tag size="tiny" :bordered="false" class="atividade-chip">{{ atividadeRotulo(a) }}</n-tag>
            <span class="plantio-row-date">{{ fmtDate(a.data, 'Data não informada') }}</span>
          </div>
          <div v-if="a.descricao" class="plantio-row-desc">{{ a.descricao }}</div>
        </div>
        <n-button
          v-if="podeEditar" text size="tiny" type="success" class="plantio-row-action"
          title="Restaurar atividade" :loading="actionId === a.id" @click="emit('restore', a)"
        >
          ↩ Restaurar
        </n-button>
      </div>
    </template>

    <!-- + atividade (centrado, preso à seção) -->
    <div v-if="podeEditar && !vendoExcluidas" style="display: flex; justify-content: center; margin-top: 8px;">
      <n-button type="primary" style="width: max-content;" @click="emit('create')">
        <span style="font-weight: bold;">+ atividade</span>
      </n-button>
    </div>
  </div>
</template>

<style scoped lang="sass">
.plantios-list
  margin-top: 12px
  padding-top: 8px
  border-top: 1px solid rgba(255, 255, 255, 0.08)

.plantios-list-header
  display: flex
  justify-content: space-between
  align-items: center
  font-size: 0.8rem
  font-weight: bold
  color: rgba(255, 255, 255, 0.6)
  margin-bottom: 6px
  gap: 8px

.plantio-row
  display: flex
  gap: 10px
  align-items: flex-start
  padding: 6px 0
  border-bottom: 1px dashed rgba(255, 255, 255, 0.05)
  &:last-child
    border-bottom: none

.plantio-row-clickable
  cursor: pointer
  transition: background-color 0.15s ease
  border-radius: 4px
  padding: 6px 8px
  margin: 0 -8px
  &:hover
    background-color: rgba(255, 255, 255, 0.04)
  &:focus-visible
    outline: 2px solid rgba(64, 158, 255, 0.5)
    outline-offset: 1px

.plantio-row-deleted
  opacity: 0.55

.plantio-row-thumb
  width: 40px
  height: 40px
  border-radius: 4px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)
  display: flex
  align-items: center
  justify-content: center
  flex-shrink: 0
  img
    width: 100%
    height: 100%
    object-fit: cover
    display: block

.plantio-row-body
  flex: 1
  min-width: 0

.plantio-row-meta
  display: flex
  align-items: center
  gap: 8px
  font-size: 0.85rem
  flex-wrap: wrap

.plantio-row-date
  font-weight: 500

.plantio-row-desc
  margin-top: 2px
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  white-space: pre-wrap
  word-wrap: break-word

.plantio-row-action
  align-self: center
  flex-shrink: 0

.atividade-qty
  display: inline-block
  padding: 1px 6px
  border-radius: 3px
  background-color: rgba(255, 255, 255, 0.05)
  font-size: 0.8rem
</style>
