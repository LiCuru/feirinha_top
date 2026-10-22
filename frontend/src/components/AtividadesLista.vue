<script setup lang="ts">
// Lista "Produções" de um card (anúncio ou produto artesanal) em MinhasPlantas.
// 2026-10-16: o card mostra SÓ a produção MAIS RECENTE, já aberta (foto grande,
// data, descrição, quantidade, lote). Pedido da operadora no mesmo dia: a lista
// recolhida de "lotes anteriores (N)" saiu — na prática quase todo produto tem
// uma produção só, e o que importa no card é o estado atual. O modelo continua
// N produções por produto (cada lote tem data, fotos e gastos próprios, e os
// lotes antigos seguem em Finanças e no histórico); só a tela mudou.
// Alterna entre ativas e excluídas (restaurar).
// Presentational — o pai carrega e faz as chamadas.
import { computed } from 'vue'
import {
  type AtividadeResumo, TIPO_ICON_PATHS, VIS_LABELS, VIS_PATHS,
  atividadeRotulo, fmtDataAtividade as fmtDate,
} from '../utils/atividade'
import UserChip from './UserChip.vue'
import PessoaAvatar from './PessoaAvatar.vue'
import { donoOuGrupo } from '../utils/dono'
import { grupoContexto } from '../stores/GrupoContexto'

const props = withDefaults(defineProps<{
  atividades: AtividadeResumo[]
  excluidas?: AtividadeResumo[]
  vendoExcluidas?: boolean
  loading?: boolean
  excluidasLoading?: boolean
  podeEditar?: boolean
  /** Esconde o "Ver excluídas" (anúncio sem produção: não há o que ver). */
  ocultarExcluidas?: boolean
  /** id da atividade sendo excluída/restaurada (spinner na linha). */
  actionId?: string | null
}>(), {
  excluidas: () => [], vendoExcluidas: false, loading: false, excluidasLoading: false, podeEditar: false, ocultarExcluidas: false, actionId: null,
})

const emit = defineEmits<{
  (e: 'open', a: AtividadeResumo): void
  (e: 'delete', a: AtividadeResumo): void
  (e: 'restore', a: AtividadeResumo): void
  (e: 'trocar-dono', a: AtividadeResumo): void

  (e: 'toggle-excluidas'): void
  (e: 'create'): void
}>()

/** A mais recente (a lista vem ordenada por data desc); as demais não aparecem no card. */
const destaque = computed(() => props.atividades[0] ?? null)
</script>

