<template>
  <div class="dashboard">
    <n-tabs v-model:value="activeTab" type="card" size="large" animated>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 1 — INFORMAÇÃO DE SEGURANÇA
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="seguranca" tab="🔐 Segurança da Informação">

        <!-- Period selector -->
        <div class="toolbar">
          <n-select
            v-model:value="store.days"
            :options="periodOptions"
            style="width: 160px"
            @update:value="store.fetchAllSecurityData()"
          />
          <n-button :loading="store.loading" @click="store.fetchAllSecurityData()" type="primary" ghost>
            Atualizar
          </n-button>
        </div>

        <!-- Error / debug banner -->
        <n-alert v-if="store.error" type="error" :title="'Erro: ' + store.error" class="section-card" />
        <n-alert v-if="!store.loading && !store.overview" type="warning" title="Nenhum dado carregado — verifique o console do navegador" class="section-card" />

        <n-spin :show="store.loading">

          <!-- KPI cards -->
          <n-grid :cols="2" :x-gap="12" :y-gap="12" responsive="screen" class="kpi-grid" v-if="store.overview">
            <n-gi>
              <n-card title="Contas" size="small">
                <n-statistic label="Total" :value="store.overview.accounts.total" />
                <n-space vertical size="small" class="mt-2">
                  <n-text depth="3">Novas no período: {{ store.overview.accounts.newInPeriod }}</n-text>
                  <n-text depth="3">Banidas: {{ store.overview.accounts.banned }}</n-text>
                  <n-text depth="3">2FA ativo: {{ store.overview.accounts.twoFactorEnabled }} ({{ store.overview.accounts.twoFactorEnabledPct }}%)</n-text>
                </n-space>
              </n-card>
            </n-gi>

            <n-gi>
              <n-card title="Sessões" size="small">
                <n-statistic label="Ativas agora" :value="store.overview.sessions.activeSessions" />
                <n-space vertical size="small" class="mt-2">
                  <n-text depth="3">Revogadas no período: {{ store.overview.sessions.revokedInPeriod }}</n-text>
                  <n-text depth="3">Dispositivos confiáveis: {{ store.overview.sessions.trustedDeviceSessions }}</n-text>
                  <div v-for="(count, reason) in store.overview.sessions.revocationBreakdown" :key="reason">
                    <n-tag size="small" :type="revokeTagType(reason as string)">{{ reason }}: {{ count }}</n-tag>
                  </div>
                </n-space>
              </n-card>
            </n-gi>

            <n-gi>
              <n-card title="Tentativas de login" size="small">
                <n-statistic label="Total" :value="store.overview.loginAttempts.total" />
                <n-space vertical size="small" class="mt-2">
                  <n-text type="success">✓ Sucesso: {{ store.overview.loginAttempts.successful }}</n-text>
                  <n-text type="error">✗ Falhas: {{ store.overview.loginAttempts.failed }} ({{ store.overview.loginAttempts.failureRate }}%)</n-text>
                </n-space>
              </n-card>
            </n-gi>

            <n-gi>
              <n-card title="2FA / Bloqueios / Suspeitos" size="small">
                <n-space vertical size="small">
                  <n-text>2FA — total: {{ store.overview.twoFactorAttempts.total }}, falhas: {{ store.overview.twoFactorAttempts.failed }}</n-text>
                  <n-text>Bloqueios: {{ store.overview.lockouts.total }} (agora: <n-text type="warning">{{ store.overview.lockouts.activeRightNow }}</n-text>)</n-text>
                  <n-text>Eventos suspeitos: {{ store.overview.suspiciousActivity.total }} ({{ store.overview.suspiciousActivity.uniqueDevices }} dispositivos)</n-text>
                  <n-text>Dispositivos na blacklist: {{ store.overview.blacklistedDevices.totalActive }}</n-text>
                </n-space>
              </n-card>
            </n-gi>
          </n-grid>

          <!-- Top risk users -->
          <n-card title="Usuários com maior risco" class="section-card" v-if="store.riskUsers.length">
            <n-data-table
              :columns="riskColumns"
              :data="store.riskUsers"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
            />
          </n-card>

          <!-- Login timeline -->
          <n-card title="Tentativas de login por dia" class="section-card" v-if="store.loginTimeline.length">
            <div class="timeline-bars">
              <div
                v-for="day in store.loginTimeline"
                :key="day.date"
                class="timeline-day"
                :title="`${day.date}: ${day.successful} ok, ${day.failed} falhas`"
              >
                <div class="bar-wrap">
                  <div class="bar bar-fail" :style="{ height: barHeight(day.failed, maxLoginTotal) }" />
                  <div class="bar bar-ok"   :style="{ height: barHeight(day.successful, maxLoginTotal) }" />
                </div>
                <span class="bar-label">{{ day.date.slice(5) }}</span>
              </div>
            </div>
            <div class="bar-legend">
              <span class="legend-ok">■ Sucesso</span>
              <span class="legend-fail">■ Falha</span>
            </div>
          </n-card>

          <!-- Suspicious activity timeline -->
          <n-card title="Atividade suspeita por dia" class="section-card" v-if="store.suspiciousTimeline.length">
            <div class="timeline-bars">
              <div
                v-for="day in store.suspiciousTimeline"
                :key="day.date"
                class="timeline-day"
                :title="`${day.date}: ${day.count} eventos, ${day.uniqueDevices} dispositivos`"
              >
                <div class="bar-wrap">
                  <div class="bar bar-suspicious" :style="{ height: barHeight(day.count, maxSuspiciousTotal) }" />
                </div>
                <span class="bar-label">{{ day.date.slice(5) }}</span>
              </div>
            </div>
          </n-card>

          <!-- Active lockouts -->
          <n-card title="Contas bloqueadas agora" class="section-card" v-if="store.activeLockouts.length">
            <n-data-table
              :columns="lockoutColumns"
              :data="store.activeLockouts"
              :pagination="{ pageSize: 5 }"
              size="small"
              striped
            />
          </n-card>
          <n-empty v-else-if="!store.loading" description="Nenhuma conta bloqueada no momento" class="section-card" />

          <!-- Recently revoked sessions -->
          <n-card title="Sessões recentemente revogadas" class="section-card" v-if="store.revokedSessions.length">
            <n-data-table
              :columns="revokedColumns"
              :data="store.revokedSessions"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
            />
          </n-card>

          <!-- Blacklisted devices -->
          <n-card title="Dispositivos na blacklist" class="section-card" v-if="store.blacklistedDevices.length">
            <n-data-table
              :columns="blacklistColumns"
              :data="store.blacklistedDevices"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
            />
          </n-card>

        </n-spin>
      </n-tab-pane>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 2 — GERENCIAR ACESSOS
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="acessos" tab="🔑 Gerenciar Acessos">

        <n-spin :show="store.loading">

          <!-- Grant form -->
          <n-card title="Conceder permissão" class="section-card">
            <n-form :model="grantForm" label-placement="left" label-width="140px">
              <n-form-item label="Usuário">
                <n-select
                  v-model:value="grantForm.targetUserId"
                  :options="userOptions"
                  filterable
                  placeholder="Selecione o usuário"
                  clearable
                />
              </n-form-item>
              <n-form-item label="Funcionalidade">
                <n-select
                  v-model:value="grantForm.funcionalidadeId"
                  :options="funcOptions"
                  placeholder="Selecione a funcionalidade"
                  clearable
                />
              </n-form-item>
              <n-form-item label="Acesso">
                <n-select
                  v-model:value="grantForm.acessoId"
                  :options="acessoOptions"
                  placeholder="Selecione o nível de acesso"
                  clearable
                />
              </n-form-item>
              <n-form-item>
                <n-button
                  type="primary"
                  :disabled="!grantForm.targetUserId || !grantForm.funcionalidadeId || !grantForm.acessoId"
                  :loading="grantLoading"
                  @click="handleGrant"
                >
                  Conceder
                </n-button>
              </n-form-item>
            </n-form>
            <n-alert v-if="grantError" type="error" :title="grantError" closable @close="grantError = null" />
            <n-alert v-if="grantSuccess" type="success" title="Permissão concedida com sucesso!" closable @close="grantSuccess = false" />
          </n-card>

          <!-- Active grants table -->
          <n-card title="Permissões ativas" class="section-card">
            <n-input
              v-model:value="grantsFilter"
              placeholder="Filtrar por email ou funcionalidade..."
              clearable
              class="filter-input"
            />
            <n-data-table
              :columns="grantsColumns"
              :data="filteredGrants"
              :pagination="{ pageSize: 15 }"
              size="small"
              striped
            />
          </n-card>

        </n-spin>
      </n-tab-pane>

    </n-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, h } from 'vue'
