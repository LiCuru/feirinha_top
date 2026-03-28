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
                  <div class="kpi-link" @click="openDrawer('twoFactor')">
                    <n-text>2FA — total: {{ store.overview.twoFactorAttempts.total }}, falhas: <n-text type="error">{{ store.overview.twoFactorAttempts.failed }}</n-text></n-text>
                    <n-text class="kpi-link-hint" depth="3"> ›</n-text>
                  </div>
                  <div class="kpi-link" @click="openDrawer('lockouts')">
                    <n-text>Bloqueios: {{ store.overview.lockouts.total }} (agora: <n-text type="warning">{{ store.overview.lockouts.activeRightNow }}</n-text>)</n-text>
                    <n-text class="kpi-link-hint" depth="3"> ›</n-text>
                  </div>
                  <div class="kpi-link" @click="openDrawer('suspicious')">
                    <n-text>Eventos suspeitos: {{ store.overview.suspiciousActivity.total }} ({{ store.overview.suspiciousActivity.uniqueDevices }} dispositivos)</n-text>
                    <n-text class="kpi-link-hint" depth="3"> ›</n-text>
                  </div>
                  <div class="kpi-link" @click="openDrawer('blacklist')">
                    <n-text>Dispositivos na blacklist: {{ store.overview.blacklistedDevices.totalActive }}</n-text>
                    <n-text class="kpi-link-hint" depth="3"> ›</n-text>
                  </div>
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

          <!-- One-time password card -->
          <n-card title="Senha temporária (uso único)" class="section-card">
            <n-form :model="otpForm" label-placement="left" label-width="140px">
              <n-form-item label="Usuário">
                <n-select
                  v-model:value="otpForm.targetUserId"
                  :options="userOptions"
                  filterable
                  placeholder="Selecione o usuário"
                  clearable
                />
              </n-form-item>
              <n-form-item>
                <n-button
                  type="warning"
                  :disabled="!otpForm.targetUserId"
                  :loading="otpLoading"
                  @click="handleSetOneTimePassword"
                >
                  Gerar senha temporária
                </n-button>
              </n-form-item>
            </n-form>
            <n-alert v-if="otpError" type="error" :title="otpError" closable @close="otpError = null" />
            <n-alert v-if="otpResultVisible && otpResult" type="success" title="Senha temporária gerada!" closable @close="otpResultVisible = false">
              <n-space align="center">
                <n-text code style="font-size: 1.1rem; letter-spacing: 0.05em;">{{ otpResult }}</n-text>
                <n-button size="small" ghost :type="otpCopied ? 'success' : 'default'" @click="copyOtp">
                  {{ otpCopied ? 'Copiado!' : 'Copiar' }}
                </n-button>
              </n-space>
              <n-text depth="3" style="display:block; margin-top: 6px;">
                Entregue esta senha ao usuário. Ele será obrigado a alterá-la no próximo login.
                Se o usuário tinha autenticação em dois fatores (2FA), ela foi desativada automaticamente e precisará ser reconfigurada após o login.
              </n-text>
            </n-alert>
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

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 3 — LOGS DE ATIVIDADE
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="activity" tab="📋 Logs de Atividade" @click="onActivityTabClick">

        <div class="toolbar">
          <n-select
            v-model:value="store.days"
            :options="periodOptions"
            style="width: 160px"
            @update:value="store.fetchActivityLogs()"
          />
          <n-button :loading="store.loading" @click="store.fetchActivityLogs()" type="primary" ghost>
            Atualizar
          </n-button>
          <n-button
            v-if="store.activityLogsFilter.usuarioId || store.activityLogsFilter.deviceDetailId"
            @click="clearActivityFilters"
            secondary
          >
            Limpar filtros
          </n-button>
          <n-tag v-if="store.activityLogsFilter.usuarioId" closable type="info" size="small"
            @close="store.activityLogsFilter.usuarioId = ''; store.fetchActivityLogs()">
            Usuário: {{ store.activityLogsFilter.usuarioId.slice(0, 8) }}…
          </n-tag>
          <n-tag v-if="store.activityLogsFilter.deviceDetailId" closable type="warning" size="small"
            @close="store.activityLogsFilter.deviceDetailId = ''; store.fetchActivityLogs()">
            Device: {{ store.activityLogsFilter.deviceDetailId.slice(0, 8) }}…
          </n-tag>
        </div>

        <n-card class="section-card">
          <n-data-table
            :columns="activityColumns"
            :data="enrichedActivityLogs"
            :pagination="{ pageSize: 25 }"
            size="small"
            striped
            :scroll-x="AL_COLS"
          />
        </n-card>

      </n-tab-pane>

    </n-tabs>
  </div>

  <!-- ── Detail drawers ──────────────────────────────────────────────────── -->

  <!-- 2FA attempts -->
  <n-drawer v-model:show="drawerOpen.twoFactor" :width="DRAWER_W_TWOFACTOR" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Tentativas de 2FA
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
          {{ filteredTwoFactor.length }} / {{ store.twoFactorAttempts.length }}
        </n-text>
      </template>
      <n-data-table
        :columns="twoFactorColumns"
        :data="filteredTwoFactor"
        :pagination="{ pageSize: 15 }"
        size="small"
        striped
        :max-height="drawerTableHeight"
        :scroll-x="TF_COLS"
      />
    </n-drawer-content>
  </n-drawer>

  <!-- Active lockouts -->
  <n-drawer v-model:show="drawerOpen.lockouts" :width="DRAWER_W_LOCKOUTS" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Bloqueios de conta
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
          {{ filteredLockouts.length }} / {{ store.activeLockouts.length }}
        </n-text>
      </template>
      <n-empty v-if="!store.activeLockouts.length" description="Nenhum bloqueio ativo no momento" style="margin-top:2rem" />
      <n-data-table
        v-else
        :columns="lockoutColumnsDrawer"
        :data="filteredLockouts"
        :pagination="{ pageSize: 15 }"
        size="small"
        striped
        :max-height="drawerTableHeight"
        :scroll-x="LO_COLS"
      />
    </n-drawer-content>
  </n-drawer>

  <!-- Suspicious activities -->
  <n-drawer v-model:show="drawerOpen.suspicious" :width="DRAWER_W_SUSPICIOUS" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Atividades suspeitas
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
          {{ filteredSuspicious.length }} / {{ store.suspiciousActivities.length }}
        </n-text>
      </template>
      <n-data-table
        :columns="suspiciousColumns"
        :data="filteredSuspicious"
        :pagination="{ pageSize: 15 }"
        size="small"
        striped
        :max-height="drawerTableHeight"
        :scroll-x="SU_COLS"
      />
    </n-drawer-content>
  </n-drawer>

  <!-- Blacklisted devices -->
  <n-drawer v-model:show="drawerOpen.blacklist" :width="DRAWER_W_BLACKLIST" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Dispositivos na blacklist
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
          {{ filteredBlacklist.length }} / {{ store.blacklistedDevices.length }}
        </n-text>
      </template>
      <n-data-table
        :columns="blacklistColumnsDrawer"
        :data="filteredBlacklist"
        :pagination="{ pageSize: 15 }"
        size="small"
        striped
        :max-height="drawerTableHeight"
        :scroll-x="BL_COLS"
      />
    </n-drawer-content>
  </n-drawer>

  <!-- ── Device detail modal ──────────────────────────────────────────────── -->
  <n-modal v-model:show="deviceModalOpen" preset="card" style="width:600px;max-width:96vw"
    title="Detalhes do dispositivo" :bordered="false" size="medium">
    <n-spin :show="store.deviceDetailLoading">
      <template v-if="store.deviceDetail">
        <n-descriptions :column="1" bordered label-placement="left" size="small">
          <n-descriptions-item label="ID">
            <span class="mono">{{ store.deviceDetail.id }}</span>
          </n-descriptions-item>
          <n-descriptions-item label="Fingerprint hash">
            <span class="mono break-all">{{ store.deviceDetail.fingerprintHash ?? '—' }}</span>
          </n-descriptions-item>
          <n-descriptions-item label="Endereço MAC">
            {{ store.deviceDetail.macAddress ?? '—' }}
          </n-descriptions-item>
          <n-descriptions-item label="User Agent">
            <span class="break-all">{{ store.deviceDetail.userAgent ?? '—' }}</span>
          </n-descriptions-item>
          <n-descriptions-item label="Tipo de dispositivo">
            {{ store.deviceDetail.deviceType ?? '—' }}
          </n-descriptions-item>
          <n-descriptions-item label="Resolução de tela">
            {{ store.deviceDetail.screenResolution ?? '—' }}
          </n-descriptions-item>
          <n-descriptions-item label="Profundidade de cor">
            {{ store.deviceDetail.screenColorDepth != null ? store.deviceDetail.screenColorDepth + ' bits' : '—' }}
          </n-descriptions-item>
          <n-descriptions-item label="Pixel ratio">
            {{ store.deviceDetail.pixelRatio ?? '—' }}
          </n-descriptions-item>
          <n-descriptions-item label="Registrado em">
            {{ fmtDate(store.deviceDetail.createdAt) }}
          </n-descriptions-item>
        </n-descriptions>
      </template>
    </n-spin>
  </n-modal>

  <!-- ── User detail modal ─────────────────────────────────────────────────── -->
  <n-modal v-model:show="userModalOpen" preset="card" style="width:560px;max-width:96vw"
    title="Detalhes do usuário" :bordered="false" size="medium">
    <n-spin :show="store.userDetailLoading">
      <template v-if="store.userDetail">
        <n-descriptions :column="1" bordered label-placement="left" size="small">
          <n-descriptions-item label="ID">
            <span class="mono">{{ store.userDetail.id }}</span>
          </n-descriptions-item>
          <n-descriptions-item label="Nome">{{ store.userDetail.nome ?? '—' }}</n-descriptions-item>
          <n-descriptions-item label="Email">{{ store.userDetail.email }}</n-descriptions-item>
          <n-descriptions-item label="Username">{{ store.userDetail.username_slug ?? '—' }}</n-descriptions-item>
          <n-descriptions-item label="Email validado">
            <n-tag :type="store.userDetail.email_validado ? 'success' : 'warning'" size="small">
              {{ store.userDetail.email_validado ? 'Sim' : 'Não' }}
            </n-tag>
          </n-descriptions-item>
          <n-descriptions-item label="2FA">
            <n-tag :type="store.userDetail.two_factor_enabled ? 'success' : 'default'" size="small">
              {{ store.userDetail.two_factor_enabled ? 'Ativado' : 'Desativado' }}
            </n-tag>
          </n-descriptions-item>
          <n-descriptions-item label="Banido">
            <n-tag :type="store.userDetail.banned ? 'error' : 'default'" size="small">
              {{ store.userDetail.banned ? 'Sim' : 'Não' }}
            </n-tag>
          </n-descriptions-item>
          <n-descriptions-item label="Criado em">{{ fmtDate(store.userDetail.created_at) }}</n-descriptions-item>
          <n-descriptions-item label="Excluído em">
            {{ store.userDetail.deleted_at ? fmtDate(store.userDetail.deleted_at) : '—' }}
          </n-descriptions-item>
        </n-descriptions>
      </template>
    </n-spin>
  </n-modal>

  <!-- ── Table record modal ────────────────────────────────────────────────── -->
  <n-modal v-model:show="tableRecordModalOpen" preset="card"
    style="width:520px; max-width:96vw"
    :title="tableRecordModalTitle" :bordered="false" size="medium">
    <n-spin :show="store.tableRecordLoading">
      <template v-if="store.tableRecord">
        <table class="record-kv-table">
          <tbody>
            <tr v-for="col in store.tableRecord.columns" :key="col">
              <th>{{ col }}</th>
              <td>
                {{ fmtFieldValue(store.tableRecord.row[col]) }}
                <span v-if="store.tableRecord.fkLabels[col]" class="fk-label">
                  · {{ store.tableRecord.fkLabels[col] }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </template>
      <n-empty v-else-if="!store.tableRecordLoading" description="Registro não encontrado" />
    </n-spin>
  </n-modal>

</template>

<script setup lang="ts">
import { ref, computed, onMounted, h } from 'vue'
import TableTagsCell from '../components/TableTagsCell.vue'
import {
  NTabs, NTabPane, NCard, NGrid, NGi, NStatistic, NText, NSpace, NTag,
  NDataTable, NButton, NSelect, NSpin, NEmpty, NForm, NFormItem,
  NAlert, NInput, NDrawer, NDrawerContent, NModal,
  type DataTableColumns,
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

// ─── Drawer state ─────────────────────────────────────────────────────────────

// Table inside a drawer should fill the panel minus the header (~56px) and footer (~0)
const drawerTableHeight = 'calc(100vh - 100px)'

// ─── Device detail modal ──────────────────────────────────────────────────────
const deviceModalOpen = ref(false)

function openDeviceModal(deviceDetailId: string) {
  deviceModalOpen.value = true
  store.fetchDeviceDetail(deviceDetailId)
}

// ─── User detail modal ────────────────────────────────────────────────────────
const userModalOpen = ref(false)

function openUserModal(usuarioId: string) {
  userModalOpen.value = true
  store.fetchUserDetail(usuarioId)
}

// ─── Table record modal ───────────────────────────────────────────────────────
const tableRecordModalOpen  = ref(false)
const tableRecordModalTitle = ref('Detalhes do registro')

function openTableRecordModal(tableName: string, tableId: string) {
  tableRecordModalTitle.value = tableName
  tableRecordModalOpen.value  = true
  store.fetchTableRecord(tableName, tableId)
}

// ─── Tabela(s) tag renderer ───────────────────────────────────────────────────
function renderTableTags(tables: { tableName: string; tableId: string | null }[]) {
  return h(TableTagsCell, {
    tables,
    onOpen: (tableName: string, tableId: string) => openTableRecordModal(tableName, tableId),
  })
}

// Helpers for table-record modal display
function isDateLike(val: unknown): boolean {
  return val instanceof Date || (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val))
}

function fmtFieldValue(val: unknown): string {
  if (val === null || val === undefined) return '—'
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não'
  if (val instanceof Date) return fmtDate(val.toISOString())
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) return fmtDate(val)
  return String(val)
}