<template>
  <div class="plantios-list">
    <div class="plantios-list-header">
      <span style="display: flex; align-items: center; gap: 6px;">
        <svg viewBox="0 0 24 24" style="width: 18px; height: 18px;"><path fill="currentColor" d="M19,3H5C3.89,3 3,3.89 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5C21,3.89 20.1,3 19,3M19,19H5V5H19V19M17,17H7V15H17V17M17,13H7V11H17V13M17,9H7V7H17V9Z"/></svg>
        <span v-if="vendoExcluidas">Produções excluídas ({{ excluidas.length }})</span>
        <span v-else-if="atividades.length === 0">Produção</span>
        <span v-else>Produção mais recente</span>
      </span>
      <n-button v-if="!ocultarExcluidas" text size="tiny" :loading="excluidasLoading" @click="emit('toggle-excluidas')">
        {{ vendoExcluidas ? '↩ Ver ativas' : '🗑 Ver excluídas' }}
      </n-button>
    </div>

    <!-- ATIVAS -->
    <template v-if="!vendoExcluidas">
      <n-spin v-if="loading" size="small" />
      <n-empty v-else-if="atividades.length === 0" description="Nenhuma produção cadastrada" size="small" style="padding: 8px 0;" />

      <!-- DESTAQUE: a produção mais recente, já aberta. Clique abre o detalhe
           (fotos todas, anotações, horas, gastos). -->
      <div
        v-if="destaque"
        class="destaque"
        role="button"
        tabindex="0"
        data-test="producao-destaque"
        @click="emit('open', destaque)"
        @keyup.enter="emit('open', destaque)"
      >
        <div v-if="destaque.imagem_url" class="destaque-foto"><img :src="destaque.imagem_url" alt="" /></div>
        <div class="destaque-corpo">
          <div class="plantio-row-meta">
            <n-tag size="tiny" :bordered="false" class="atividade-chip">{{ atividadeRotulo(destaque) }}</n-tag>
            <span class="plantio-row-date">{{ fmtDate(destaque.data, 'Data não informada') }}</span>
            <span v-if="destaque.quantidade != null" class="atividade-qty">{{ destaque.quantidade }}{{ destaque.unidade ? ` ${destaque.unidade.unidade}` : '' }}</span>
            <span v-if="destaque.lote" class="atividade-qty">lote {{ destaque.lote }}</span>
            <span v-if="!grupoContexto && destaque.horas" class="atividade-qty" title="Horas trabalhadas">{{ destaque.horas }} h</span>
            <UserChip v-if="destaque.creator" :user="destaque.creator" />
            <span v-if="grupoContexto" class="atividade-qty atividade-responsavel" data-test="atividade-responsavel">
              <span>De</span><PessoaAvatar :pessoa="donoOuGrupo(destaque.responsavel)" :size="18" com-nome />
            </span>
            <span class="destaque-acoes">
              <svg :title="VIS_LABELS[destaque.visibility]" viewBox="0 0 24 24" style="width: 14px; height: 14px; opacity: 0.6;">
                <path fill="currentColor" :d="VIS_PATHS[destaque.visibility]" />
              </svg>
              <n-button
                v-if="grupoContexto && podeEditar" text size="tiny"
                title="Trocar dono" data-test="trocar-dono-atividade" @click.stop="emit('trocar-dono', destaque)"
              >
                <n-icon :size="18"><svg viewBox="0 0 24 24"><path fill="#FFC107" d="M21.7,13.35L20.7,14.35L18.65,12.3L19.65,11.3C19.86,11.08 20.21,11.08 20.42,11.3L21.7,12.58C21.92,12.79 21.92,13.14 21.7,13.35M12,18.94L18.06,12.88L20.11,14.93L14.06,21H12V18.94M12,14C7.58,14 4,15.79 4,18V20H10V18.11L14.11,14C13.43,14 12.72,14 12,14M12,4A4,4 0 0,0 8,8A4,4 0 0,0 12,12A4,4 0 0,0 16,8A4,4 0 0,0 12,4Z"/></svg></n-icon>
              </n-button>
              <n-button
                v-if="podeEditar" text size="tiny" type="error"
                title="Excluir produção" :loading="actionId === destaque.id" @click.stop="emit('delete', destaque)"
              >
                <n-icon :size="16"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg></n-icon>
              </n-button>
            </span>
          </div>
          <div v-if="destaque.descricao" class="destaque-desc">{{ destaque.descricao }}</div>
          <div class="destaque-dica">toque para ver fotos, anotações e gastos</div>
        </div>
      </div>

    </template>

    <!-- EXCLUÍDAS -->
    <template v-else>
      <n-empty v-if="excluidas.length === 0" description="Nenhuma produção excluída" size="small" style="padding: 8px 0;" />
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

    <!-- + produção (centrado, preso à seção) -->
    <div v-if="podeEditar && !vendoExcluidas" style="display: flex; justify-content: center; margin-top: 8px;">
      <n-button type="primary" style="width: max-content;" @click="emit('create')">
        <span style="font-weight: bold;">{{ atividades.length ? '+ novo lote' : '+ produção' }}</span>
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

.destaque
  cursor: pointer
  border-radius: 6px
  margin: 0 -8px
  padding: 8px
  transition: background-color 0.15s ease
  &:hover
    background-color: rgba(255, 255, 255, 0.04)
  &:focus-visible
    outline: 2px solid rgba(64, 158, 255, 0.5)
    outline-offset: 1px

.destaque-foto
  width: 100%
  max-height: 240px
  border-radius: 6px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)
  margin-bottom: 8px
  img
    width: 100%
    max-height: 240px
    object-fit: cover
    display: block

.destaque-desc
  margin-top: 6px
  font-size: 0.9rem
  white-space: pre-wrap
  word-wrap: break-word

.destaque-dica
  margin-top: 6px
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.45)

.destaque-acoes
  margin-left: auto
  display: inline-flex
  align-items: center
  gap: 4px

.atividade-qty
  display: inline-block
  padding: 1px 6px
  border-radius: 3px
  background-color: rgba(255, 255, 255, 0.05)
  font-size: 0.8rem

/* "De <foto> <nome>": a etiqueta vira uma faixinha com a pessoa dentro. */
.atividade-responsavel
  display: inline-flex
  align-items: center
  gap: 4px
.atividade-responsavel :deep(.pessoa-avatar-nome)
  font-size: 0.8rem
</style>
