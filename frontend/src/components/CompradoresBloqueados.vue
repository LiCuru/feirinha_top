<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { NCard, NButton, NEmpty, NSpin, useMessage } from 'naive-ui'
import { api } from '../utils/api'

/**
 * D56 — compradores que este vendedor (ou o grupo, com `grupoId`) bloqueou.
 * O bloqueio nasce no "Comprovante não confere" (Vendas feitas); aqui só se
 * vê e se desfaz. Enquanto vigente, a pessoa não vê os anúncios, não põe no
 * carrinho e o checkout recusa — só com este vendedor/grupo.
 */
interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url?: string | null }
interface Bloqueio { id: string; comprador: UserRef; criado_por: UserRef | null; compra_id: string | null; motivo: string | null; created_at: string }

const props = defineProps<{ grupoId?: string | null; canManage?: boolean }>()
const message = useMessage()
const itens = ref<Bloqueio[]>([])
const loading = ref(false)
const busy = ref<string | null>(null)

async function carregar() {
  loading.value = true
  try {
    const r = await api.get(`/auth/vendedor/bloqueios${props.grupoId ? `?grupo_id=${encodeURIComponent(props.grupoId)}` : ''}`)
    itens.value = r.ok ? await r.json() : []
  } catch { itens.value = [] }
  finally { loading.value = false }
}
async function desbloquear(b: Bloqueio) {
  busy.value = b.id
  try {
    const r = await api.delete(`/auth/vendedor/bloqueios/${b.id}`)
    if (r.ok) { message.success('Bloqueio desfeito — a pessoa volta a poder comprar de você'); await carregar() }
    else { const d = await r.json().catch(() => ({})); message.error(d?.error ?? 'Não foi possível desbloquear') }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}
function nome(u: UserRef | null | undefined): string { return u?.nome ?? u?.username_slug ?? (u?.id ?? '').slice(0, 8) }
function data(s: string): string { return new Date(s).toLocaleDateString('pt-BR') }
onMounted(carregar)
watch(() => props.grupoId, carregar)
</script>

<template>
  <n-card class="perfil-card" size="small">
    <p class="campo-explicacao" style="margin: 0 0 8px;">
      Pessoas que você bloqueou ao recusar um comprovante. Elas não veem seus anúncios nem conseguem fazer pedidos com você.
      Desbloquear libera na hora.
    </p>
    <n-spin v-if="loading" size="small" />
    <n-empty v-else-if="itens.length === 0" description="Ninguém bloqueado" size="small" />
    <div v-else class="bloqueados-lista">
      <div v-for="b in itens" :key="b.id" class="bloqueado-linha" data-test="comprador-bloqueado">
        <div class="bloqueado-info">
          <strong>{{ nome(b.comprador) }}</strong>
          <span class="bloqueado-sub">
            desde {{ data(b.created_at) }}<template v-if="b.motivo"> · {{ b.motivo }}</template>
            <template v-if="grupoId && b.criado_por"> · por {{ nome(b.criado_por) }}</template>
          </span>
        </div>
        <n-button size="tiny" tertiary :loading="busy === b.id" :disabled="canManage === false" @click="desbloquear(b)">Desbloquear</n-button>
      </div>
    </div>
  </n-card>
</template>

<style scoped lang="sass">
.bloqueados-lista
  display: flex
  flex-direction: column
  gap: 8px
.bloqueado-linha
  display: flex
  align-items: center
  justify-content: space-between
  gap: 10px
  padding: 6px 0
  border-bottom: 1px solid rgba(255, 255, 255, 0.06)
  &:last-child
    border-bottom: none
.bloqueado-info
  display: flex
  flex-direction: column
  min-width: 0
.bloqueado-sub
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)
.campo-explicacao
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
</style>