import {
  NTabs, NTabPane, NCard, NGrid, NGi, NStatistic, NText, NSpace, NTag,
  NDataTable, NButton, NSelect, NSpin, NEmpty, NForm, NFormItem,
  NAlert, NInput, type DataTableColumns,
} from 'naive-ui'
import { useSecurityDashboardStore } from '../stores/SecurityDashboardStore'

const store = useSecurityDashboardStore()

const activeTab = ref('seguranca')

const periodOptions = [
  { label: 'Últimos 7 dias',  value: 7  },
  { label: 'Últimos 30 dias', value: 30 },
  { label: 'Últimos 90 dias', value: 90 },
]

onMounted(() => {
  store.fetchAllSecurityData()
  store.fetchAccessData()
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

function revokeTagType(reason: string) {
  if (reason === 'fingerprint_mismatch') return 'error'
  if (reason === 'ip_anomaly')           return 'warning'
  return 'default'
}

const maxLoginTotal = computed(() =>
  Math.max(1, ...store.loginTimeline.map(d => d.total))
)
const maxSuspiciousTotal = computed(() =>
  Math.max(1, ...store.suspiciousTimeline.map(d => d.count))
)
function barHeight(value: number, max: number): string {
  return `${Math.round((value / max) * 80)}px`
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

// ─── Table columns — security ─────────────────────────────────────────────────

const riskColumns: DataTableColumns = [
  { title: 'Email',         key: 'email',                 ellipsis: true },
  { title: 'Score',         key: 'riskScore',             width: 80, sorter: (a: any, b: any) => b.riskScore - a.riskScore },
  { title: 'Login falhos',  key: 'failedLogins',          width: 110 },
  { title: 'Bloqueios',     key: 'lockouts',              width: 100 },
  { title: 'Suspeitos',     key: 'suspiciousDeviceEvents',width: 100 },
  { title: 'Sessões rev.',  key: 'revokedSessions',       width: 110 },
  { title: '2FA falhos',    key: 'failedTwoFactor',       width: 100 },
]

const lockoutColumns: DataTableColumns = [
  { title: 'Email',     key: 'email',               ellipsis: true },
  { title: 'Bloqueado', key: 'lockedAt',             render: (row: any) => fmtDate(row.lockedAt) },
  { title: 'Até',       key: 'lockedUntil',          render: (row: any) => fmtDate(row.lockedUntil) },
  { title: 'Tentativas',key: 'failedAttemptsCount',  width: 100 },
]

const revokedColumns: DataTableColumns = [
  { title: 'Email',    key: 'email',         ellipsis: true },
  { title: 'Motivo',   key: 'revokedReason', render: (row: any) => h(NTag, { size: 'small', type: revokeTagType(row.revokedReason) }, { default: () => row.revokedReason ?? '—' }) },
  { title: 'IP',       key: 'ipAddress',     render: (row: any) => row.ipAddress ?? '—' },
  { title: 'Dispositivo', key: 'deviceType', render: (row: any) => row.deviceType ?? '—' },
  { title: 'Revogada', key: 'revokedAt',     render: (row: any) => fmtDate(row.revokedAt) },
]

const blacklistColumns: DataTableColumns = [
  { title: 'Email',       key: 'email',           ellipsis: true },
  { title: 'User Agent',  key: 'userAgent',        ellipsis: true, render: (row: any) => row.userAgent ?? '—' },
  { title: 'Fingerprint', key: 'fingerprintHash',  ellipsis: true, render: (row: any) => row.fingerprintHash ? row.fingerprintHash.slice(0, 12) + '…' : '—' },
  { title: 'Adicionado',  key: 'blacklistedAt',    render: (row: any) => fmtDate(row.blacklistedAt) },
]

// ─── Access grant form ────────────────────────────────────────────────────────

const grantForm = ref({ targetUserId: null as string | null, funcionalidadeId: null as string | null, acessoId: null as string | null })
const grantLoading = ref(false)
const grantError   = ref<string | null>(null)
const grantSuccess = ref(false)

const userOptions = computed(() =>
  store.usuarios.map(u => ({ label: `${u.nome ? u.nome + ' — ' : ''}${u.email}`, value: u.id }))
)
const funcOptions = computed(() =>
  store.funcionalidades.map(f => ({ label: f.funcionalidade, value: f.id }))
)
const acessoOptions = computed(() =>
  store.acessos.map(a => ({ label: a.acesso, value: a.id }))
)

async function handleGrant() {
  if (!grantForm.value.targetUserId || !grantForm.value.funcionalidadeId || !grantForm.value.acessoId) return
  grantLoading.value = true
  grantError.value   = null
  grantSuccess.value = false
  const result = await store.grantAccess(
    grantForm.value.targetUserId,
    grantForm.value.funcionalidadeId,
    grantForm.value.acessoId,
  )
  grantLoading.value = false
  if (result.ok) {
    grantSuccess.value = true
    grantForm.value = { targetUserId: null, funcionalidadeId: null, acessoId: null }
  } else {
    grantError.value = result.error ?? 'Erro desconhecido'
  }
}

// ─── Active grants table ──────────────────────────────────────────────────────

const grantsFilter = ref('')

const filteredGrants = computed(() => {
  const q = grantsFilter.value.toLowerCase()
  if (!q) return store.activeGrants
  return store.activeGrants.filter(g =>
    g.usuario.email.toLowerCase().includes(q) ||
    g.funcionalidade.funcionalidade.toLowerCase().includes(q) ||
    g.acesso.acesso.toLowerCase().includes(q)
  )
})

const revokeLoadingId = ref<string | null>(null)
const revokeError     = ref<string | null>(null)

async function handleRevoke(row: any) {
  revokeLoadingId.value = row.id
  revokeError.value = null
  const result = await store.revokeAccess(row.usuario_id, row.funcionalidade_id, row.acesso_id)
  revokeLoadingId.value = null
  if (!result.ok) revokeError.value = result.error ?? 'Erro ao revogar'
}

const grantsColumns: DataTableColumns = [
  {
    title: 'Usuário', key: 'usuario',
    render: (row: any) => `${row.usuario.usuario_nomes?.[0]?.nome ?? ''} (${row.usuario.email})`,
    ellipsis: true,
  },
  { title: 'Funcionalidade', key: 'funcionalidade', render: (row: any) => h(NTag, { size: 'small' }, { default: () => row.funcionalidade.funcionalidade }) },
  { title: 'Acesso',         key: 'acesso',         render: (row: any) => h(NTag, { size: 'small', type: 'info' }, { default: () => row.acesso.acesso }) },
  { title: 'Concedido por',  key: 'granter',        render: (row: any) => row.granter.email, ellipsis: true },
  { title: 'Em',             key: 'granted_at',     render: (row: any) => fmtDate(row.granted_at), width: 150 },
  {
    title: 'Ações', key: 'actions', width: 110,
    render: (row: any) => h(NButton, {
      size: 'small', type: 'error', ghost: true,
      loading: revokeLoadingId.value === row.id,
      onClick: () => handleRevoke(row),
    }, { default: () => 'Revogar' }),
  },
]
</script>

<style scoped lang="sass">
.dashboard
  padding: 1.5rem 0

.toolbar
  display: flex
  gap: 1rem
  align-items: center
  margin-bottom: 1.5rem

.kpi-grid
  margin-bottom: 1.5rem

.mt-2
  margin-top: 0.5rem

.section-card
  margin-bottom: 1.5rem

.filter-input
  margin-bottom: 1rem

// ── Bar chart ──────────────────────────────────────────────────────────────────
.timeline-bars
  display: flex
  flex-wrap: wrap
  gap: 4px
  align-items: flex-end
  min-height: 100px

.timeline-day
  display: flex
  flex-direction: column
  align-items: center
  gap: 4px

.bar-wrap
  display: flex
  flex-direction: row
  align-items: flex-end
  gap: 1px
  height: 84px

.bar
  width: 8px
  min-height: 2px
  border-radius: 2px 2px 0 0
  transition: height 0.3s ease

.bar-ok
  background: #18a058

.bar-fail
  background: #d03050

.bar-suspicious
  background: #f0a020

.bar-label
  font-size: 0.62rem
  color: rgba(255,255,255,0.45)
  writing-mode: vertical-rl
  transform: rotate(180deg)
  white-space: nowrap

.bar-legend
  margin-top: 0.5rem
  font-size: 0.75rem
  display: flex
  gap: 1rem

.legend-ok   
  color: #18a058

.legend-fail 
  color: #d03050
</style>