// Load activity logs when switching to that tab (lazy — avoids an extra call on mount)
function onActivityTabClick() {
  if (!store.activityLogs.length) store.fetchActivityLogs()
}

type DrawerKey = 'twoFactor' | 'lockouts' | 'suspicious' | 'blacklist'
const drawerOpen = ref<Record<DrawerKey, boolean>>({
  twoFactor:  false,
  lockouts:   false,
  suspicious: false,
  blacklist:  false,
})
function openDrawer(key: DrawerKey) { drawerOpen.value[key] = true }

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
function fmtDateOnly(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR')   // dd/mm/yyyy
}
function fmtTimeOnly(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

/** Adds _date / _time virtual fields for every ISO datetime field listed. */
function splitDatetime<T extends Record<string, any>>(rows: T[], fields: string[]): T[] {
  return rows.map(r => {
    const extra: Record<string, string> = {}
    for (const f of fields) {
      if (r[f]) {
        extra[`${f}_date`] = fmtDateOnly(r[f])
        extra[`${f}_time`] = fmtTimeOnly(r[f])
      }
    }
    return { ...r, ...extra }
  })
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

// ─── Per-drawer column filters (multi-column AND logic) ──────────────────────

// Each filter map key is the column field name; value is the current input string.
const tfFilters  = ref<Record<string, string>>({}) // 2FA
const loFilters  = ref<Record<string, string>>({}) // Lockouts
const suFilters  = ref<Record<string, string>>({}) // Suspicious
const blFilters  = ref<Record<string, string>>({}) // Blacklist

/** Returns true when every active filter matches the row. */
function matchesAll(row: any, filters: Record<string, string>): boolean {
  return Object.entries(filters).every(([key, val]) => {
    if (!val) return true
    const cell = row[key]
    if (cell == null) return false
    return String(cell).toLowerCase().includes(val.toLowerCase())
  })
}

// splitDatetime is applied AFTER filtering so the virtual _date/_time fields
// are available both for the filter (matchesAll reads them) and for rendering.
// We first enrich the full dataset (for building dropdown options), then filter.

const enrichedTwoFactor  = computed(() => splitDatetime(store.twoFactorAttempts,    ['createdAt']))
const enrichedLockouts   = computed(() => splitDatetime(store.activeLockouts,        ['lockedAt', 'lockedUntil']))
const enrichedSuspicious = computed(() => splitDatetime(store.suspiciousActivities,  ['createdAt']))
const enrichedBlacklist  = computed(() => splitDatetime(store.blacklistedDevices,    ['blacklistedAt']))

const filteredTwoFactor  = computed(() => enrichedTwoFactor.value.filter(r  => matchesAll(r, tfFilters.value)))
const filteredLockouts   = computed(() => enrichedLockouts.value.filter(r   => matchesAll(r, loFilters.value)))
const filteredSuspicious = computed(() => enrichedSuspicious.value.filter(r => matchesAll(r, suFilters.value)))
const filteredBlacklist  = computed(() => enrichedBlacklist.value.filter(r  => matchesAll(r, blFilters.value)))

/**
 * Returns a column title VNode: the label on top and a compact NInput below.
 * Clicking/typing in the input does NOT propagate to the row-click handler.
 */
function colHeader(label: string, field: string, filters: Record<string, string>) {
  return h('div', { class: 'col-header' }, [
    h('span', { class: 'col-label' }, label),
    h(NInput, {
      value: filters[field] ?? '',
      placeholder: '🔍',
      size: 'tiny',
      clearable: true,
      class: 'col-filter-input',
      onUpdateValue: (v: string) => { filters[field] = v },
      onClick: (e: MouseEvent) => e.stopPropagation(),
    }),
  ])
}

// Helper: select-style header for enum columns (renders as plain input — still works)
function colHeaderSelect(
  label: string, field: string,
  filters: Record<string, string>,
  options: { label: string; value: string }[]
) {
  return h('div', { class: 'col-header' }, [
    h('span', { class: 'col-label' }, label),
    h(NSelect, {
      value: filters[field] ?? null,
      placeholder: 'Todos',
      size: 'tiny',
      clearable: true,
      options,
      class: 'col-filter-select',
      onUpdateValue: (v: string | null) => { filters[field] = v ?? '' },
      onClick: (e: MouseEvent) => e.stopPropagation(),
    }),
  ])
}

// ─── Drawer column definitions ───────────────────────────────────────────────
// Every column has an explicit pixel width so the table's natural width is
// deterministic. DRAWER_CHROME accounts for n-drawer-content body padding
// (16px × 2) + potential scrollbar (15px) + border (2px) = 49 → round to 50.
// scroll-x is set to the raw column sum so the table scrolls horizontally on
// viewports narrower than the drawer, instead of columns collapsing / overlapping.

const W_EMAIL       = 200
const W_REASON      = 190
const W_UA          = 240
const W_TYPE        = 130
const W_RESULT      = 120
const W_DATE_COL    = 105   // date-only column  (dd/mm/yyyy)
const W_TIME_COL    =  80   // time-only column  (hh:mm)
const W_IP          = 135
const W_DEVICE      = 120
const W_FP          = 145
const W_ATTEMPTS    = 110
const DRAWER_CHROME =  50   // padding + scrollbar + border inside n-drawer-content

/** Total column pixels for scroll-x and drawer width base. */
function colSum(...widths: number[]) { return widths.reduce((a, b) => a + b, 0) }

// Each datetime → 2 columns (date + time)
const TF_COLS  = colSum(W_EMAIL, W_TYPE, W_RESULT, W_REASON, W_DATE_COL, W_TIME_COL)
const LO_COLS  = colSum(W_EMAIL, W_DATE_COL, W_TIME_COL, W_DATE_COL, W_TIME_COL, W_ATTEMPTS)
const SU_COLS  = colSum(W_EMAIL, W_TYPE, W_REASON, W_IP, W_DEVICE, W_DATE_COL, W_TIME_COL)
const BL_COLS  = colSum(W_EMAIL, W_UA, W_FP, W_DATE_COL, W_TIME_COL)

function drawerWidth(cols: number): number {
  return Math.min(cols + DRAWER_CHROME, Math.round(window.innerWidth * 0.96))
}

const DRAWER_W_TWOFACTOR  = drawerWidth(TF_COLS)
const DRAWER_W_LOCKOUTS   = drawerWidth(LO_COLS)
const DRAWER_W_SUSPICIOUS = drawerWidth(SU_COLS)
const DRAWER_W_BLACKLIST  = drawerWidth(BL_COLS)

// ── Helpers for building distinct-value option lists ─────────────────────────
function distinctOpts<T>(rows: T[], key: keyof T) {
  return [...new Set(rows.map(r => r[key]).filter(Boolean))]
    .sort()
    .map(v => ({ label: String(v), value: String(v) }))
}

// ── Column builders for split date / time ────────────────────────────────────
function dateCol(label: string, field: string, filters: Record<string, string>, enriched: any[]) {
  return {
    key:   `${field}_date`,
    width: W_DATE_COL,
    title: () => colHeaderSelect(label, `${field}_date`, filters, distinctOpts(enriched, `${field}_date` as any)),
    render: (row: any) => row[`${field}_date`] ?? '—',
  }
}
function timeCol(filters: Record<string, string>) {
  return (field: string) => ({
    key:   `${field}_time`,
    width: W_TIME_COL,
    title: () => colHeader('Hora', `${field}_time`, filters),
    render: (row: any) => row[`${field}_time`] ?? '—',
  })
}

const twoFactorColumns = computed<DataTableColumns>(() => [
  { key: 'email',         width: W_EMAIL, ellipsis: true,
    title: () => colHeader('Email', 'email', tfFilters.value) },
  { key: 'attemptType',   width: W_TYPE,
    title: () => colHeaderSelect('Tipo', 'attemptType', tfFilters.value,
      distinctOpts(enrichedTwoFactor.value, 'attemptType')),
    render: (row: any) => h(NTag, { size: 'small', type: 'info' }, { default: () => row.attemptType }) },
  { key: 'success',       width: W_RESULT,
    title: () => colHeaderSelect('Resultado', 'success', tfFilters.value,
      [{ label: '✓ OK', value: 'true' }, { label: '✗ Falha', value: 'false' }]),
    render: (row: any) => h(NTag, { size: 'small', type: row.success ? 'success' : 'error' },
      { default: () => row.success ? '✓ OK' : '✗ Falha' }) },
  { key: 'failureReason', width: W_REASON, ellipsis: true,
    title: () => colHeaderSelect('Motivo da falha', 'failureReason', tfFilters.value,
      distinctOpts(enrichedTwoFactor.value, 'failureReason')),
    render: (row: any) => row.failureReason ?? '—' },
  dateCol('Data', 'createdAt', tfFilters.value, enrichedTwoFactor.value),
  timeCol(tfFilters.value)('createdAt'),
])

const lockoutColumnsDrawer = computed<DataTableColumns>(() => [
  { key: 'email',               width: W_EMAIL, ellipsis: true,
    title: () => colHeader('Email', 'email', loFilters.value) },
  dateCol('Bloqueado',   'lockedAt',    loFilters.value, enrichedLockouts.value),
  timeCol(loFilters.value)('lockedAt'),
  dateCol('Até (data)',  'lockedUntil', loFilters.value, enrichedLockouts.value),
  timeCol(loFilters.value)('lockedUntil'),
  { key: 'failedAttemptsCount', width: W_ATTEMPTS,
    title: () => colHeader('Tentativas', 'failedAttemptsCount', loFilters.value) },
])

const suspiciousColumns = computed<DataTableColumns>(() => [
  { key: 'email',        width: W_EMAIL, ellipsis: true,
    title: () => colHeader('Email', 'email', suFilters.value),
    render: (row: any) => row.email ?? '—' },
  { key: 'activityType', width: W_TYPE,
    title: () => colHeaderSelect('Tipo', 'activityType', suFilters.value,
      distinctOpts(enrichedSuspicious.value, 'activityType')),
    render: (row: any) => h(NTag, { size: 'small', type: 'warning' }, { default: () => row.activityType }) },
  { key: 'description',  width: W_REASON, ellipsis: true,
    title: () => colHeader('Descrição', 'description', suFilters.value),
    render: (row: any) => row.description ?? '—' },
  { key: 'ipAddress',    width: W_IP,
    title: () => colHeader('IP', 'ipAddress', suFilters.value),
    render: (row: any) => row.ipAddress ?? '—' },
  { key: 'deviceType',   width: W_DEVICE,
    title: () => colHeaderSelect('Dispositivo', 'deviceType', suFilters.value,
      distinctOpts(enrichedSuspicious.value, 'deviceType')),
    render: (row: any) => row.deviceType ?? '—' },
  dateCol('Data', 'createdAt', suFilters.value, enrichedSuspicious.value),
  timeCol(suFilters.value)('createdAt'),
])

const blacklistColumnsDrawer = computed<DataTableColumns>(() => [
  { key: 'email',           width: W_EMAIL, ellipsis: true,
    title: () => colHeader('Email', 'email', blFilters.value) },
  { key: 'userAgent',       width: W_UA,    ellipsis: true,
    title: () => colHeader('User Agent', 'userAgent', blFilters.value),
    render: (row: any) => row.userAgent ?? '—' },
  { key: 'fingerprintHash', width: W_FP,
    title: () => colHeader('Fingerprint', 'fingerprintHash', blFilters.value),
    render: (row: any) => row.fingerprintHash
      ? h('span', {
          class: 'fp-link',
          title: row.fingerprintHash,
          onClick: (e: MouseEvent) => { e.stopPropagation(); openDeviceModal(row.deviceDetailId) },
        }, row.fingerprintHash.slice(0, 12) + '…')
      : '—' },
  dateCol('Data', 'blacklistedAt', blFilters.value, enrichedBlacklist.value),
  timeCol(blFilters.value)('blacklistedAt'),
])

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

// ─── One-time password ────────────────────────────────────────────────────────

const otpForm          = ref({ targetUserId: null as string | null })
const otpLoading       = ref(false)
const otpError         = ref<string | null>(null)
const otpResult        = ref<string | null>(null)
const otpResultVisible = ref(false)
const otpCopied        = ref(false)

async function handleSetOneTimePassword() {
  if (!otpForm.value.targetUserId) return
  otpLoading.value = true
  otpError.value   = null
  otpResult.value  = null
  const result = await store.setOneTimePassword(otpForm.value.targetUserId)
  otpLoading.value = false
  if (result.ok) {
    otpResult.value        = result.temporaryPassword ?? null
    otpResultVisible.value = true
    otpForm.value          = { targetUserId: null }
  } else {
    otpError.value = result.error ?? 'Erro desconhecido'
  }
}

async function copyOtp() {
  if (!otpResult.value) return
  try {
    await navigator.clipboard.writeText(otpResult.value)
    otpCopied.value = true
    setTimeout(() => { otpCopied.value = false }, 2000)
  } catch { /* ignore */ }
}

// ─── Active grants table ──────────────────────────────────────────────────────

const grantsFilter = ref('')

const filteredGrants = computed(() => {
  const q = grantsFilter.value.toLowerCase()
  if (!q) return store.activeGrants
  return store.activeGrants.filter(g => {
    const name = g.usuario.usuario_nomes?.[0]?.nome ?? ''
    const dia   = fmtDateOnly(g.granted_at)
    return (
      `${name} (${g.usuario.email})`.toLowerCase().includes(q) ||
      g.funcionalidade.funcionalidade.toLowerCase().includes(q) ||
      g.acesso.acesso.toLowerCase().includes(q) ||
      (g.granter.usuario_nomes?.[0]?.nome ?? g.granter.email).toLowerCase().includes(q) ||
      g.granter.email.toLowerCase().includes(q) ||
      dia.includes(q)
    )
  })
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

// ─── Activity logs tab ────────────────────────────────────────────────────────

const alFilters = ref<Record<string, string>>({})

function clearActivityFilters() {
  store.activityLogsFilter.usuarioId      = ''
  store.activityLogsFilter.deviceDetailId = ''
  store.fetchActivityLogs()
}

function filterByUsuario(usuarioId: string) {
  store.activityLogsFilter.usuarioId = usuarioId
  store.fetchActivityLogs()
}

function filterByDevice(deviceDetailId: string) {
  store.activityLogsFilter.deviceDetailId = deviceDetailId
  store.fetchActivityLogs()
}

// Group the per-table rows that the backend emits into one display row per
// logical request. Rows sharing the same user + method + endpoint + status +
// minute-truncated timestamp are merged; their tables become an array.
interface ActivityLogRow {
  _groupKey:        string
  id:               string
  timestamp:        string
  _date:            string
  _time:            string
  timestamp_date:   string
  timestamp_time:   string
  usuarioId:        string
  email:            string | null
  deviceDetailId:   string | null
  ipAddress:        string | null
  httpMethod:       string | null
  endpoint:         string | null
  statusCode:       number | null
  tables: { tableName: string; tableId: string | null }[]
  tableName:        string | null
}

const enrichedActivityLogs = computed((): ActivityLogRow[] => {
  const base = splitDatetime(store.activityLogs, ['timestamp'])

  // Build groups
  const groups = new Map<string, ActivityLogRow>()
  for (const r of base) {
    // Truncate to the minute so rows 1-2 s apart from the same request merge
    const minute = (r.timestamp ?? '').slice(0, 16)
    const key = `${r.usuarioId}|${r.httpMethod}|${r.endpoint}|${r.statusCode}|${minute}`

    if (!groups.has(key)) {
      groups.set(key, {
        _groupKey:        key,
        id:               r.id,
        timestamp:        r.timestamp,
        _date:            r._date,
        _time:            r._time,
        // dateCol/timeCol read these prefixed keys from splitDatetime output
        timestamp_date:   r.timestamp_date,
        timestamp_time:   r.timestamp_time,
        usuarioId:        r.usuarioId,
        email:            r.email,
        deviceDetailId:   r.deviceDetailId,
        ipAddress:        r.ipAddress,
        httpMethod:       r.httpMethod,
        endpoint:         r.endpoint,
        statusCode:       r.statusCode,
        tables:           [],
        tableName:        r.tableName,
      })
    }
    const group = groups.get(key)!
    // Coalesce nullable fields — prefer first non-null value seen across merged rows
    if (!group.deviceDetailId && r.deviceDetailId) group.deviceDetailId = r.deviceDetailId
    if (!group.ipAddress      && r.ipAddress)      group.ipAddress      = r.ipAddress
    if (r.tableName) {
      const already = group.tables.some(t => t.tableName === r.tableName && t.tableId === r.tableId)
      if (!already) group.tables.push({ tableName: r.tableName, tableId: r.tableId })
    }
  }

  // Apply filters against the merged row
  return [...groups.values()].filter(r => matchesAll(r, alFilters.value))
})

const AL_UUID_SHORT = 115
const AL_METHOD     =  85
const AL_STATUS     =  75
const AL_ENDPOINT   = 230
const AL_TABLE      = 260
const AL_IP         = 130

const AL_COLS = colSum(
  W_DATE_COL, W_TIME_COL,
  AL_UUID_SHORT, AL_UUID_SHORT,
  AL_IP, AL_METHOD, AL_STATUS, AL_ENDPOINT, AL_TABLE,
)

const activityColumns = computed<DataTableColumns>(() => [
  dateCol('Data',  'timestamp', alFilters.value, enrichedActivityLogs.value),
  timeCol(alFilters.value)('timestamp'),

  {
    key: 'usuarioId', width: AL_UUID_SHORT,
    title: () => colHeader('Usuário', 'email', alFilters.value),
    render: (row: any) => h('span', {
      class: 'fp-link',
      title: `${row.email ?? ''}\n${row.usuarioId}\nClique para filtrar · Ctrl+Clique para ver detalhes`,
      onClick: (e: MouseEvent) => {
        e.stopPropagation()
        if (e.ctrlKey || e.metaKey) {
          openUserModal(row.usuarioId)
        } else {
          filterByUsuario(row.usuarioId)
          openUserModal(row.usuarioId)
        }
      },
    }, row.email ? row.email.split('@')[0] : row.usuarioId.slice(0, 8) + '…'),
  },

  {
    key: 'deviceDetailId', width: AL_UUID_SHORT,
    title: () => colHeader('Device', 'deviceDetailId', alFilters.value),
    render: (row: any) => row.deviceDetailId
      ? h('span', {
          class: 'fp-link',
          title: row.deviceDetailId,
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            filterByDevice(row.deviceDetailId)
            openDeviceModal(row.deviceDetailId)
          },
        }, row.deviceDetailId.slice(0, 8) + '…')
      : '—',
  },

  {
    key: 'ipAddress', width: AL_IP,
    title: () => colHeader('IP', 'ipAddress', alFilters.value),
    render: (row: any) => row.ipAddress ?? '—',
  },

  {
    key: 'httpMethod', width: AL_METHOD,
    title: () => colHeaderSelect('Método', 'httpMethod', alFilters.value,
      distinctOpts(enrichedActivityLogs.value, 'httpMethod')),
    render: (row: any) => row.httpMethod
      ? h(NTag, { size: 'small', type: methodTagType(row.httpMethod) }, { default: () => row.httpMethod })
      : '—',
  },

  {
    key: 'statusCode', width: AL_STATUS,
    title: () => colHeaderSelect('Status', 'statusCode', alFilters.value,
      distinctOpts(enrichedActivityLogs.value, 'statusCode')),
    render: (row: any) => row.statusCode != null
      ? h(NTag, { size: 'small', type: statusTagType(row.statusCode) }, { default: () => String(row.statusCode) })
      : '—',
  },

  {
    key: 'endpoint', width: AL_ENDPOINT, ellipsis: true,
    title: () => colHeader('Endpoint', 'endpoint', alFilters.value),
    render: (row: any) => row.endpoint ?? '—',
  },

  {
    key: 'tableName', width: AL_TABLE,
    title: () => colHeaderSelect('Tabela(s)', 'tableName', alFilters.value,
      distinctOpts(enrichedActivityLogs.value, 'tableName')),
    render: (row: any) => renderTableTags(row.tables ?? []),
  },
])

function methodTagType(method: string): 'default' | 'info' | 'success' | 'warning' | 'error' {
  if (method === 'GET')    return 'info'
  if (method === 'POST')   return 'success'
  if (method === 'PUT' || method === 'PATCH') return 'warning'
  if (method === 'DELETE') return 'error'
  return 'default'
}

function statusTagType(code: number): 'default' | 'info' | 'success' | 'warning' | 'error' {
  if (code < 300) return 'success'
  if (code < 400) return 'info'
  if (code < 500) return 'warning'
  return 'error'
}

const grantsColumns: DataTableColumns = [
  {
    title: 'Usuário', key: 'usuario',
    render: (row: any) => `${row.usuario.usuario_nomes?.[0]?.nome ?? ''} (${row.usuario.email})`,
    ellipsis: true,
  },
  { title: 'Funcionalidade', key: 'funcionalidade', render: (row: any) => h(NTag, { size: 'small' }, { default: () => row.funcionalidade.funcionalidade }) },
  { title: 'Acesso',         key: 'acesso',         render: (row: any) => h(NTag, { size: 'small', type: 'info' }, { default: () => row.acesso.acesso }) },
  { title: 'Concedido por',  key: 'granter',        render: (row: any) => {
      const nome = row.granter.usuario_nomes?.[0]?.nome
      return nome ? `${nome} (${row.granter.email})` : row.granter.email
    }, ellipsis: true },
  { title: 'Dia',   key: 'granted_at_dia',  render: (row: any) => fmtDateOnly(row.granted_at), width: 110 },
  { title: 'Hora',  key: 'granted_at_hora', render: (row: any) => fmtTimeOnly(row.granted_at), width: 80  },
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

// ── Detail drawer sizing ──────────────────────────────────────────────────────
// Naive UI injects width as an inline style on .n-drawer. We override it so
// the drawer is exactly as wide as the table needs, capped at 96 vw.
// The :scroll-x prop on each n-data-table is the horizontal-overflow safety net
// for viewports narrower than the preferred width.
:global(.detail-drawer)
  width: fit-content !important
  max-width: 96vw !important
  min-width: min(320px, 96vw) !important
  overflow-x: hidden

:global(.detail-drawer .n-drawer-body-content-wrapper)
  overflow-x: auto

// ── Drawer column headers with filter inputs ────────────────────────────────
:deep(.col-header)
  display: flex
  flex-direction: column
  gap: 4px
  padding: 2px 0

:deep(.col-label)
  font-size: 0.78rem
  font-weight: 600
  white-space: nowrap
  color: rgba(255,255,255,0.82)

:deep(.col-filter-input),
:deep(.col-filter-select)
  width: 100%

// ── Clickable fingerprint cell ───────────────────────────────────────────────
:deep(.fp-link)
  font-family: monospace
  font-size: 0.8rem
  color: var(--n-primary-color, #63e2b7)
  cursor: pointer
  border-bottom: 1px dashed currentColor
  &:hover
    opacity: 0.75

// ── Device modal helpers ─────────────────────────────────────────────────────
.mono
  font-family: monospace
  font-size: 0.8rem

.break-all
  word-break: break-all

// ── Clickable KPI rows ──────────────────────────────────────────────────────
.kpi-link
  display: flex
  align-items: center
  gap: 4px
  cursor: pointer
  padding: 3px 6px
  border-radius: 4px
  transition: background 0.15s ease
  &:hover
    background: rgba(255, 255, 255, 0.07)
  .kpi-link-hint
    opacity: 0
    transition: opacity 0.15s ease
  &:hover .kpi-link-hint
    opacity: 1

// ── Tabela(s) tag pills ──────────────────────────────────────────────────────
// Naive UI sets overflow:hidden on td — override so wrapped tags are visible
:deep(td:has(.table-tags-cell))
  overflow: visible !important
  white-space: normal !important

:deep(.table-tags-cell)
  display: flex
  flex-wrap: wrap
  gap: 4px
  align-items: center

:deep(.table-tag)
  display: inline-block
  padding: 1px 8px
  border-radius: 10px
  font-size: 0.75rem
  line-height: 1.6
  background: rgba(99, 226, 183, 0.12)
  color: var(--n-primary-color, #63e2b7)
  border: 1px solid rgba(99, 226, 183, 0.3)
  white-space: nowrap
  user-select: none
  // reset native button styles
  font-family: inherit
  outline: none
  appearance: none
  cursor: default

:deep(.table-tag--clickable)
  cursor: pointer
  transition: background 0.15s ease, border-color 0.15s ease
  &:hover
    background: rgba(99, 226, 183, 0.25)
    border-color: rgba(99, 226, 183, 0.6)
  &:focus-visible
    outline: 2px solid rgba(99, 226, 183, 0.6)
    outline-offset: 1px

// ── Table record key/value modal ─────────────────────────────────────────────
:deep(.record-kv-table)
  width: 100%
  border-collapse: collapse
  font-size: 0.85rem
  th, td
    padding: 6px 10px
    border-bottom: 1px solid rgba(255, 255, 255, 0.08)
    vertical-align: top
    word-break: break-all
  th
    width: 40%
    text-align: right
    color: var(--n-text-color-3, #888)
    font-weight: 500
    padding-right: 14px
    white-space: nowrap
  td
    color: var(--n-text-color, #eee)
  tr:last-child th, tr:last-child td
    border-bottom: none

.fk-label
  color: var(--n-text-color-3, #888)
  font-size: 0.82em
  margin-left: 2px
</style>

