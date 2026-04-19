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
                    <n-text>Dispositivos proibidos: {{ store.overview.forbiddenDevices.totalActive }}</n-text>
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

          <!-- Forbidden devices -->
          <n-card title="Dispositivos proibidos" class="section-card" v-if="store.blacklistedDevices.length">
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

          <!-- Lockout management card -->
          <n-card title="Bloqueio de conta" class="section-card">
            <template #header-extra>
              <n-button size="small" secondary @click="openHistoryDrawer('lockoutHistory')">
                Ver histórico
              </n-button>
            </template>
            <n-data-table
              :columns="adminLockoutColumns"
              :data="filteredAllUsersLockout"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
            />
            <n-alert v-if="lockoutActionError" type="error" :title="lockoutActionError" closable @close="lockoutActionError = null" style="margin-top:8px" />
          </n-card>

          <!-- Session revocation card -->
          <n-card title="Revogar sessão ativa" class="section-card">
            <template #header-extra>
              <n-button size="small" secondary @click="openHistoryDrawer('sessions')">
                Ver sessões revogadas
              </n-button>
            </template>
            <n-data-table
              :columns="sessionsColumns"
              :data="filteredSessions"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
            />
            <n-alert v-if="sessionRevokeError" type="error" :title="sessionRevokeError" closable @close="sessionRevokeError = null" style="margin-top:10px" />
          </n-card>

          <!-- Forbidden device card -->
          <n-card title="Proibição de dispositivo por usuário" class="section-card">
            <template #header-extra>
              <n-button size="small" secondary @click="openHistoryDrawer('blacklistHistory')">
                Ver histórico
              </n-button>
            </template>
            <n-data-table
              :columns="devicesColumns"
              :data="filteredDevices"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
            />
            <n-alert v-if="deviceBlacklistError" type="error" :title="deviceBlacklistError" closable @close="deviceBlacklistError = null" style="margin-top:10px" />
          </n-card>

          <!-- Global device forbidden card -->
          <n-card class="section-card">
            <template #header>
              <div>
                <div>Proibição global de dispositivos</div>
                <n-text depth="3" style="font-size: 0.85rem; font-weight: normal;">Bloqueia o dispositivo para todos os usuários</n-text>
              </div>
            </template>
            <template #header-extra>
              <n-button size="small" secondary @click="openForbiddenDeviceHistory()">
                Histórico de proibição de dispositivo
              </n-button>
            </template>
            <n-data-table
              :columns="globalDevicesColumns"
              :data="filteredGlobalDevices"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
            />
            <n-alert v-if="globalBlacklistError" type="error" :title="globalBlacklistError" closable @close="globalBlacklistError = null" style="margin-top:10px" />
          </n-card>

          <!-- 2FA Policy Management -->
          <n-card class="section-card">
            <template #header>
              <div>
                <div>2FA via celular por usuário</div>
                <n-text depth="3" style="font-size:0.85rem;font-weight:normal;">
                  Define quais contas são obrigadas a usar autenticação em dois fatores
                </n-text>
              </div>
            </template>
            <template #header-extra>
              <n-space>
                <n-button size="small" secondary @click="openMobileEnabledHistory()">
                  Histórico de ativação
                </n-button>
                <n-button size="small" secondary @click="openMobileRequiredHistory()">
                  Histórico de obrigatoriedade
                </n-button>
              </n-space>
            </template>
            <n-input
              v-model:value="tfaFilter"
              placeholder="Filtrar por nome ou email…"
              clearable
              class="filter-input"
            />
            <n-data-table
              :columns="tfaPolicyColumns"
              :data="filteredTfaStatus"
              :pagination="{ pageSize: 15 }"
              size="small"
              striped
            />
            <n-alert v-if="tfaActionError" type="error" :title="tfaActionError" closable @close="tfaActionError = null" style="margin-top:8px" />
          </n-card>

          <!-- Email 2FA Management -->
          <n-card class="section-card">
            <template #header>
              <div>
                <div>2FA via email por usuário</div>
                <n-text depth="3" style="font-size:0.85rem;font-weight:normal;">
                  Ative ou desative o 2FA via email para cada conta
                </n-text>
              </div>
            </template>
            <template #header-extra>
              <n-button size="small" secondary @click="openEmailEnabledHistory()">
                Histórico de ativação
              </n-button>
            </template>
            <n-input
              v-model:value="emailTfaFilter"
              placeholder="Filtrar por nome ou email…"
              clearable
              class="filter-input"
            />
            <n-data-table
              :columns="emailTfaPolicyColumns"
              :data="filteredEmailTfaStatus"
              :pagination="{ pageSize: 15 }"
              size="small"
              striped
            />
            <n-alert v-if="emailTfaActionError" type="error" :title="emailTfaActionError" closable @close="emailTfaActionError = null" style="margin-top:8px" />
          </n-card>

          <!-- Active grants table -->
          <n-card title="Permissões ativas" class="section-card">
            <template #header-extra>
              <n-button size="small" secondary @click="openHistoryDrawer('revokedGrants')">
                Ver permissões revogadas
              </n-button>
            </template>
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

        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.activityLogsDays"
            :options="activityPeriodOptions"
            style="width: 160px"
            @update:value="store.fetchActivityLogs()"
          />
          <n-auto-complete
            v-model:value="store.activityLogsFilter.usuarioId"
            :options="userSuggestions"
            :get-show="() => userSuggestions.length > 0"
            placeholder="Email do usuário"
            clearable
            style="width: 200px"
            @update:value="handleUserInput"
            @select="debouncedFetchActivityLogs"
          />
          <n-input
            v-model:value="store.activityLogsFilter.deviceDetailId"
            placeholder="Device Id"
            clearable
            style="width: 220px"
            @update:value="debouncedFetchActivityLogs"
          />
          <n-input
            v-model:value="store.activityLogsFilter.ipAddress"
            placeholder="Filtrar por IP"
            clearable
            style="width: 140px"
            @update:value="debouncedFetchActivityLogs"
          />
          <n-select
            v-model:value="store.activityLogsFilter.httpMethod"
            placeholder="Método HTTP"
            clearable
            :options="httpMethodOptions"
            style="width: 120px"
            @update:value="store.fetchActivityLogs()"
          />
          <n-select
            v-model:value="store.activityLogsFilter.statusCode"
            placeholder="Status"
            clearable
            :options="statusCodeOptions"
            style="width: 100px"
            @update:value="store.fetchActivityLogs()"
          />
          <n-input
            v-model:value="store.activityLogsFilter.endpoint"
            placeholder="Filtrar por endpoint"
            clearable
            style="width: 180px"
            @update:value="debouncedFetchActivityLogs"
          />
          <n-auto-complete
            v-model:value="store.activityLogsFilter.tableName"
            :options="tableSuggestions"
            :get-show="() => tableSuggestions.length > 0"
            placeholder="Filtrar por tabela"
            clearable
            style="width: 200px"
            @update:value="handleTableInput"
            @select="debouncedFetchActivityLogs"
          />
          <n-button :loading="store.loading" @click="store.fetchActivityLogs()" type="primary" ghost>
            Atualizar
          </n-button>
          <n-button
            v-if="hasActivityFilters"
            @click="clearActivityFilters"
            secondary
          >
            Limpar filtros
          </n-button>
        </div>

        <div v-if="hasActivityFilters" style="display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap;">
          <n-tag v-if="store.activityLogsFilter.usuarioId" closable type="info" size="small"
            @close="store.activityLogsFilter.usuarioId = ''; store.fetchActivityLogs()">
            Usuário: {{ store.activityLogsFilter.usuarioId }}
          </n-tag>
          <n-tag v-if="store.activityLogsFilter.deviceDetailId" closable type="warning" size="small"
            @close="store.activityLogsFilter.deviceDetailId = ''; store.fetchActivityLogs()">
            Device: {{ store.activityLogsFilter.deviceDetailId }}
          </n-tag>
          <n-tag v-if="store.activityLogsFilter.ipAddress" closable type="info" size="small"
            @close="store.activityLogsFilter.ipAddress = ''; store.fetchActivityLogs()">
            IP: {{ store.activityLogsFilter.ipAddress }}
          </n-tag>
          <n-tag v-if="store.activityLogsFilter.httpMethod" closable type="success" size="small"
            @close="store.activityLogsFilter.httpMethod = ''; store.fetchActivityLogs()">
            Método: {{ store.activityLogsFilter.httpMethod }}
          </n-tag>
          <n-tag v-if="store.activityLogsFilter.statusCode" closable type="warning" size="small"
            @close="store.activityLogsFilter.statusCode = ''; store.fetchActivityLogs()">
            Status: {{ store.activityLogsFilter.statusCode }}
          </n-tag>
          <n-tag v-if="store.activityLogsFilter.endpoint" closable type="info" size="small"
            @close="store.activityLogsFilter.endpoint = ''; store.fetchActivityLogs()">
            Endpoint: {{ store.activityLogsFilter.endpoint }}
          </n-tag>
          <n-tag v-if="store.activityLogsFilter.tableName" closable type="info" size="small"
            @close="store.activityLogsFilter.tableName = ''; store.fetchActivityLogs()">
            Tabela: {{ store.activityLogsFilter.tableName }}
          </n-tag>
        </div>

        <n-card class="section-card">
          <template #header>
            <n-text depth="3" style="font-size:0.9rem">
              {{ enrichedActivityLogs.length }} registros (últimas {{ store.activityLogsDays === 1 ? '24 horas' : `${store.activityLogsDays} dias` }})
            </n-text>
          </template>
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

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 4 — LOGS DE ATIVIDADES SUSPEITAS
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="suspicious-logs" tab="⚠️ Logs de Atividades Suspeitas" @click="onSuspiciousLogsTabClick">

        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.suspiciousActivityLogsDays"
            :options="suspiciousPeriodOptions"
            style="width: 160px"
            @update:value="store.fetchSuspiciousActivityLogs()"
          />
          <n-input
            v-model:value="store.suspiciousActivityLogsFilter.deviceDetailId"
            placeholder="Device ID"
            clearable
            style="width: 220px"
            @update:value="debouncedFetchSuspiciousActivityLogs"
          />
          <n-input
            v-model:value="store.suspiciousActivityLogsFilter.ipAddress"
            placeholder="Filtrar por IP"
            clearable
            style="width: 140px"
            @update:value="debouncedFetchSuspiciousActivityLogs"
          />
          <n-auto-complete
            v-model:value="store.suspiciousActivityLogsFilter.reason"
            :options="suspiciousReasonSuggestions"
            :get-show="() => suspiciousReasonSuggestions.length > 0"
            placeholder="Filtrar por razão"
            clearable
            style="width: 220px"
            @update:value="handleSuspiciousReasonInput"
            @select="debouncedFetchSuspiciousActivityLogs"
          />
          <n-input
            v-model:value="store.suspiciousActivityLogsFilter.autoAction"
            placeholder="Ação automática"
            clearable
            style="width: 180px"
            @update:value="debouncedFetchSuspiciousActivityLogs"
          />
          <n-input-number
            v-model:value="store.suspiciousActivityLogsFilter.riskScore"
            placeholder="Risco mínimo"
            clearable
            :min="0"
            :max="10"
            style="width: 140px"
            @update:value="debouncedFetchSuspiciousActivityLogs"
          />
          <n-select
            v-model:value="store.suspiciousActivityLogsFilter.reviewed"
            placeholder="Revisado?"
            clearable
            :options="reviewedOptions"
            style="width: 130px"
            @update:value="store.fetchSuspiciousActivityLogs()"
          />
          <n-button :loading="store.loading" @click="store.fetchSuspiciousActivityLogs()" type="primary" ghost>
            Atualizar
          </n-button>
          <n-button @click="clearSuspiciousFilters()" secondary>
            Limpar filtros
          </n-button>
        </div>

        <div v-if="hasSuspiciousFilters" style="display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap;">
          <n-tag v-if="store.suspiciousActivityLogsFilter.deviceDetailId" closable type="warning" size="small"
            @close="store.suspiciousActivityLogsFilter.deviceDetailId = ''; store.fetchSuspiciousActivityLogs()">
            Device: {{ store.suspiciousActivityLogsFilter.deviceDetailId.slice(0, 8) }}...
          </n-tag>
          <n-tag v-if="store.suspiciousActivityLogsFilter.ipAddress" closable type="info" size="small"
            @close="store.suspiciousActivityLogsFilter.ipAddress = ''; store.fetchSuspiciousActivityLogs()">
            IP: {{ store.suspiciousActivityLogsFilter.ipAddress }}
          </n-tag>
          <n-tag v-if="store.suspiciousActivityLogsFilter.reason" closable type="error" size="small"
            @close="store.suspiciousActivityLogsFilter.reason = ''; store.fetchSuspiciousActivityLogs()">
            Razão: {{ store.suspiciousActivityLogsFilter.reason }}
          </n-tag>
          <n-tag v-if="store.suspiciousActivityLogsFilter.autoAction" closable type="success" size="small"
            @close="store.suspiciousActivityLogsFilter.autoAction = ''; store.fetchSuspiciousActivityLogs()">
            Ação: {{ store.suspiciousActivityLogsFilter.autoAction }}
          </n-tag>
          <n-tag v-if="store.suspiciousActivityLogsFilter.riskScore" closable type="warning" size="small"
            @close="store.suspiciousActivityLogsFilter.riskScore = ''; store.fetchSuspiciousActivityLogs()">
            Risco ≥ {{ store.suspiciousActivityLogsFilter.riskScore }}
          </n-tag>
          <n-tag v-if="store.suspiciousActivityLogsFilter.reviewed" closable type="info" size="small"
            @close="store.suspiciousActivityLogsFilter.reviewed = ''; store.fetchSuspiciousActivityLogs()">
            Revisado: {{ store.suspiciousActivityLogsFilter.reviewed === 'true' ? 'Sim' : 'Não' }}
          </n-tag>
        </div>

        <n-card class="section-card">
          <template #header>
            <n-text depth="3" style="font-size:0.9rem">
              {{ enrichedSuspiciousActivityLogs.length }} registros (últimos {{ store.suspiciousActivityLogsDays }} dias)
            </n-text>
          </template>
          <n-data-table
            :columns="suspiciousActivityColumns"
            :data="enrichedSuspiciousActivityLogs"
            :pagination="{ pageSize: 25 }"
            size="small"
            striped
            :scroll-x="1600"
          />
        </n-card>

      </n-tab-pane>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 5 — LOG DE AÇÃO AUTOMÁTICA
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="auto-action-logs" tab="🤖 Log de ação automática" @click="onAutoActionLogsTabClick">

        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.autoActionLogsDays"
            :options="autoActionPeriodOptions"
            style="width: 160px"
            @update:value="store.fetchAutoActionLogs()"
          />
          <n-auto-complete
            v-model:value="store.autoActionLogsFilter.actionType"
            :options="autoActionTypeSuggestions"
            :get-show="() => autoActionTypeSuggestions.length > 0"
            placeholder="Tipo de ação"
            clearable
            style="width: 200px"
            @update:value="handleAutoActionTypeInput"
            @select="debouncedFetchAutoActionLogs"
          />
          <n-select
            v-model:value="store.autoActionLogsFilter.actionStatus"
            placeholder="Status"
            clearable
            :options="actionStatusOptions"
            style="width: 130px"
            @update:value="store.fetchAutoActionLogs()"
          />
          <n-input
            v-model:value="store.autoActionLogsFilter.deviceDetailId"
            placeholder="Device ID"
            clearable
            style="width: 220px"
            @update:value="debouncedFetchAutoActionLogs"
          />
          <n-input
            v-model:value="store.autoActionLogsFilter.usuarioId"
            placeholder="Usuário ID"
            clearable
            style="width: 220px"
            @update:value="debouncedFetchAutoActionLogs"
          />
          <n-input-number
            v-model:value="store.autoActionLogsFilter.riskScore"
            placeholder="Risco mínimo"
            clearable
            :min="0"
            :max="10"
            style="width: 140px"
            @update:value="debouncedFetchAutoActionLogs"
          />
          <n-input
            v-model:value="store.autoActionLogsFilter.threatReason"
            placeholder="Razão da ameaça"
            clearable
            style="width: 180px"
            @update:value="debouncedFetchAutoActionLogs"
          />
          <n-button :loading="store.loading" @click="store.fetchAutoActionLogs()" type="primary" ghost>
            Atualizar
          </n-button>
          <n-button @click="clearAutoActionFilters()" secondary>
            Limpar filtros
          </n-button>
        </div>

        <div v-if="hasAutoActionFilters" style="display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap;">
          <n-tag v-if="store.autoActionLogsFilter.actionType" closable type="success" size="small"
            @close="store.autoActionLogsFilter.actionType = ''; store.fetchAutoActionLogs()">
            Tipo: {{ store.autoActionLogsFilter.actionType }}
          </n-tag>
          <n-tag v-if="store.autoActionLogsFilter.actionStatus" closable type="info" size="small"
            @close="store.autoActionLogsFilter.actionStatus = ''; store.fetchAutoActionLogs()">
            Status: {{ store.autoActionLogsFilter.actionStatus }}
          </n-tag>
          <n-tag v-if="store.autoActionLogsFilter.deviceDetailId" closable type="warning" size="small"
            @close="store.autoActionLogsFilter.deviceDetailId = ''; store.fetchAutoActionLogs()">
            Device: {{ store.autoActionLogsFilter.deviceDetailId.slice(0, 8) }}...
          </n-tag>
          <n-tag v-if="store.autoActionLogsFilter.usuarioId" closable type="info" size="small"
            @close="store.autoActionLogsFilter.usuarioId = ''; store.fetchAutoActionLogs()">
            Usuário: {{ store.autoActionLogsFilter.usuarioId.slice(0, 8) }}...
          </n-tag>
          <n-tag v-if="store.autoActionLogsFilter.riskScore" closable type="warning" size="small"
            @close="store.autoActionLogsFilter.riskScore = ''; store.fetchAutoActionLogs()">
            Risco ≥ {{ store.autoActionLogsFilter.riskScore }}
          </n-tag>
          <n-tag v-if="store.autoActionLogsFilter.threatReason" closable type="error" size="small"
            @close="store.autoActionLogsFilter.threatReason = ''; store.fetchAutoActionLogs()">
            Ameaça: {{ store.autoActionLogsFilter.threatReason }}
          </n-tag>
        </div>

        <n-card class="section-card">
          <template #header>
            <n-text depth="3" style="font-size:0.9rem">
              {{ enrichedAutoActionLogs.length }} registros (últimos {{ store.autoActionLogsDays }} dias)
            </n-text>
          </template>
          <n-data-table
            :columns="autoActionColumns"
            :data="enrichedAutoActionLogs"
            :pagination="{ pageSize: 25 }"
            size="small"
            striped
            :scroll-x="1800"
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

  <!-- Forbidden devices -->
  <n-drawer v-model:show="drawerOpen.blacklist" :width="DRAWER_W_BLACKLIST" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Dispositivos proibidos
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

  <!-- ── Lockout history drawer ───────────────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.lockoutHistory" width="900" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Histórico de bloqueio de conta
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredLockoutHistory.length }} / {{ store.lockoutHistory.length }}</n-text>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker v-model:value="lohDateRange" type="daterange" clearable placeholder="Últimos 7 dias" style="width:280px" @update:value="() => {}" />
          <n-button secondary size="small" @click="clearLohFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
      </n-space>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!store.lockoutHistory.length && !store.historyLoading" description="Nenhum bloqueio encontrado" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="lockoutHistoryColumns"
          :data="filteredLockoutHistory"
          :pagination="{ pageSize: 15 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Revoked sessions history drawer ──────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.sessions" width="900" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Sessões revogadas
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredRevokedSessions.length }} / {{ store.revokedSessionsHistory.length }}</n-text>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker v-model:value="rsDateRange" type="daterange" clearable placeholder="Últimos 7 dias" style="width:280px" @update:value="() => {}" />
          <n-button secondary size="small" @click="clearRsFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
      </n-space>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!store.revokedSessionsHistory.length && !store.historyLoading" description="Nenhuma sessão revogada encontrada" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="revokedSessionsHistoryColumns"
          :data="filteredRevokedSessions"
          :pagination="{ pageSize: 15 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Forbidden devices history drawer ────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.blacklistHistory" width="960" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Histórico de proibição de dispositivo por usuário
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredBlacklistHistory.length }} / {{ store.blacklistedDevicesHistory.length }}</n-text>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker v-model:value="blhDateRange" type="daterange" clearable placeholder="Últimos 7 dias" style="width:280px" @update:value="() => {}" />
          <n-button secondary size="small" @click="clearBlhFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
      </n-space>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!store.blacklistedDevicesHistory.length && !store.historyLoading" description="Nenhuma entrada encontrada" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="blacklistHistoryColumns"
          :data="filteredBlacklistHistory"
          :pagination="{ pageSize: 15 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Globally forbidden devices drawer ────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.globalBlacklist" width="900" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Dispositivos bloqueados globalmente
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredGloballyBlacklisted.length }} / {{ store.globallyBlacklistedDevices.length }}</n-text>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker v-model:value="gbDateRange" type="daterange" clearable placeholder="Últimos 7 dias" style="width:280px" @update:value="() => {}" />
          <n-button secondary size="small" @click="clearGbFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
      </n-space>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!store.globallyBlacklistedDevices.length && !store.historyLoading" description="Nenhum dispositivo bloqueado globalmente" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="globallyBlacklistedColumns"
          :data="filteredGloballyBlacklisted"
          :pagination="{ pageSize: 15 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Forbidden device history drawer (server-side paginated) ──────────── -->
  <n-drawer v-model:show="fdHistoryDrawerOpen" width="1100" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Histórico de proibição de dispositivo
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
          {{ store.forbiddenDeviceHistoryTotal }} registro(s)
        </n-text>
      </template>

      <!-- Filters row -->
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker 
            v-model:value="fdHistoryDateRange" 
            type="daterange" 
            clearable 
            placeholder="Selecione o período" 
            style="width:280px" 
          />
          <n-button secondary size="small" @click="clearFdHistoryFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Opcional)</n-text>
        </n-space>
        <n-space align="center" style="flex-wrap:wrap">
          <n-input
            v-model:value="fdHistoryFilterDevice"
            placeholder="Filtrar por Device ID…"
            clearable
            style="width:220px"
            @keyup.enter="applyFdHistoryFilters"
            @clear="applyFdHistoryFilters"
          />
          <n-input
            v-model:value="fdHistoryFilterForbiddenBy"
            placeholder="Filtrar por proibido por (ID)…"
            clearable
            style="width:230px"
            @keyup.enter="applyFdHistoryFilters"
            @clear="applyFdHistoryFilters"
          />
          <n-select
            v-model:value="fdHistoryFilterStatus"
            :options="[
              { label: 'Todos', value: '' },
              { label: 'Proibição ativa', value: 'false' },
              { label: 'Removido', value: 'true' },
            ]"
            style="width:180px"
            @update:value="applyFdHistoryFilters"
          />
          <n-button type="primary" size="small" :loading="store.forbiddenDeviceHistoryLoading" @click="applyFdHistoryFilters">
            Filtrar
          </n-button>
        </n-space>
      </n-space>

      <n-spin :show="store.forbiddenDeviceHistoryLoading">
        <n-empty
          v-if="!store.forbiddenDeviceHistory.length && !store.forbiddenDeviceHistoryLoading"
          description="Nenhum registro encontrado"
          style="margin-top:2rem"
        />
        <template v-else>
          <n-data-table
            :columns="fdHistoryColumns"
            :data="enrichedFdHistory"
            :pagination="false"
            size="small"
            striped
            :max-height="drawerTableHeight - 80"
          />
          <div style="display:flex;justify-content:flex-end;margin-top:12px">
            <n-pagination
              v-model:page="fdHistoryPage"
              :page-count="store.forbiddenDeviceHistoryPages"
              :page-size="fdHistoryPageSize"
              :page-sizes="[10, 25, 50, 100]"
              show-size-picker
              @update:page="onFdHistoryPageChange"
              @update:page-size="(size: number) => { fdHistoryPageSize.value = size; applyFdHistoryFilters() }"
            />
          </div>
        </template>
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Revoked grants history drawer ────────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.revokedGrants" width="960" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Permissões revogadas
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredRevokedGrants.length }} / {{ store.revokedGrants.length }}</n-text>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker v-model:value="rgDateRange" type="daterange" clearable placeholder="Últimos 7 dias" style="width:280px" @update:value="() => {}" />
          <n-button secondary size="small" @click="clearRgFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
      </n-space>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!store.revokedGrants.length && !store.historyLoading" description="Nenhuma permissão revogada encontrada" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="revokedGrantsColumns"
          :data="filteredRevokedGrants"
          :pagination="{ pageSize: 15 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── 2FA history drawer ──────────────────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.twoFactorHistory" width="960" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Histórico de política de 2FA por usuário
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredTwoFactorHistory.length }} / {{ store.twoFactorHistory.length }}</n-text>
      </template>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!store.twoFactorHistory.length && !store.historyLoading" description="Nenhuma entrada encontrada" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="twoFactorHistoryColumns"
          :data="filteredTwoFactorHistory"
          :pagination="{ pageSize: 15 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Mobile 2FA enabled history drawer ───────────────────────────────── -->
  <n-drawer v-model:show="mobileEnabledHistoryOpen" width="1000" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Histórico de ativação de 2FA via celular
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
          {{ filteredMobileEnabled.length }} / {{ mobileTfaEnabledRows.length }}
        </n-text>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker v-model:value="mobileEnabledDateRange" type="daterange" clearable placeholder="Últimos 7 dias" style="width:280px" @update:value="() => {}" />
          <n-button secondary size="small" @click="clearMobileEnabledFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
      </n-space>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!mobileTfaEnabledRows.length && !store.historyLoading" description="Nenhum registro encontrado" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="mobileEnabledColumns"
          :data="filteredMobileEnabled"
          :pagination="{ pageSize: 20 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Mobile 2FA required history drawer ───────────────────────────────── -->
  <n-drawer v-model:show="mobileRequiredHistoryOpen" width="1000" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Histórico de obrigatoriedade de 2FA via celular
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
          {{ filteredMobileRequired.length }} / {{ mobileTfaRequiredRows.length }}
        </n-text>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker v-model:value="mobileRequiredDateRange" type="daterange" clearable placeholder="Últimos 7 dias" style="width:280px" @update:value="() => {}" />
          <n-button secondary size="small" @click="clearMobileRequiredFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
      </n-space>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!mobileTfaRequiredRows.length && !store.historyLoading" description="Nenhum registro encontrado" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="mobileRequiredColumns"
          :data="filteredMobileRequired"
          :pagination="{ pageSize: 20 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Email 2FA enabled history drawer ─────────────────────────────────── -->
  <n-drawer v-model:show="emailEnabledHistoryOpen" width="1000" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        Histórico de ativação de 2FA via email
        <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
          {{ filteredEmailEnabled.length }} / {{ emailTfaEnabledRows.length }}
        </n-text>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-date-picker v-model:value="emailEnabledDateRange" type="daterange" clearable placeholder="Últimos 7 dias" style="width:280px" @update:value="() => {}" />
          <n-button secondary size="small" @click="clearEmailEnabledFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
      </n-space>
      <n-spin :show="store.historyLoading">
        <n-empty v-if="!emailTfaEnabledRows.length && !store.historyLoading" description="Nenhum registro encontrado" style="margin-top:2rem" />
        <n-data-table
          v-else
          :columns="emailEnabledColumns"
          :data="filteredEmailEnabled"
          :pagination="{ pageSize: 20 }"
          size="small"
          striped
          :max-height="drawerTableHeight"
        />
      </n-spin>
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
    style="width:560px; max-width:96vw"
    :title="tableRecordModalTitle" :bordered="false" size="medium"
    @after-leave="tableNavStack = []">

    <!-- Back navigation breadcrumb -->
    <div v-if="tableNavStack.length > 1" style="margin-bottom:12px; display:flex; align-items:center; gap:4px; flex-wrap:wrap">
      <template v-for="(entry, i) in tableNavStack" :key="i">
        <n-button
          v-if="i < tableNavStack.length - 1"
          text type="info" size="small"
          @click="tableNavGoTo(i)"
        >{{ entry.tableName }}</n-button>
        <n-text v-else depth="1" style="font-size:13px; font-weight:600">{{ entry.tableName }}</n-text>
        <n-text v-if="i < tableNavStack.length - 1" depth="3" style="font-size:12px">›</n-text>
      </template>
    </div>

    <n-spin :show="store.tableRecordLoading">
      <n-alert v-if="store.error && !store.tableRecordLoading && !store.tableRecord" type="error" style="margin-bottom: 12px">
        {{ store.error }}
      </n-alert>
      <template v-if="store.tableRecord">
        <table class="record-kv-table">
          <tbody>
            <tr v-for="col in store.tableRecord.columns" :key="col">
              <th>{{ col }}</th>
              <td>
                <!-- FK column with a known target table → render as a clickable link -->
                <template v-if="store.tableRecord.fkMap[col] && store.tableRecord.row[col] != null">
                  <n-button
                    text type="info" size="small"
                    style="font-size:13px; font-family:monospace"
                    @click="tableNavDrillDown(
                      store.tableRecord!.fkMap[col].foreignTable,
                      String(store.tableRecord!.row[col])
                    )"
                  >{{ fmtFieldValue(store.tableRecord.row[col]) }}</n-button>
                  <span v-if="store.tableRecord.fkLabels[col]" class="fk-label">
                    · {{ store.tableRecord.fkLabels[col] }}
                  </span>
                </template>
                <!-- Plain value -->
                <template v-else>
                  {{ fmtFieldValue(store.tableRecord.row[col]) }}
                  <span v-if="store.tableRecord.fkLabels[col]" class="fk-label">
                    · {{ store.tableRecord.fkLabels[col] }}
                  </span>
                </template>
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
  NAlert, NInput, NInputNumber, NDrawer, NDrawerContent, NModal, NDivider, NPagination,
  NDialogProvider, createDiscreteApi, darkTheme, NDatePicker, NAutoComplete,
  type DataTableColumns, type AutoCompleteOption,
} from 'naive-ui'
import { useSecurityDashboardStore } from '../stores/SecurityDashboardStore'
import { useAuthStore } from '../stores/AuthStore'

const store  = useSecurityDashboardStore()
const authStore = useAuthStore()
const { dialog } = createDiscreteApi(['dialog'], {
  configProviderProps: { theme: darkTheme },
})

const activeTab = ref('seguranca')

const periodOptions = [
  { label: 'Últimos 7 dias',  value: 7  },
  { label: 'Últimos 30 dias', value: 30 },
  { label: 'Últimos 90 dias', value: 90 },
]

const activityPeriodOptions = [
  { label: 'Últimas 24 horas', value: 1 },
  { label: 'Últimos 3 dias',   value: 3 },
  { label: 'Últimos 7 dias',   value: 7 },
  { label: 'Últimos 30 dias',  value: 30 },
]

const suspiciousPeriodOptions = [
  { label: 'Últimas 24 horas', value: 1 },
  { label: 'Últimos 3 dias',   value: 3 },
  { label: 'Últimos 7 dias',   value: 7 },
  { label: 'Últimos 15 dias',  value: 15 },
  { label: 'Últimos 30 dias',  value: 30 },
]

const autoActionPeriodOptions = [
  { label: 'Últimas 24 horas', value: 1 },
  { label: 'Últimos 3 dias',   value: 3 },
  { label: 'Últimos 7 dias',   value: 7 },
  { label: 'Últimos 15 dias',  value: 15 },
  { label: 'Últimos 30 dias',  value: 30 },
]

const reviewedOptions = [
  { label: 'Sim', value: 'true' },
  { label: 'Não', value: 'false' },
]

const actionStatusOptions = [
  { label: 'Executado', value: 'executed' },
  { label: 'Falhou', value: 'failed' },
  { label: 'Ignorado', value: 'skipped' },
]

const httpMethodOptions = [
  { label: 'GET',    value: 'GET' },
  { label: 'POST',   value: 'POST' },
  { label: 'PUT',    value: 'PUT' },
  { label: 'PATCH',  value: 'PATCH' },
  { label: 'DELETE', value: 'DELETE' },
]

const statusCodeOptions = [
  { label: '200 OK',            value: '200' },
  { label: '201 Created',       value: '201' },
  { label: '400 Bad Request',   value: '400' },
  { label: '401 Unauthorized',  value: '401' },
  { label: '403 Forbidden',     value: '403' },
  { label: '404 Not Found',     value: '404' },
  { label: '500 Server Error',  value: '500' },
]

onMounted(() => {
  if (!authStore.isAdmin) return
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
  openTableRecordModal('usuario', usuarioId)
}

// ─── Table record modal with FK navigation stack ─────────────────────────────
const tableRecordModalOpen  = ref(false)
const tableRecordModalTitle = ref('Detalhes do registro')

interface TableNavEntry { tableName: string; tableId: string }
const tableNavStack = ref<TableNavEntry[]>([])

function openTableRecordModal(tableName: string, tableId: string) {
  tableNavStack.value = [{ tableName, tableId }]
  tableRecordModalTitle.value = tableName
  tableRecordModalOpen.value  = true
  store.fetchTableRecord(tableName, tableId)
}

/** Drill down into a FK — push the current position and load the referenced record. */
function tableNavDrillDown(foreignTable: string, foreignId: string) {
  tableNavStack.value.push({ tableName: foreignTable, tableId: foreignId })
  tableRecordModalTitle.value = foreignTable
  store.fetchTableRecord(foreignTable, foreignId)
}

/** Jump back to any previous entry in the breadcrumb. */
function tableNavGoTo(index: number) {
  const entry = tableNavStack.value[index]
  tableNavStack.value = tableNavStack.value.slice(0, index + 1)
  tableRecordModalTitle.value = entry.tableName
  store.fetchTableRecord(entry.tableName, entry.tableId)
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

function onSuspiciousLogsTabClick() {
  if (!store.suspiciousActivityLogs.length) store.fetchSuspiciousActivityLogs()
}

function onAutoActionLogsTabClick() {
  if (!store.autoActionLogs.length) store.fetchAutoActionLogs()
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
  { title: 'Adicionado',  key: 'forbiddenAt',    render: (row: any) => fmtDate(row.forbiddenAt) },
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
const enrichedBlacklist  = computed(() => splitDatetime(store.blacklistedDevices,    ['forbiddenAt']))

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
const DRAWER_CHROME =  50   // padding + scrollbar + border inside n-drawer-content

/** Total column pixels for scroll-x and drawer width base. */
function colSum(...widths: number[]) { return widths.reduce((a, b) => a + b, 0) }

// Each datetime → 2 columns (date + time)
const TF_COLS  = colSum(W_EMAIL, W_TYPE, W_RESULT, W_REASON, W_DATE_COL, W_TIME_COL)
const LO_COLS  = colSum(W_EMAIL, W_DATE_COL, W_TIME_COL, W_DATE_COL, W_TIME_COL)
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
  dateCol('Data', 'forbiddenAt', blFilters.value, enrichedBlacklist.value),
  timeCol(blFilters.value)('forbiddenAt'),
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

async function handleCopyId(id: string, label: string = 'ID') {
  try {
    await navigator.clipboard.writeText(id)
    window.$message?.success(`${label} copiado para a área de transferência`)
  } catch (e) {
    window.$message?.error(`Erro ao copiar ${label}`)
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

// ─── Session revocation ───────────────────────────────────────────────────────

const seFilters           = ref<Record<string, string>>({})
const sessionRevokeError  = ref<string | null>(null)
const sessionRevokeLoading = ref<string | null>(null)

const enrichedSessions = computed(() => splitDatetime(store.activeSessions, ['created_at', 'last_used_at', 'expires_at']))

const filteredSessions = computed(() =>
  enrichedSessions.value.filter(s => matchesAll(s, seFilters.value))
)

async function handleRevokeSession(sessionId: string) {
  sessionRevokeLoading.value = sessionId
  sessionRevokeError.value   = null
  const result = await store.adminRevokeSession(sessionId)
  sessionRevokeLoading.value = null
  if (!result.ok) sessionRevokeError.value = result.error ?? 'Erro ao revogar sessão'
}

const sessionsColumns = computed<DataTableColumns>(() => [
  {
    key: 'email', width: 180, ellipsis: true,
    title: () => colHeader('Usuário', 'email', seFilters.value),
    render: (row: any) => userCell(row.usuario_id, row.nome, row.email),
  },
  {
    key: 'device_detail_id', width: 115,
    title: () => colHeader('Device', 'device_detail_id', seFilters.value),
    render: (row: any) => row.device_detail_id
      ? h('span', {
          class: 'fp-link',
          title: row.device_detail_id,
          onClick: (e: MouseEvent) => { e.stopPropagation(); openDeviceModal(row.device_detail_id) },
        }, row.device_detail_id.slice(0, 8) + '…')
      : '—',
  },
  {
    key: 'ip_address', width: 130,
    title: () => colHeader('IP', 'ip_address', seFilters.value),
    render: (row: any) => row.ip_address ?? '—',
  },
  dateCol('Criada em',  'created_at',   seFilters.value, enrichedSessions.value),
  timeCol(seFilters.value)('created_at'),
  dateCol('Último uso', 'last_used_at', seFilters.value, enrichedSessions.value),
  timeCol(seFilters.value)('last_used_at'),
  {
    key: '_status', width: 105,
    title: 'Status',
    render: () => h(NTag, { size: 'small', type: 'success' }, { default: () => 'Ativa' }),
  },
  {
    key: 'actions', width: 100,
    title: 'Ações',
    render: (row: any) => h(NButton, {
      size: 'small', type: 'error', ghost: true,
      loading: sessionRevokeLoading.value === row.id,
      onClick: () => handleRevokeSession(row.id),
    }, { default: () => 'Revogar' }),
  },
])

// ─── Device forbidden list ────────────────────────────────────────────────────

const devFilters             = ref<Record<string, string>>({})
const deviceBlacklistError   = ref<string | null>(null)
const deviceBlacklistLoading = ref<string | null>(null)

const enrichedDevices = computed(() => splitDatetime(store.devicesForBlacklist, ['session_created_at']))

const filteredDevices = computed(() =>
  enrichedDevices.value.filter(d => matchesAll(d, devFilters.value))
)

function handleBlacklistDevice(row: any) {
  const doBlacklist = async () => {
    deviceBlacklistLoading.value = row.device_detail_id
    deviceBlacklistError.value   = null
    const result = await store.adminBlacklistDevice(row.usuario_id, row.device_detail_id)
    deviceBlacklistLoading.value = null
    if (!result.ok) deviceBlacklistError.value = result.error ?? 'Erro ao adicionar à lista de proibidos'
  }

  if (row.is_trusted) {
    dialog.warning({
      title: 'Dispositivo confiável',
      content: 'Este dispositivo está marcado como confiável para este usuário. Ao bloqueá-lo, o status de confiável será revogado. Deseja continuar?',
      positiveText: 'Bloquear mesmo assim',
      negativeText: 'Cancelar',
      onPositiveClick: doBlacklist,
    })
  } else {
    doBlacklist()
  }
}

async function handleUnblacklistDevice(row: any) {
  deviceBlacklistLoading.value = row.device_detail_id
  deviceBlacklistError.value   = null
  const result = await store.adminUnblacklistDevice(row.blacklist_entry_id, row.device_detail_id)
  deviceBlacklistLoading.value = null
  if (!result.ok) deviceBlacklistError.value = result.error ?? 'Erro ao remover da lista de proibidos'
}

const W_BL_ACTION = 130

const devicesColumns = computed<DataTableColumns>(() => [
  {
    key: 'email', width: 180, ellipsis: true,
    title: () => colHeader('Usuário', 'email', devFilters.value),
    render: (row: any) => userCell(row.usuario_id, row.nome, row.email),
  },
  {
    key: 'device_detail_id', width: 115,
    title: () => colHeader('Device', 'device_detail_id', devFilters.value),
    render: (row: any) => h('span', {
      class: 'fp-link',
      title: row.device_detail_id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openDeviceModal(row.device_detail_id) },
    }, row.device_detail_id.slice(0, 8) + '…'),
  },
  {
    key: 'device_type', width: 120,
    title: () => colHeaderSelect('Tipo', 'device_type', devFilters.value,
      distinctOpts(enrichedDevices.value, 'device_type')),
    render: (row: any) => row.device_type ?? '—',
  },
  {
    key: 'ip_address', width: 130,
    title: () => colHeader('IP', 'ip_address', devFilters.value),
    render: (row: any) => row.ip_address ?? '—',
  },
  dateCol('Sessão criada', 'session_created_at', devFilters.value, enrichedDevices.value),
  timeCol(devFilters.value)('session_created_at'),
  {
    key: 'blacklisted', width: 115,
    title: () => colHeaderSelect('Status', 'blacklisted', devFilters.value,
      [{ label: 'Bloqueado', value: 'true' }, { label: 'Permitido', value: 'false' }]),
    render: (row: any) => h(NTag, {
      size: 'small',
      type: row.blacklisted ? 'error' : 'success',
    }, { default: () => row.blacklisted ? 'Bloqueado' : 'Permitido' }),
  },
  {
    key: 'actions', width: W_BL_ACTION,
    title: 'Ações',
    render: (row: any) => row.blacklisted
      ? h(NButton, {
          size: 'small', type: 'default', ghost: true,
          loading: deviceBlacklistLoading.value === row.device_detail_id,
          onClick: () => handleUnblacklistDevice(row),
        }, { default: () => 'Remover bloqueio' })
      : h(NButton, {
          size: 'small', type: 'error', ghost: true,
          loading: deviceBlacklistLoading.value === row.device_detail_id,
          onClick: () => handleBlacklistDevice(row),
        }, { default: () => 'Bloquear' }),
  },
])

// ─── Global device forbidden list ────────────────────────────────────────────

const gdFilters            = ref<Record<string, string>>({})
const globalBlacklistError = ref<string | null>(null)
const globalBlacklistLoading = ref<string | null>(null)

const enrichedGlobalDevices = computed(() => splitDatetime(store.allDevices, ['created_at']))

const filteredGlobalDevices = computed(() =>
  enrichedGlobalDevices.value.filter(d => matchesAll(d, gdFilters.value))
)

function handleGlobalBlacklist(row: any) {
  const doGlobalBlacklist = async () => {
    globalBlacklistLoading.value = row.id
    globalBlacklistError.value   = null
    const result = await store.globalBlacklistDevice(row.id)
    globalBlacklistLoading.value = null
    if (!result.ok) globalBlacklistError.value = result.error ?? 'Erro'
  }

  if (row.is_trusted) {
    dialog.warning({
      title: 'Dispositivo confiável',
      content: 'Este dispositivo está marcado como confiável por um ou mais usuários. Ao bloqueá-lo globalmente, todos os registros de confiança serão revogados. Deseja continuar?',
      positiveText: 'Bloquear globalmente mesmo assim',
      negativeText: 'Cancelar',
      onPositiveClick: doGlobalBlacklist,
    })
  } else {
    doGlobalBlacklist()
  }
}

async function handleGlobalUnblacklist(row: any) {
  globalBlacklistLoading.value = row.id
  globalBlacklistError.value   = null
  const result = await store.globalUnblacklistDevice(row.id)
  globalBlacklistLoading.value = null
  if (!result.ok) globalBlacklistError.value = result.error ?? 'Erro'
}

const W_GD_ACTION = 150

const globalDevicesColumns = computed<DataTableColumns>(() => [
  {
    key: 'id', width: 115,
    title: () => colHeader('Device ID', 'id', gdFilters.value),
    render: (row: any) => h('span', {
      class: 'fp-link',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openDeviceModal(row.id) },
    }, row.id.slice(0, 8) + '…'),
  },
  {
    key: 'device_type', width: 120,
    title: () => colHeaderSelect('Tipo', 'device_type', gdFilters.value,
      distinctOpts(enrichedGlobalDevices.value, 'device_type')),
    render: (row: any) => row.device_type ?? '—',
  },
  {
    key: 'fingerprint_hash', width: 145, ellipsis: true,
    title: () => colHeader('Fingerprint', 'fingerprint_hash', gdFilters.value),
    render: (row: any) => row.fingerprint_hash ? row.fingerprint_hash.slice(0, 12) + '…' : '—',
  },
  {
    key: 'user_agent', ellipsis: true,
    title: () => colHeader('User Agent', 'user_agent', gdFilters.value),
    render: (row: any) => row.user_agent ?? '—',
  },
  dateCol('Registrado em', 'created_at', gdFilters.value, enrichedGlobalDevices.value),
  timeCol(gdFilters.value)('created_at'),
  {
    key: 'blacklisted', width: 110,
    title: () => colHeaderSelect('Status', 'blacklisted', gdFilters.value,
      [{ label: 'Bloqueado', value: 'true' }, { label: 'Permitido', value: 'false' }]),
    render: (row: any) => h(NTag, {
      size: 'small',
      type: row.blacklisted ? 'error' : 'success',
    }, { default: () => row.blacklisted ? 'Bloqueado' : 'Permitido' }),
  },
  {
    key: 'blacklisted_by_email', ellipsis: true,
    title: () => colHeader('Bloqueado por', 'blacklisted_by_email', gdFilters.value),
    render: (row: any) => row.blacklisted_by_email ?? '—',
  },
  {
    key: 'linked_users', width: 200, ellipsis: true,
    title: 'Usuários vinculados',
    render: (row: any) => {
      const users: { id: string; email: string; nome: string | null }[] = row.linked_users ?? []
      if (!users.length) return h('span', { style: 'color:#999' }, '—')
      return h('div', { style: 'display:flex;flex-direction:column;gap:2px' },
        users.slice(0, 3).map(u =>
          h('span', {
            class: 'fp-link',
            style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px;display:block',
            title: u.email,
            onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(u.id) },
          }, u.nome ? `${u.nome} (${u.email})` : u.email)
        ).concat(
          users.length > 3
            ? [h('span', { style: 'color:#999;font-size:0.8rem' }, `+${users.length - 3} mais`)]
            : []
        )
      )
    },
  },
  {
    key: 'actions', width: W_GD_ACTION,
    title: 'Ações',
    render: (row: any) => row.blacklisted
      ? h(NButton, {
          size: 'small', type: 'default', ghost: true,
          loading: globalBlacklistLoading.value === row.id,
          onClick: () => handleGlobalUnblacklist(row),
        }, { default: () => 'Remover proibição' })
      : h(NButton, {
          size: 'small', type: 'error', ghost: true,
          loading: globalBlacklistLoading.value === row.id,
          onClick: () => handleGlobalBlacklist(row),
        }, { default: () => 'Bloqueio global' }),
  },
])

// ─── 2FA policy management ────────────────────────────────────────────────────

const tfaFilter      = ref('')
const tfaActionError = ref<string | null>(null)

const filteredTfaStatus = computed(() => {
  const q = tfaFilter.value.toLowerCase()
  if (!q) return store.twoFactorStatusList
  return store.twoFactorStatusList.filter(u =>
    u.email.toLowerCase().includes(q) || (u.nome ?? '').toLowerCase().includes(q)
  )
})

async function handleSetRequired(row: any, required: boolean) {
  const result = await store.adminSetTwoFactorRequired(row.id, required)
  if (!result.ok) tfaActionError.value = result.error ?? 'Erro ao atualizar política'
}

async function handleAdminDisable2FA(row: any) {
  dialog.warning({
    title: 'Desativar 2FA do usuário',
    content: `Desativar o 2FA de ${row.email}? As sessões ativas serão encerradas. A obrigatoriedade permanece — o usuário deverá reconfigurá-lo no próximo login.`,
    positiveText: 'Desativar',
    negativeText: 'Cancelar',
    onPositiveClick: async () => {
      const result = await store.adminDisable2FA(row.id)
      if (!result.ok) tfaActionError.value = result.error ?? 'Erro ao desativar 2FA'
    },
  })
}

const tfaPolicyColumns = computed<DataTableColumns>(() => [
  {
    key: 'nome', width: 180, ellipsis: true,
    title: 'Usuário',
    render: (row: any) => userCell(row.id, row.nome, row.email),
  },
  {
    key: 'mobile_2fa_required', width: 140,
    title: 'Obrigatório (política)',
    render: (row: any) => h(NTag, {
      size: 'small',
      type: row.mobile_2fa_required ? 'warning' : 'default',
    }, { default: () => row.mobile_2fa_required ? 'Obrigatório' : 'Opcional' }),
  },
  {
    key: 'mobile_2fa_enabled', width: 140,
    title: 'Configurado (estado)',
    render: (row: any) => h(NTag, {
      size: 'small',
      type: row.mobile_2fa_enabled ? 'success' : (row.mobile_2fa_required ? 'error' : 'default'),
    }, { default: () => row.mobile_2fa_enabled ? 'Ativo' : 'Inativo' }),
  },
  {
    key: 'actions', width: 260,
    title: 'Ações',
    render: (row: any) => h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, [
      row.mobile_2fa_required
        ? h(NButton, {
            size: 'small', ghost: true, type: 'default',
            onClick: () => handleSetRequired(row, false),
          }, { default: () => 'Remover obrigatoriedade' })
        : h(NButton, {
            size: 'small', ghost: true, type: 'warning',
            onClick: () => handleSetRequired(row, true),
          }, { default: () => 'Tornar obrigatório' }),
      row.mobile_2fa_enabled
        ? h(NButton, {
            size: 'small', ghost: true, type: 'error',
            onClick: () => handleAdminDisable2FA(row),
          }, { default: () => 'Desativar 2FA' })
        : null,
    ].filter(Boolean)),
  },
])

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

const hasActivityFilters = computed(() => 
  store.activityLogsFilter.usuarioId || 
  store.activityLogsFilter.deviceDetailId || 
  store.activityLogsFilter.ipAddress ||
  store.activityLogsFilter.httpMethod ||
  store.activityLogsFilter.statusCode ||
  store.activityLogsFilter.endpoint ||
  store.activityLogsFilter.tableName
)

const hasSuspiciousFilters = computed(() =>
  store.suspiciousActivityLogsFilter.deviceDetailId ||
  store.suspiciousActivityLogsFilter.ipAddress ||
  store.suspiciousActivityLogsFilter.reason ||
  store.suspiciousActivityLogsFilter.autoAction ||
  store.suspiciousActivityLogsFilter.riskScore ||
  store.suspiciousActivityLogsFilter.reviewed
)

const hasAutoActionFilters = computed(() =>
  store.autoActionLogsFilter.actionType ||
  store.autoActionLogsFilter.actionStatus ||
  store.autoActionLogsFilter.deviceDetailId ||
  store.autoActionLogsFilter.usuarioId ||
  store.autoActionLogsFilter.riskScore ||
  store.autoActionLogsFilter.threatReason
)

// Autocomplete suggestions
const userSuggestions = ref<AutoCompleteOption[]>([])
const tableSuggestions = ref<AutoCompleteOption[]>([])
const suspiciousReasonSuggestions = ref<AutoCompleteOption[]>([])
const autoActionTypeSuggestions = ref<AutoCompleteOption[]>([])

let userSuggestionsTimer: ReturnType<typeof setTimeout> | null = null
async function handleUserInput(value: string) {
  if (userSuggestionsTimer) clearTimeout(userSuggestionsTimer)
  
  if (!value || value.length < 2) {
    userSuggestions.value = []
    debouncedFetchActivityLogs()
    return
  }
  
  userSuggestionsTimer = setTimeout(async () => {
    const suggestions = await store.fetchActivityLogUserSuggestions(value)
    userSuggestions.value = suggestions.map(email => ({ label: email, value: email }))
  }, 300)
  
  debouncedFetchActivityLogs()
}

let tableSuggestionsTimer: ReturnType<typeof setTimeout> | null = null
async function handleTableInput(value: string) {
  if (tableSuggestionsTimer) clearTimeout(tableSuggestionsTimer)
  
  if (!value) {
    tableSuggestions.value = []
    debouncedFetchActivityLogs()
    return
  }
  
  tableSuggestionsTimer = setTimeout(async () => {
    const suggestions = await store.fetchActivityLogTableSuggestions(value)
    tableSuggestions.value = suggestions.map(name => ({ label: name, value: name }))
  }, 300)
  
  debouncedFetchActivityLogs()
}

let activityLogsDebounceTimer: ReturnType<typeof setTimeout> | null = null
function debouncedFetchActivityLogs() {
  if (activityLogsDebounceTimer) clearTimeout(activityLogsDebounceTimer)
  activityLogsDebounceTimer = setTimeout(() => {
    store.fetchActivityLogs()
  }, 500)
}

function clearActivityFilters() {
  store.activityLogsFilter.usuarioId      = ''
  store.activityLogsFilter.deviceDetailId = ''
  store.activityLogsFilter.ipAddress      = ''
  store.activityLogsFilter.httpMethod     = ''
  store.activityLogsFilter.statusCode     = ''
  store.activityLogsFilter.endpoint       = ''
  store.activityLogsFilter.tableName      = ''
  userSuggestions.value = []
  tableSuggestions.value = []
  store.fetchActivityLogs()
}

function clearSuspiciousFilters() {
  store.suspiciousActivityLogsFilter.deviceDetailId = ''
  store.suspiciousActivityLogsFilter.ipAddress      = ''
  store.suspiciousActivityLogsFilter.reason         = ''
  store.suspiciousActivityLogsFilter.autoAction     = ''
  store.suspiciousActivityLogsFilter.riskScore      = ''
  store.suspiciousActivityLogsFilter.reviewed       = ''
  suspiciousReasonSuggestions.value = []
  store.fetchSuspiciousActivityLogs()
}

function clearAutoActionFilters() {
  store.autoActionLogsFilter.actionType     = ''
  store.autoActionLogsFilter.actionStatus   = ''
  store.autoActionLogsFilter.deviceDetailId = ''
  store.autoActionLogsFilter.usuarioId      = ''
  store.autoActionLogsFilter.riskScore      = ''
  store.autoActionLogsFilter.threatReason   = ''
  autoActionTypeSuggestions.value = []
  store.fetchAutoActionLogs()
}

// Suspicious activity logs - autocomplete and debounced fetch
let suspiciousReasonTimer: ReturnType<typeof setTimeout> | null = null
async function handleSuspiciousReasonInput(value: string) {
  if (suspiciousReasonTimer) clearTimeout(suspiciousReasonTimer)
  
  if (!value || value.length < 2) {
    suspiciousReasonSuggestions.value = []
    return
  }
  
  suspiciousReasonTimer = setTimeout(async () => {
    const suggestions = await store.fetchSuspiciousActivityReasonSuggestions(value)
    suspiciousReasonSuggestions.value = suggestions.map(s => ({ label: s, value: s }))
  }, 300)
}

let suspiciousLogsDebounceTimer: ReturnType<typeof setTimeout> | null = null
function debouncedFetchSuspiciousActivityLogs() {
  if (suspiciousLogsDebounceTimer) clearTimeout(suspiciousLogsDebounceTimer)
  suspiciousLogsDebounceTimer = setTimeout(() => {
    store.fetchSuspiciousActivityLogs()
  }, 500)
}

// Auto-action logs - autocomplete and debounced fetch
let autoActionTypeTimer: ReturnType<typeof setTimeout> | null = null
async function handleAutoActionTypeInput(value: string) {
  if (autoActionTypeTimer) clearTimeout(autoActionTypeTimer)
  
  if (!value || value.length < 2) {
    autoActionTypeSuggestions.value = []
    return
  }
  
  autoActionTypeTimer = setTimeout(async () => {
    const suggestions = await store.fetchAutoActionTypeSuggestions(value)
    autoActionTypeSuggestions.value = suggestions.map(s => ({ label: s, value: s }))
  }, 300)
}

let autoActionLogsDebounceTimer: ReturnType<typeof setTimeout> | null = null
function debouncedFetchAutoActionLogs() {
  if (autoActionLogsDebounceTimer) clearTimeout(autoActionLogsDebounceTimer)
  autoActionLogsDebounceTimer = setTimeout(() => {
    store.fetchAutoActionLogs()
  }, 500)
}

function filterByUsuario(usuarioId: string) {
  store.activityLogsFilter.usuarioId = usuarioId
  store.fetchActivityLogs()
}

function filterByDevice(deviceDetailId: string) {
  store.activityLogsFilter.deviceDetailId = deviceDetailId
  store.fetchActivityLogs()
}

function handleTableClick(tableName: string, tableId: string | null) {
  console.log('[handleTableClick]', { tableName, tableId })
  
  if (!tableId) {
    dialog.warning({
      title: `Tabela: ${tableName}`,
      content: 'ID do registro não disponível. Deseja filtrar por esta tabela?',
      positiveText: 'Filtrar por esta tabela',
      closable: true,
      onPositiveClick: () => {
        store.activityLogsFilter.tableName = tableName
        store.fetchActivityLogs()
      },
    })
    return
  }

  dialog.info({
    title: `Tabela: ${tableName}`,
    content: `O que você deseja fazer?\n\nID: ${tableId.slice(0, 16)}...`,
    positiveText: 'Filtrar por esta tabela',
    negativeText: 'Ver registro da tabela',
    closable: true,
    onPositiveClick: () => {
      store.activityLogsFilter.tableName = tableName
      store.fetchActivityLogs()
    },
    onNegativeClick: () => {
      console.log('[openTableRecordModal]', { tableName, tableId })
      openTableRecordModal(tableName, tableId)
    },
  })
}

function handleUsuarioClick(usuarioId: string, email: string | null) {
  const displayName = email || usuarioId.slice(0, 8) + '…'
  dialog.info({
    title: `Usuário: ${displayName}`,
    content: 'O que você deseja fazer?',
    positiveText: 'Filtrar por este usuário',
    negativeText: 'Ver detalhes do usuário',
    closable: true,
    onPositiveClick: () => {
      store.activityLogsFilter.usuarioId = usuarioId
      store.fetchActivityLogs()
    },
    onNegativeClick: () => {
      openTableRecordModal('usuario', usuarioId)
    },
  })
}

function handleDeviceClick(deviceDetailId: string) {
  dialog.info({
    title: `Device: ${deviceDetailId.slice(0, 8)}…`,
    content: 'O que você deseja fazer?',
    positiveText: 'Filtrar por este device',
    negativeText: 'Ver detalhes do device',
    closable: true,
    onPositiveClick: () => {
      store.activityLogsFilter.deviceDetailId = deviceDetailId
      store.fetchActivityLogs()
    },
    onNegativeClick: () => {
      openDeviceModal(deviceDetailId)
    },
  })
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

  // No client-side filtering needed - backend handles all filters
  return [...groups.values()]
})

const enrichedSuspiciousActivityLogs = computed(() => {
  return splitDatetime(store.suspiciousActivityLogs, ['createdAt', 'reviewedAt'])
})

const enrichedAutoActionLogs = computed(() => {
  return splitDatetime(store.autoActionLogs, ['executedAt'])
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
  {
    key: 'timestamp', width: W_DATE_COL, title: 'Data',
    render: (row: any) => row.timestamp_date ?? '—',
  },
  {
    key: 'time', width: W_TIME_COL, title: 'Hora',
    render: (row: any) => row.timestamp_time ?? '—',
  },

  {
    key: 'usuarioId', width: AL_UUID_SHORT, title: 'Usuário',
    render: (row: any) => h('span', {
      class: 'fp-link',
      title: `${row.email ?? ''}\n${row.usuarioId}\nClique para opções`,
      onClick: (e: MouseEvent) => {
        e.stopPropagation()
        handleUsuarioClick(row.usuarioId, row.email)
      },
    }, row.email ? row.email.split('@')[0] : row.usuarioId.slice(0, 8) + '…'),
  },

  {
    key: 'deviceDetailId', width: AL_UUID_SHORT, title: 'Device',
    render: (row: any) => row.deviceDetailId
      ? h('span', {
          class: 'fp-link',
          title: `${row.deviceDetailId}\nClique para opções`,
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            handleDeviceClick(row.deviceDetailId)
          },
        }, row.deviceDetailId.slice(0, 8) + '…')
      : '—',
  },

  {
    key: 'ipAddress', width: AL_IP, title: 'IP',
    render: (row: any) => row.ipAddress
      ? h('span', {
          class: 'fp-link',
          title: `${row.ipAddress}\nClique para filtrar`,
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            store.activityLogsFilter.ipAddress = row.ipAddress
            store.fetchActivityLogs()
          },
        }, row.ipAddress)
      : '—',
  },

  {
    key: 'httpMethod', width: AL_METHOD, title: 'Método',
    render: (row: any) => row.httpMethod
      ? h(NTag, {
          size: 'small',
          type: methodTagType(row.httpMethod),
          style: 'cursor:pointer',
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            store.activityLogsFilter.httpMethod = row.httpMethod
            store.fetchActivityLogs()
          },
        }, { default: () => row.httpMethod })
      : '—',
  },

  {
    key: 'statusCode', width: AL_STATUS, title: 'Status',
    render: (row: any) => row.statusCode != null
      ? h(NTag, {
          size: 'small',
          type: statusTagType(row.statusCode),
          style: 'cursor:pointer',
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            store.activityLogsFilter.statusCode = String(row.statusCode)
            store.fetchActivityLogs()
          },
        }, { default: () => String(row.statusCode) })
      : '—',
  },

  {
    key: 'endpoint', width: AL_ENDPOINT, ellipsis: true, title: 'Endpoint',
    render: (row: any) => row.endpoint
      ? h('span', {
          class: 'fp-link',
          title: `${row.endpoint}\nClique para filtrar`,
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            store.activityLogsFilter.endpoint = row.endpoint
            store.fetchActivityLogs()
          },
        }, row.endpoint)
      : '—',
  },

  {
    key: 'tableName', width: AL_TABLE,
    title: () => h('div', [
      h('div', 'Tabela(s) Modificada(s)'),
      h('div', { style: 'font-size:0.7rem;color:var(--n-text-color-disabled,#aaa);font-weight:normal' }, 'clique para opções'),
    ]),
    render: (row: any) => {
      const tables = (row.tables ?? []).filter((t: any) => t.tableId !== null)
      if (tables.length === 0) return '—'
      return h('div', { style: 'display:flex;gap:4px;flex-wrap:wrap' }, 
        tables.map((t: any) => h(NTag, {
          size: 'small',
          type: 'info',
          style: 'cursor:pointer',
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            handleTableClick(t.tableName, t.tableId)
          },
        }, { default: () => t.tableName }))
      )
    },
  },
])

// Suspicious Activity Logs columns
const suspiciousActivityColumns = computed<DataTableColumns>(() => [
  { key: 'createdAt_date', width: W_DATE_COL, title: 'Data', render: (row: any) => row.createdAt_date ?? '—' },
  { key: 'createdAt_time', width: W_TIME_COL, title: 'Hora', render: (row: any) => row.createdAt_time ?? '—' },
  {
    key: 'riskScore', width: 85, title: 'Risco',
    render: (row: any) => {
      const score = row.riskScore
      if (score == null) return '—'
      return h(NTag, {
        type: score >= 8 ? 'error' : score >= 6 ? 'warning' : 'info',
        size: 'small',
        round: true,
      }, { default: () => score })
    }
  },
  {
    key: 'reason', width: 240, title: 'Razão', ellipsis: true,
    render: (row: any) => row.reason ? h('span', {
      class: 'fp-link',
      title: row.reason,
      onClick: () => {
        store.suspiciousActivityLogsFilter.reason = row.reason
        store.fetchSuspiciousActivityLogs()
      }
    }, row.reason) : '—'
  },
  {
    key: 'autoActionTaken', width: 200, title: 'Ação Automática', ellipsis: true,
    render: (row: any) => row.autoActionTaken ? h(NTag, {
      type: 'success',
      size: 'small',
      style: 'cursor:pointer',
      onClick: () => {
        store.suspiciousActivityLogsFilter.autoAction = row.autoActionTaken
        store.fetchSuspiciousActivityLogs()
      }
    }, { default: () => row.autoActionTaken }) : '—'
  },
  {
    key: 'deviceDetailId', width: 130, title: 'Device', ellipsis: true,
    render: (row: any) => row.deviceDetailId ? h('span', {
      class: 'fp-link',
      title: `${row.deviceDetailId}\nClique para filtrar ou visualizar`,
      onClick: () => {
        dialog.info({
          title: 'Device Detail',
          content: `Device ID: ${row.deviceDetailId}`,
          positiveText: 'Filtrar por este device',
          negativeText: 'Visualizar device',
          onPositiveClick: () => {
            store.suspiciousActivityLogsFilter.deviceDetailId = row.deviceDetailId
            store.fetchSuspiciousActivityLogs()
          },
          onNegativeClick: () => openDeviceModal(row.deviceDetailId)
        })
      }
    }, row.deviceDetailId.slice(0, 8) + '…') : '—'
  },
  {
    key: 'reviewed', width: 120, title: 'Revisado',
    render: (row: any) => {
      if (row.reviewedBy) {
        return h('div', [
          h(NTag, { type: 'success', size: 'small' }, { default: () => '✓ Sim' }),
          row.reviewedByEmail ? h('div', { style: 'font-size:0.7rem;color:var(--n-text-color-disabled)' }, row.reviewedByEmail) : null
        ])
      }
      return h(NTag, { type: 'default', size: 'small' }, { default: () => 'Não' })
    }
  },
  {
    key: 'reviewedAt_date', width: 110, title: 'Revisado em',
    render: (row: any) => row.reviewedAt_date ?? '—'
  },
])

// Auto-Action Logs columns
const autoActionColumns = computed<DataTableColumns>(() => [
  { key: 'executedAt_date', width: W_DATE_COL, title: 'Data', render: (row: any) => row.executedAt_date ?? '—' },
  { key: 'executedAt_time', width: W_TIME_COL, title: 'Hora', render: (row: any) => row.executedAt_time ?? '—' },
  {
    key: 'actionType', width: 200, title: 'Tipo de Ação', ellipsis: true,
    render: (row: any) => row.actionType ? h('span', {
      class: 'fp-link',
      title: row.actionType,
      onClick: () => {
        store.autoActionLogsFilter.actionType = row.actionType
        store.fetchAutoActionLogs()
      }
    }, row.actionType) : '—'
  },
  {
    key: 'actionStatus', width: 100, title: 'Status',
    render: (row: any) => {
      const type = row.actionStatus === 'executed' ? 'success' : row.actionStatus === 'failed' ? 'error' : 'warning'
      return h(NTag, {
        type,
        size: 'small',
        style: 'cursor:pointer',
        onClick: () => {
          store.autoActionLogsFilter.actionStatus = row.actionStatus
          store.fetchAutoActionLogs()
        }
      }, { default: () => row.actionStatus })
    }
  },
  {
    key: 'riskScore', width: 85, title: 'Risco',
    render: (row: any) => {
      const score = row.riskScore
      if (score == null) return '—'
      return h(NTag, {
        type: score >= 8 ? 'error' : score >= 6 ? 'warning' : 'info',
        size: 'small',
        round: true,
      }, { default: () => score })
    }
  },
  {
    key: 'threatReason', width: 240, title: 'Razão da Ameaça', ellipsis: true,
    render: (row: any) => row.threatReason ? h('span', {
      class: 'fp-link',
      title: row.threatReason,
      onClick: () => {
        store.autoActionLogsFilter.threatReason = row.threatReason
        store.fetchAutoActionLogs()
      }
    }, row.threatReason) : '—'
  },
  {
    key: 'usuarioId', width: 130, title: 'Usuário', ellipsis: true,
    render: (row: any) => row.usuarioId ? h('span', {
      class: 'fp-link',
      title: `${row.usuarioEmail ?? ''}\n${row.usuarioId}\nClique para filtrar ou visualizar`,
      onClick: () => {
        dialog.info({
          title: 'Usuário',
          content: `Email: ${row.usuarioEmail ?? 'N/A'}\nID: ${row.usuarioId}`,
          positiveText: 'Filtrar por este usuário',
          negativeText: 'Visualizar usuário',
          onPositiveClick: () => {
            store.autoActionLogsFilter.usuarioId = row.usuarioId
            store.fetchAutoActionLogs()
          },
          onNegativeClick: () => openTableRecordModal('usuario', row.usuarioId)
        })
      }
    }, row.usuarioEmail ? row.usuarioEmail.split('@')[0] : row.usuarioId.slice(0, 8) + '…') : '—'
  },
  {
    key: 'deviceDetailId', width: 130, title: 'Device', ellipsis: true,
    render: (row: any) => row.deviceDetailId ? h('span', {
      class: 'fp-link',
      title: `${row.deviceDetailId}\nClique para filtrar ou visualizar`,
      onClick: () => {
        dialog.info({
          title: 'Device Detail',
          content: `Device ID: ${row.deviceDetailId}`,
          positiveText: 'Filtrar por este device',
          negativeText: 'Visualizar device',
          onPositiveClick: () => {
            store.autoActionLogsFilter.deviceDetailId = row.deviceDetailId
            store.fetchAutoActionLogs()
          },
          onNegativeClick: () => openDeviceModal(row.deviceDetailId)
        })
      }
    }, row.deviceDetailId.slice(0, 8) + '…') : '—'
  },
  {
    key: 'ipAddress', width: 140, title: 'IP',
    render: (row: any) => row.ipAddress ?? '—'
  },
  {
    key: 'executionTimeMs', width: 100, title: 'Tempo (ms)',
    render: (row: any) => row.executionTimeMs != null ? String(row.executionTimeMs) : '—'
  },
  {
    key: 'errorMessage', width: 200, title: 'Erro', ellipsis: true,
    render: (row: any) => row.errorMessage ? h('span', {
      class: 'text-error',
      title: row.errorMessage
    }, row.errorMessage) : '—'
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

/** Render a clickable username cell that opens the user modal */
function userCell(usuarioId: string, nome: string | null, email: string) {
  const label = nome ? `${nome} (${email})` : email
  return h('span', {
    class: 'fp-link',
    title: email,
    onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('usuario', usuarioId) },
  }, label)
}

/** Render an "—" or a clickable Device ID chip */
function deviceCell(deviceDetailId: string | null) {
  if (!deviceDetailId) return '—'
  return h('span', {
    class: 'fp-link',
    title: deviceDetailId,
    onClick: (e: MouseEvent) => { e.stopPropagation(); openDeviceModal(deviceDetailId) },
  }, deviceDetailId.slice(0, 8) + '…')
}

const grantsColumns: DataTableColumns = [
  {
    title: 'Usuário', key: 'usuario', width: 200, ellipsis: true,
    render: (row: any) => userCell(row.usuario_id, row.usuario.usuario_nomes?.[0]?.nome ?? null, row.usuario.email),
  },
  { title: 'Funcionalidade', key: 'funcionalidade', width: 150,
    render: (row: any) => h(NTag, { size: 'small' }, { default: () => row.funcionalidade.funcionalidade }) },
  { title: 'Acesso', key: 'acesso', width: 120,
    render: (row: any) => h(NTag, { size: 'small', type: 'info' }, { default: () => row.acesso.acesso }) },
  {
    title: 'Concedido por', key: 'granter', width: 200, ellipsis: true,
    render: (row: any) => userCell(row.granter.id, row.granter.usuario_nomes?.[0]?.nome ?? null, row.granter.email),
  },
  { title: 'Dia',  key: 'granted_at_dia',  width: 110, render: (row: any) => fmtDateOnly(row.granted_at) },
  { title: 'Hora', key: 'granted_at_hora', width: 80,  render: (row: any) => fmtTimeOnly(row.granted_at) },
  {
    title: 'Ações', key: 'actions', width: 110,
    render: (row: any) => h(NButton, {
      size: 'small', type: 'error', ghost: true,
      loading: revokeLoadingId.value === row.id,
      onClick: () => handleRevoke(row),
    }, { default: () => 'Revogar' }),
  },
]

// ─── History drawers ──────────────────────────────────────────────────────────

// ─── Lockout card ─────────────────────────────────────────────────────────────

const loAdminFilters     = ref<Record<string, string>>({})
const lockoutActionError = ref<string | null>(null)

// Per-row duration (minutes) for the lock action — keyed by usuario_id
const lockDuration = ref<Record<string, number>>({})

/** All users merged with their current lockout status — one row per user */
const allUsersLockout = computed(() => {
  const lockoutMap = new Map(store.activeLockoutsAdmin.map(l => [l.usuario_id, l]))
  return store.usuarios.map(u => {
    const lockout = lockoutMap.get(u.id)
    return {
      usuario_id:            u.id,
      email:                 u.email,
      nome:                  u.nome,
      locked:                !!lockout,
      locked_at:             lockout?.locked_at ?? null,
      locked_until:          lockout?.locked_until ?? null,
      locked_by:             lockout?.locked_by ?? null,
      locked_by_email:       lockout?.locked_by_email ?? null,
      locked_by_nome:        lockout?.locked_by_nome ?? null,
    }
  })
})

const enrichedAllUsersLockout = computed(() =>
  splitDatetime(allUsersLockout.value, ['locked_at', 'locked_until'])
)
const filteredAllUsersLockout = computed(() =>
  enrichedAllUsersLockout.value.filter(r => matchesAll(r, loAdminFilters.value))
)

async function handleLockUser(row: any, indefinite: boolean = false) {
  const duration = indefinite ? -1 : (lockDuration.value[row.usuario_id] ?? 60)
  const result = await store.adminLockUser(row.usuario_id, duration)
  if (!result.ok) lockoutActionError.value = result.error ?? 'Erro ao bloquear usuário'
}

async function handleUnlockUser(row: any) {
  const result = await store.adminUnlockUser(row.usuario_id)
  if (!result.ok) lockoutActionError.value = result.error ?? 'Erro ao desbloquear usuário'
}

const adminLockoutColumns = computed<DataTableColumns>(() => [
  {
    key: 'email', width: 190, ellipsis: true,
    title: () => colHeader('Usuário', 'email', loAdminFilters.value),
    render: (row: any) => userCell(row.usuario_id, row.nome, row.email),
  },
  {
    key: 'locked_by_email', width: 175, ellipsis: true,
    title: () => colHeader('Bloqueado por', 'locked_by_email', loAdminFilters.value),
    render: (row: any) => row.locked_by
      ? userCell(row.locked_by, row.locked_by_nome, row.locked_by_email)
      : h('span', { style: 'color:var(--n-text-color-disabled,#aaa)' }, '—'),
  },
  dateCol('Bloqueado em', 'locked_at', loAdminFilters.value, enrichedAllUsersLockout.value),
  timeCol(loAdminFilters.value)('locked_at'),
  {
    key: 'locked_until', width: 135,
    title: () => colHeader('Até', 'locked_until', loAdminFilters.value),
    render: (row: any) => {
      if (!row.locked_until) return '—'
      const lockDate = new Date(row.locked_until)
      const farFuture = new Date()
      farFuture.setFullYear(farFuture.getFullYear() + 50)
      return lockDate > farFuture 
        ? h('span', { style: 'color:#e88;font-weight:500' }, 'Permanente')
        : fmtDate(row.locked_until)
    },
  },
  {
    key: 'locked', width: 115,
    title: () => colHeaderSelect('Status', 'locked', loAdminFilters.value, [
      { label: 'Bloqueado', value: 'true'  },
      { label: 'Ativo',     value: 'false' },
    ]),
    render: (row: any) => h(NTag, {
      size: 'small', type: row.locked ? 'error' : 'success',
    }, { default: () => row.locked ? 'Bloqueado' : 'Ativo' }),
  },
  {
    key: 'actions', width: 220,
    title: () => h('div', [
      h('div', 'Ações'),
      h('div', { style: 'font-size:0.7rem;color:var(--n-text-color-disabled,#aaa);font-weight:normal' }, 'duração em minutos'),
    ]),
    render: (row: any) => row.locked
      ? h(NButton, {
          size: 'small', type: 'default', ghost: true,
          loading: store.lockoutLoading === row.usuario_id,
          onClick: () => handleUnlockUser(row),
        }, { default: () => 'Desbloquear' })
      : h('div', { style: 'display:flex;align-items:center;gap:4px' }, [
          h(NInputNumber, {
            value: lockDuration.value[row.usuario_id] ?? null,
            min: 1, max: 10080, size: 'small',
            showButton: false,
            style: 'width:80px',
            placeholder: 'duração',
            title: 'Duração do bloqueio em minutos (ex: 60 = 1h, 1440 = 1 dia)',
            onUpdateValue: (v: number | null) => {
              lockDuration.value[row.usuario_id] = v ?? 60
            },
            onClick: (e: MouseEvent) => e.stopPropagation(),
          }),
          h('span', { style: 'font-size:0.75rem;color:var(--n-text-color-disabled,#aaa);white-space:nowrap' }, 'min'),
          h(NButton, {
            size: 'small', 
            type: 'warning',
            ghost: true,
            loading: store.lockoutLoading === row.usuario_id,
            onClick: () => handleLockUser(row, false),
          }, { default: () => 'Bloquear' }),
          h(NButton, {
            size: 'small', 
            type: 'error',
            ghost: true,
            loading: store.lockoutLoading === row.usuario_id,
            onClick: () => handleLockUser(row, true),
            title: 'Bloqueio permanente (100 anos)',
          }, { default: () => 'Bloquear ∞' }),
        ]),
  },
])

// ─── History drawers ──────────────────────────────────────────────────────────

type HistoryDrawerKey = 'sessions' | 'blacklistHistory' | 'globalBlacklist' | 'revokedGrants' | 'lockoutHistory' | 'twoFactorHistory'

const historyDrawer = ref<Record<HistoryDrawerKey, boolean>>({
  sessions:          false,
  blacklistHistory:  false,
  globalBlacklist:   false,
  revokedGrants:     false,
  lockoutHistory:    false,
  twoFactorHistory:  false,
})

const historyFetchMap: Record<HistoryDrawerKey, () => Promise<void>> = {
  sessions:          store.fetchRevokedSessionsHistory,
  blacklistHistory:  store.fetchBlacklistedDevicesHistory,
  globalBlacklist:   store.fetchGloballyBlacklistedDevices,
  revokedGrants:     store.fetchRevokedGrants,
  lockoutHistory:    store.fetchLockoutHistory,
  twoFactorHistory:  store.fetchTwoFactorHistory,
}

// ─── Forbidden device history drawer (server-side paginated) ──────────────────

const fdHistoryDrawerOpen      = ref(false)
const fdHistoryPage            = ref(1)
const fdHistoryPageSize        = ref(25)
const fdHistoryFilterDevice    = ref('')
const fdHistoryFilterForbiddenBy = ref('')
const fdHistoryFilterStatus    = ref<'' | 'true' | 'false'>('')
const fdHistoryDateRange       = ref<[number, number] | null>(null)

async function openForbiddenDeviceHistory() {
  fdHistoryDrawerOpen.value = true
  fdHistoryPage.value = 1
  await loadForbiddenDeviceHistory()
}

async function loadForbiddenDeviceHistory() {
  const params: any = {
    page:           fdHistoryPage.value,
    pageSize:       fdHistoryPageSize.value,
    deviceDetailId: fdHistoryFilterDevice.value || undefined,
    forbiddenBy:    fdHistoryFilterForbiddenBy.value || undefined,
    unforbidden:    fdHistoryFilterStatus.value || undefined,
  }
  
  if (fdHistoryDateRange.value) {
    params.startDate = new Date(fdHistoryDateRange.value[0]).toISOString()
    params.endDate = new Date(fdHistoryDateRange.value[1]).toISOString()
  }
  
  await store.fetchForbiddenDeviceHistory(params)
}

async function onFdHistoryPageChange(page: number) {
  fdHistoryPage.value = page
  await loadForbiddenDeviceHistory()
}

async function applyFdHistoryFilters() {
  fdHistoryPage.value = 1
  await loadForbiddenDeviceHistory()
}

function clearFdHistoryFilters() {
  fdHistoryFilterDevice.value = ''
  fdHistoryFilterForbiddenBy.value = ''
  fdHistoryFilterStatus.value = ''
  fdHistoryDateRange.value = null
  applyFdHistoryFilters()
}

const enrichedFdHistory = computed(() =>
  splitDatetime(store.forbiddenDeviceHistory, ['timestamp', 'unforbidden_at'])
)

const fdHistoryColumns = computed<DataTableColumns>(() => [
  {
    key: 'device_detail_id', width: 115,
    title: 'Device ID',
    render: (row: any) => h('span', {
      class: 'fp-link',
      title: row.device_detail_id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openDeviceModal(row.device_detail_id) },
    }, row.device_detail_id.slice(0, 8) + '…'),
  },
  {
    key: 'device_type', width: 110,
    title: 'Tipo',
    render: (row: any) => row.device_type ?? '—',
  },
  {
    key: 'fingerprint_hash', width: 135, ellipsis: true,
    title: 'Fingerprint',
    render: (row: any) => row.fingerprint_hash ? row.fingerprint_hash.slice(0, 12) + '…' : '—',
  },
  {
    key: 'user_agent', ellipsis: true,
    title: 'User Agent',
    render: (row: any) => row.user_agent ?? '—',
  },
  {
    key: 'linked_users', width: 200, ellipsis: true,
    title: 'Usuários vinculados',
    render: (row: any) => {
      const users: { id: string; email: string; nome: string | null }[] = row.linked_users ?? []
      if (!users.length) return h('span', { style: 'color:#999' }, '—')
      return h('div', { style: 'display:flex;flex-direction:column;gap:2px' },
        users.slice(0, 3).map(u =>
          h('span', {
            class: 'fp-link',
            style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px;display:block',
            title: u.email,
            onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(u.id) },
          }, u.nome ? `${u.nome} (${u.email})` : u.email)
        ).concat(
          users.length > 3
            ? [h('span', { style: 'color:#999;font-size:0.8rem' }, `+${users.length - 3} mais`)]
            : []
        )
      )
    },
  },
  {
    key: 'timestamp_date', width: W_DATE_COL,
    title: 'Data proibição',
    render: (row: any) => row.timestamp_date ?? '—',
  },
  {
    key: 'timestamp_time', width: W_TIME_COL,
    title: 'Hora',
    render: (row: any) => row.timestamp_time ?? '—',
  },
  {
    key: 'forbidden_by_email', width: 180, ellipsis: true,
    title: 'Proibido por',
    render: (row: any) => row.forbidden_by
      ? userCell(row.forbidden_by, row.forbidden_by_nome, row.forbidden_by_email ?? row.forbidden_by)
      : '—',
  },
  {
    key: 'unforbidden', width: 110,
    title: 'Status',
    render: (row: any) => h(NTag, {
      size: 'small',
      type: row.unforbidden ? 'success' : 'error',
    }, { default: () => row.unforbidden ? 'Removido' : 'Ativo' }),
  },
  {
    key: 'unforbidden_at_date', width: W_DATE_COL,
    title: 'Data remoção',
    render: (row: any) => row.unforbidden_at_date ?? '—',
  },
  {
    key: 'unforbidden_at_time', width: W_TIME_COL,
    title: 'Hora remoção',
    render: (row: any) => row.unforbidden_at_time ?? '—',
  },
  {
    key: 'unforbidden_by_email', width: 180, ellipsis: true,
    title: 'Removido por',
    render: (row: any) => row.unforbidden_by
      ? userCell(row.unforbidden_by, row.unforbidden_by_nome, row.unforbidden_by_email ?? row.unforbidden_by)
      : '—',
  },
])

async function openHistoryDrawer(key: HistoryDrawerKey) {
  historyDrawer.value[key] = true
  await historyFetchMap[key]()
}

// Per-drawer column filters (same pattern as existing drawers)
const lohFilters = ref<Record<string, string>>({}) // lockout history
const rsFilters  = ref<Record<string, string>>({}) // revoked sessions
const blhFilters = ref<Record<string, string>>({}) // forbidden device history
const gbFilters  = ref<Record<string, string>>({}) // globally blacklisted
const rgFilters  = ref<Record<string, string>>({}) // revoked grants

// Date range filters for history drawers
// Configuration: Change DEFAULT_HISTORY_DAYS to 3 if 7 days is too much data
const DEFAULT_HISTORY_DAYS = 7 // Change to 3 if needed

const getDefaultDateRange = (): [number, number] => {
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - DEFAULT_HISTORY_DAYS)
  return [start.getTime(), end.getTime()]
}

const lohDateRange = ref<[number, number] | null>(getDefaultDateRange())
const rsDateRange  = ref<[number, number] | null>(getDefaultDateRange())
const blhDateRange = ref<[number, number] | null>(getDefaultDateRange())
const gbDateRange  = ref<[number, number] | null>(getDefaultDateRange())
const rgDateRange  = ref<[number, number] | null>(getDefaultDateRange())
const tfhFilters = ref<Record<string, string>>({}) // 2FA history

// Enriched (split datetime virtual fields) + filtered datasets
const enrichedLockoutHistory = computed(() =>
  splitDatetime(store.lockoutHistory, ['locked_at', 'locked_until', 'unlocked_at'])
)
const filteredLockoutHistory = computed(() => {
  // Separate status filter from other filters
  const { expired: statusFilter, ...otherFilters } = lohFilters.value
  
  let filtered = enrichedLockoutHistory.value.filter(r => matchesAll(r, otherFilters))
  
  // Apply custom status filter
  if (statusFilter) {
    filtered = filtered.filter(r => {
      if (statusFilter === 'unlocked') {
        return r.unlocked_at != null
      } else if (statusFilter === 'expired') {
        return !r.unlocked_at && r.expired
      } else if (statusFilter === 'active') {
        return !r.unlocked_at && !r.expired
      }
      return true
    })
  }
  
  // Apply date range filter on locked_at
  if (lohDateRange.value) {
    const [start, end] = lohDateRange.value
    const startDate = new Date(start).setHours(0, 0, 0, 0)
    const endDate = new Date(end).setHours(23, 59, 59, 999)
    
    filtered = filtered.filter(r => {
      if (!r.locked_at) return false
      const lockedDate = new Date(r.locked_at).getTime()
      return lockedDate >= startDate && lockedDate <= endDate
    })
  }
  
  return filtered
})

function clearLohFilters() {
  lohFilters.value = {}
  lohDateRange.value = getDefaultDateRange()
}

const enrichedRevokedSessions = computed(() =>
  splitDatetime(store.revokedSessionsHistory, ['created_at', 'revoked_at'])
)
const filteredRevokedSessions = computed(() => {
  let filtered = enrichedRevokedSessions.value.filter(r => matchesAll(r, rsFilters.value))
  
  // Apply date range filter on revoked_at
  if (rsDateRange.value) {
    const [start, end] = rsDateRange.value
    const startDate = new Date(start).setHours(0, 0, 0, 0)
    const endDate = new Date(end).setHours(23, 59, 59, 999)
    
    filtered = filtered.filter(r => {
      if (!r.revoked_at) return false
      const revokedDate = new Date(r.revoked_at).getTime()
      return revokedDate >= startDate && revokedDate <= endDate
    })
  }
  
  return filtered
})

function clearRsFilters() {
  rsFilters.value = {}
  rsDateRange.value = getDefaultDateRange()
}

const enrichedBlacklistHistory = computed(() =>
  splitDatetime(store.blacklistedDevicesHistory, ['blacklisted_at', 'unblacklisted_at'])
)
const filteredBlacklistHistory = computed(() => {
  let filtered = enrichedBlacklistHistory.value.filter(r => matchesAll(r, blhFilters.value))
  
  // Apply date range filter on blacklisted_at
  if (blhDateRange.value) {
    const [start, end] = blhDateRange.value
    const startDate = new Date(start).setHours(0, 0, 0, 0)
    const endDate = new Date(end).setHours(23, 59, 59, 999)
    
    filtered = filtered.filter(r => {
      if (!r.blacklisted_at) return false
      const blacklistedDate = new Date(r.blacklisted_at).getTime()
      return blacklistedDate >= startDate && blacklistedDate <= endDate
    })
  }
  
  return filtered
})

function clearBlhFilters() {
  blhFilters.value = {}
  blhDateRange.value = getDefaultDateRange()
}

const enrichedGloballyBlacklisted = computed(() =>
  splitDatetime(store.globallyBlacklistedDevices, ['created_at'])
)
const filteredGloballyBlacklisted = computed(() => {
  let filtered = enrichedGloballyBlacklisted.value.filter(r => matchesAll(r, gbFilters.value))
  
  // Apply date range filter on created_at
  if (gbDateRange.value) {
    const [start, end] = gbDateRange.value
    const startDate = new Date(start).setHours(0, 0, 0, 0)
    const endDate = new Date(end).setHours(23, 59, 59, 999)
    
    filtered = filtered.filter(r => {
      if (!r.created_at) return false
      const createdDate = new Date(r.created_at).getTime()
      return createdDate >= startDate && createdDate <= endDate
    })
  }
  
  return filtered
})

function clearGbFilters() {
  gbFilters.value = {}
  gbDateRange.value = getDefaultDateRange()
}

const enrichedRevokedGrants = computed(() =>
  splitDatetime(store.revokedGrants, ['granted_at', 'deleted_at'])
)
const filteredRevokedGrants = computed(() => {
  let filtered = enrichedRevokedGrants.value.filter(r => matchesAll(r, rgFilters.value))
  
  // Apply date range filter on deleted_at
  if (rgDateRange.value) {
    const [start, end] = rgDateRange.value
    const startDate = new Date(start).setHours(0, 0, 0, 0)
    const endDate = new Date(end).setHours(23, 59, 59, 999)
    
    filtered = filtered.filter(r => {
      if (!r.deleted_at) return false
      const deletedDate = new Date(r.deleted_at).getTime()
      return deletedDate >= startDate && deletedDate <= endDate
    })
  }
  
  return filtered
})

function clearRgFilters() {
  rgFilters.value = {}
  rgDateRange.value = getDefaultDateRange()
}

const enrichedTwoFactorHistory = computed(() =>
  splitDatetime(store.twoFactorHistory, ['activated_at', 'cancelled_at'])
)
const filteredTwoFactorHistory = computed(() =>
  enrichedTwoFactorHistory.value.filter(r => matchesAll(r, tfhFilters.value))
)

// ── Lockout history columns ───────────────────────────────────────────────────

const lockoutHistoryColumns = computed<DataTableColumns>(() => [
  {
    key: 'email', width: 190, ellipsis: true,
    title: () => colHeader('Usuário', 'email', lohFilters.value),
    render: (row: any) => userCell(row.usuario_id, row.nome, row.email),
  },
  {
    key: 'device_detail_id', width: 115,
    title: () => colHeader('Device', 'device_detail_id', lohFilters.value),
    render: (row: any) => deviceCell(row.device_detail_id),
  },
  {
    key: 'device_type', width: 110,
    title: () => colHeaderSelect('Tipo', 'device_type', lohFilters.value,
      distinctOpts(enrichedLockoutHistory.value, 'device_type')),
    render: (row: any) => row.device_type ?? '—',
  },
  {
    key: 'locked_by_email', width: 175, ellipsis: true,
    title: () => colHeader('Bloqueado por', 'locked_by_email', lohFilters.value),
    render: (row: any) => row.locked_by
      ? userCell(row.locked_by, row.locked_by_nome, row.locked_by_email)
      : h('span', { style: 'color:var(--n-text-color-disabled,#aaa)' }, '—'),
  },
  {
    key: 'expired', width: 130,
    title: () => colHeaderSelect('Status', 'expired', lohFilters.value, [
      { label: 'Bloqueio Ativo', value: 'active' },
      { label: 'Desbloqueado',   value: 'unlocked' },
      { label: 'Expirado',       value: 'expired' },
    ]),
    render: (row: any) => {
      let status, tagType
      if (row.unlocked_at) {
        status = 'Desbloqueado'
        tagType = 'success'
      } else if (row.expired) {
        status = 'Expirado'
        tagType = 'default'
      } else {
        status = 'Bloqueio Ativo'
        tagType = 'warning'
      }
      return h(NTag, { size: 'small', type: tagType }, { default: () => status })
    },
  },
  dateCol('Data do bloqueio', 'locked_at', lohFilters.value, enrichedLockoutHistory.value),
  { key: 'locked_at_time',    width: W_TIME_COL, title: () => colHeader('Hora do bloqueio',  'locked_at_time',    lohFilters.value), render: (row: any) => row.locked_at_time    ?? '—' },
  dateCol('Bloqueio até',     'locked_until', lohFilters.value, enrichedLockoutHistory.value),
  { key: 'locked_until_time', width: W_TIME_COL, title: () => colHeader('Bloqueio até hora', 'locked_until_time', lohFilters.value), render: (row: any) => row.locked_until_time ?? '—' },
  {
    key: 'unlocked_by_email', width: 180, ellipsis: true,
    title: () => colHeader('Desbloqueado por', 'unlocked_by_email', lohFilters.value),
    render: (row: any) => row.unlocked_by
      ? userCell(row.unlocked_by, row.unlocked_by_nome, row.unlocked_by_email ?? row.unlocked_by)
      : h('span', { style: 'opacity:.5' }, '—'),
  },
  dateCol('Desbloqueio Data', 'unlocked_at', lohFilters.value, enrichedLockoutHistory.value),
  { key: 'unlocked_at_time', width: W_TIME_COL, title: () => colHeader('Desbloqueio Hora', 'unlocked_at_time', lohFilters.value), render: (row: any) => row.unlocked_at_time ?? '—' },
])

// ── Revoked sessions history columns ─────────────────────────────────────────

const revokedSessionsHistoryColumns = computed<DataTableColumns>(() => [
  {
    key: 'id', width: 115,
    title: () => colHeader('Session ID', 'id', rsFilters.value),
    render: (row: any) => h('span', { 
      class: 'fp-link',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); handleCopyId(row.id, 'Session ID') },
      style: 'font-family:monospace;font-size:0.9rem'
    }, row.id?.substring(0, 8) + '…'),
  },
  {
    key: 'email', width: 190, ellipsis: true,
    title: () => colHeader('Usuário', 'email', rsFilters.value),
    render: (row: any) => userCell(row.usuario_id, row.nome, row.email),
  },
  {
    key: 'device_detail_id', width: 115,
    title: () => colHeader('Device', 'device_detail_id', rsFilters.value),
    render: (row: any) => deviceCell(row.device_detail_id),
  },
  {
    key: 'device_type', width: 100,
    title: () => colHeaderSelect('Tipo', 'device_type', rsFilters.value,
      distinctOpts(enrichedRevokedSessions.value, 'device_type')),
    render: (row: any) => row.device_type ?? '—',
  },
  {
    key: 'ip_address', width: 130,
    title: () => colHeader('IP', 'ip_address', rsFilters.value),
    render: (row: any) => row.ip_address ?? '—',
  },
  {
    key: 'revoked_reason', width: 190,
    title: () => colHeaderSelect('Motivo', 'revoked_reason', rsFilters.value,
      distinctOpts(enrichedRevokedSessions.value, 'revoked_reason')),
    render: (row: any) => h(NTag, { size: 'small', type: revokeTagType(row.revoked_reason) }, { default: () => row.revoked_reason ?? '—' }),
  },
  dateCol('Revogada em', 'revoked_at', rsFilters.value, enrichedRevokedSessions.value),
  { key: 'revoked_at_time', width: W_TIME_COL, title: () => colHeader('Revogada em Hora', 'revoked_at_time', rsFilters.value), render: (row: any) => row.revoked_at_time ?? '—' },
  {
    key: 'revoked_by_email', width: 180, ellipsis: true,
    title: () => colHeader('Revogada por', 'revoked_by_email', rsFilters.value),
    render: (row: any) => row.revoked_by
      ? userCell(row.revoked_by, row.revoked_by_nome, row.revoked_by_email ?? row.revoked_by)
      : h('span', { style: 'opacity:.5' }, 'sistema'),
  },
  dateCol('Criada em', 'created_at', rsFilters.value, enrichedRevokedSessions.value),
  { key: 'created_at_time', width: W_TIME_COL, title: () => colHeader('Criada em Hora', 'created_at_time', rsFilters.value), render: (row: any) => row.created_at_time ?? '—' },
])

// ── Blacklist history (per-user) columns ──────────────────────────────────────

const blacklistHistoryColumns = computed<DataTableColumns>(() => [
  {
    key: 'email', width: 190, ellipsis: true,
    title: () => colHeader('Usuário', 'email', blhFilters.value),
    render: (row: any) => userCell(row.usuario_id, row.nome, row.email),
  },
  {
    key: 'device_detail_id', width: 115,
    title: () => colHeader('Device', 'device_detail_id', blhFilters.value),
    render: (row: any) => deviceCell(row.device_detail_id),
  },
  {
    key: 'device_type', width: 100,
    title: () => colHeaderSelect('Tipo', 'device_type', blhFilters.value,
      distinctOpts(enrichedBlacklistHistory.value, 'device_type')),
    render: (row: any) => row.device_type ?? '—',
  },
  {
    key: 'unblacklisted', width: 115,
    title: () => colHeaderSelect('Status', 'unblacklisted', blhFilters.value, [
      { label: 'Bloqueado', value: 'false' },
      { label: 'Permitido', value: 'true'  },
    ]),
    render: (row: any) => h(NTag, { size: 'small', type: row.unblacklisted ? 'success' : 'error' },
      { default: () => row.unblacklisted ? 'Permitido' : 'Bloqueado' }),
  },
  {
    key: 'blacklisted_by_email', width: 180, ellipsis: true,
    title: () => colHeader('Bloqueado por', 'blacklisted_by_email', blhFilters.value),
    render: (row: any) => row.blacklisted_by
      ? userCell(row.blacklisted_by, row.blacklisted_by_nome, row.blacklisted_by_email ?? row.blacklisted_by)
      : h('span', { style: 'opacity:.5' }, '—'),
  },
  dateCol('Bloqueado Data', 'blacklisted_at', blhFilters.value, enrichedBlacklistHistory.value),
  { key: 'blacklisted_at_time', width: W_TIME_COL, title: () => colHeader('Bloqueado Hora', 'blacklisted_at_time', blhFilters.value), render: (row: any) => row.blacklisted_at_time ?? '—' },
  {
    key: 'unblacklisted_by_email', width: 180, ellipsis: true,
    title: () => colHeader('Bloqueio Removido por', 'unblacklisted_by_email', blhFilters.value),
    render: (row: any) => row.unblacklisted_by
      ? userCell(row.unblacklisted_by, row.unblacklisted_by_nome, row.unblacklisted_by_email ?? row.unblacklisted_by)
      : '—',
  },
  dateCol('Data Remoção', 'unblacklisted_at', blhFilters.value, enrichedBlacklistHistory.value),
  { key: 'unblacklisted_at_time', width: W_TIME_COL, title: () => colHeader('Hora Remoção', 'unblacklisted_at_time', blhFilters.value), render: (row: any) => row.unblacklisted_at_time ?? '—' },
])

// ── Globally blacklisted devices columns ──────────────────────────────────────

const globallyBlacklistedColumns = computed<DataTableColumns>(() => [
  {
    key: 'id', width: 115,
    title: () => colHeader('Device ID', 'id', gbFilters.value),
    render: (row: any) => deviceCell(row.id),
  },
  {
    key: 'device_type', width: 110,
    title: () => colHeaderSelect('Tipo', 'device_type', gbFilters.value,
      distinctOpts(enrichedGloballyBlacklisted.value, 'device_type')),
    render: (row: any) => row.device_type ?? '—',
  },
  {
    key: 'fingerprint_hash', width: 145, ellipsis: true,
    title: () => colHeader('Fingerprint', 'fingerprint_hash', gbFilters.value),
    render: (row: any) => row.fingerprint_hash ? row.fingerprint_hash.slice(0, 12) + '…' : '—',
  },
  {
    key: 'user_agent', ellipsis: true,
    title: () => colHeader('User Agent', 'user_agent', gbFilters.value),
    render: (row: any) => row.user_agent ?? '—',
  },
  dateCol('Registrado em', 'created_at', gbFilters.value, enrichedGloballyBlacklisted.value),
  timeCol(gbFilters.value)('created_at'),
  {
    key: 'blacklisted_by_email', width: 190, ellipsis: true,
    title: () => colHeader('Bloqueado por', 'blacklisted_by_email', gbFilters.value),
    render: (row: any) => row.blacklisted_by
      ? userCell(row.blacklisted_by, row.blacklisted_by_nome, row.blacklisted_by_email ?? row.blacklisted_by)
      : '—',
  },
])

// ── Revoked grants columns ────────────────────────────────────────────────────

const revokedGrantsColumns = computed<DataTableColumns>(() => [
  {
    key: 'email', width: 190, ellipsis: true,
    title: () => colHeader('Usuário', 'email', rgFilters.value),
    render: (row: any) => userCell(row.usuario_id, row.nome, row.email),
  },
  {
    key: 'funcionalidade', width: 130,
    title: () => colHeaderSelect('Funcionalidade', 'funcionalidade', rgFilters.value,
      distinctOpts(enrichedRevokedGrants.value, 'funcionalidade')),
    render: (row: any) => h(NTag, { size: 'small' }, { default: () => row.funcionalidade }),
  },
  {
    key: 'acesso', width: 100,
    title: () => colHeaderSelect('Acesso', 'acesso', rgFilters.value,
      distinctOpts(enrichedRevokedGrants.value, 'acesso')),
    render: (row: any) => h(NTag, { size: 'small', type: 'info' }, { default: () => row.acesso }),
  },
  {
    key: 'granter_email', width: 180, ellipsis: true,
    title: () => colHeader('Concedido por', 'granter_email', rgFilters.value),
    render: (row: any) => userCell(row.granted_by, row.granter_nome, row.granter_email),
  },
  dateCol('Concedido em', 'granted_at', rgFilters.value, enrichedRevokedGrants.value),
  timeCol(rgFilters.value)('granted_at'),
  dateCol('Revogado em',  'deleted_at',  rgFilters.value, enrichedRevokedGrants.value),
  timeCol(rgFilters.value)('deleted_at'),
  {
    key: 'deleted_by_email', width: 180, ellipsis: true,
    title: () => colHeader('Revogado por', 'deleted_by_email', rgFilters.value),
    render: (row: any) => row.deleted_by
      ? userCell(row.deleted_by, row.deleted_by_nome, row.deleted_by_email ?? row.deleted_by)
      : '—',
  },
])

// ── Mobile 2FA enabled / required history ─────────────────────────────────────

const mobileEnabledHistoryOpen  = ref(false)
const mobileRequiredHistoryOpen = ref(false)
const mefFilters = ref<Record<string, string>>({}) // mobile enabled filters
const mrfFilters = ref<Record<string, string>>({}) // mobile required filters
const mobileEnabledDateRange  = ref<[number, number] | null>(getDefaultDateRange())
const mobileRequiredDateRange = ref<[number, number] | null>(getDefaultDateRange())

// Derive mobile-only rows from the combined twoFactorHistory store array
const mobileTfaEnabledRows = computed(() =>
  store.twoFactorHistory.filter((r: any) => r.method === 'mobile' && r.kind === 'enabled')
)
const mobileTfaRequiredRows = computed(() =>
  store.twoFactorHistory.filter((r: any) => r.method === 'mobile' && r.kind === 'required')
)

const enrichedMobileEnabled = computed(() =>
  splitDatetime(mobileTfaEnabledRows.value, ['activated_at', 'cancelled_at'])
)
const enrichedMobileRequired = computed(() =>
  splitDatetime(mobileTfaRequiredRows.value, ['activated_at', 'cancelled_at'])
)

const filteredMobileEnabled = computed(() => {
  let filtered = enrichedMobileEnabled.value.filter(r => matchesAll(r, mefFilters.value))
  
  // Apply date range filter on activated_at
  if (mobileEnabledDateRange.value) {
    const [start, end] = mobileEnabledDateRange.value
    const startDate = new Date(start).setHours(0, 0, 0, 0)
    const endDate = new Date(end).setHours(23, 59, 59, 999)
    
    filtered = filtered.filter(r => {
      const timestamp = r.activated_at || r.cancelled_at
      if (!timestamp) return false
      const recordDate = new Date(timestamp).getTime()
      return recordDate >= startDate && recordDate <= endDate
    })
  }
  
  return filtered
})
const filteredMobileRequired = computed(() => {
  let filtered = enrichedMobileRequired.value.filter(r => matchesAll(r, mrfFilters.value))
  
  // Apply date range filter on activated_at
  if (mobileRequiredDateRange.value) {
    const [start, end] = mobileRequiredDateRange.value
    const startDate = new Date(start).setHours(0, 0, 0, 0)
    const endDate = new Date(end).setHours(23, 59, 59, 999)
    
    filtered = filtered.filter(r => {
      const timestamp = r.activated_at || r.cancelled_at
      if (!timestamp) return false
      const recordDate = new Date(timestamp).getTime()
      return recordDate >= startDate && recordDate <= endDate
    })
  }
  
  return filtered
})

async function openMobileEnabledHistory() {
  mobileEnabledHistoryOpen.value = true
  await store.fetchTwoFactorHistory()
}
async function openMobileRequiredHistory() {
  mobileRequiredHistoryOpen.value = true
  await store.fetchTwoFactorHistory()
}

function clearMobileEnabledFilters() {
  mefFilters.value = {}
  mobileEnabledDateRange.value = getDefaultDateRange()
}

function clearMobileRequiredFilters() {
  mrfFilters.value = {}
  mobileRequiredDateRange.value = getDefaultDateRange()
}

function clearEmailEnabledFilters() {
  eefFilters.value = {}
  emailEnabledDateRange.value = getDefaultDateRange()
}

/** Shared column builder for mobile 2FA history tables. */
function mobileHistoryColumns(
  filters: Record<string, string>,
  enriched: ReturnType<typeof computed<any[]>>['value'],
  valueLabel: string,
): DataTableColumns {
  return [
    {
      key: 'usuario_email', width: 200, ellipsis: true,
      title: () => colHeader('Usuário', 'usuario_email', filters),
      render: (row: any) => userCell(row.usuario_id, row.usuario_nome, row.usuario_email),
    },
    {
      key: 'value', width: 110,
      title: () => colHeaderSelect(valueLabel, 'value', filters, [
        { label: 'Sim', value: 'true'  },
        { label: 'Não', value: 'false' },
      ]),
      render: (row: any) => h(NTag, { size: 'small', type: row.value ? 'success' : 'default' },
        { default: () => row.value ? 'Sim' : 'Não' }),
    },
    {
      key: 'activated_by_email', width: 200, ellipsis: true,
      title: () => colHeader('Ativado por', 'activated_by_email', filters),
      render: (row: any) => row.activated_by
        ? userCell(row.activated_by, row.activated_by_nome, row.activated_by_email ?? row.activated_by)
        : h('span', { style: 'opacity:.5' }, '—'),
    },
    dateCol('Data ativação', 'activated_at', filters, enriched),
    { key: 'activated_at_time', width: W_TIME_COL,
      title: () => colHeader('Hora ativação', 'activated_at_time', filters),
      render: (row: any) => row.activated_at_time ?? '—' },
    {
      key: 'cancelled_by_email', width: 200, ellipsis: true,
      title: () => colHeader('Cancelado por', 'cancelled_by_email', filters),
      render: (row: any) => row.cancelled_by
        ? userCell(row.cancelled_by, row.cancelled_by_nome, row.cancelled_by_email ?? row.cancelled_by)
        : h('span', { style: 'opacity:.5' }, '—'),
    },
    dateCol('Data cancelamento', 'cancelled_at', filters, enriched),
    { key: 'cancelled_at_time', width: W_TIME_COL,
      title: () => colHeader('Hora cancelamento', 'cancelled_at_time', filters),
      render: (row: any) => row.cancelled_at_time ?? '—' },
  ]
}

const mobileEnabledColumns = computed<DataTableColumns>(() =>
  mobileHistoryColumns(mefFilters.value, enrichedMobileEnabled.value, 'Ativo')
)
const mobileRequiredColumns = computed<DataTableColumns>(() =>
  mobileHistoryColumns(mrfFilters.value, enrichedMobileRequired.value, 'Obrigatório')
)

// ── Email 2FA card ─────────────────────────────────────────────────────────────

const emailTfaFilter = ref('')

const filteredEmailTfaStatus = computed(() => {
  const q = emailTfaFilter.value.toLowerCase()
  if (!q) return store.twoFactorStatusList
  return store.twoFactorStatusList.filter(u =>
    u.email.toLowerCase().includes(q) || (u.nome ?? '').toLowerCase().includes(q)
  )
})

const emailTfaActionError = ref<string | null>(null)

async function handleAdminSetEmailEnabled(row: any, enabled: boolean) {
  const result = await store.adminSetEmailTwoFactorEnabled(row.id, enabled)
  if (!result.ok) emailTfaActionError.value = result.error ?? 'Erro ao atualizar 2FA por email'
}

const emailTfaPolicyColumns = computed<DataTableColumns>(() => [
  {
    key: 'nome', width: 180, ellipsis: true,
    title: 'Usuário',
    render: (row: any) => userCell(row.id, row.nome, row.email),
  },
  {
    key: 'email_2fa_enabled', width: 145,
    title: 'Estado',
    render: (row: any) => h(NTag, {
      size: 'small',
      type: row.email_2fa_enabled ? 'success' : 'default',
    }, { default: () => row.email_2fa_enabled ? 'Ativo' : 'Inativo' }),
  },
  {
    key: 'actions', width: 180,
    title: 'Ações',
    render: (row: any) => row.email_2fa_enabled
      ? h(NButton, {
          size: 'small', ghost: true, type: 'error',
          onClick: () => handleAdminSetEmailEnabled(row, false),
        }, { default: () => 'Desativar 2FA por email' })
      : h(NButton, {
          size: 'small', ghost: true, type: 'primary',
          onClick: () => handleAdminSetEmailEnabled(row, true),
        }, { default: () => 'Ativar 2FA por email' }),
  },
])

// ── Email 2FA enabled history ──────────────────────────────────────────────────

const emailEnabledHistoryOpen = ref(false)
const eefFilters = ref<Record<string, string>>({})
const emailEnabledDateRange = ref<[number, number] | null>(getDefaultDateRange())

const emailTfaEnabledRows = computed(() =>
  store.twoFactorHistory.filter((r: any) => r.method === 'email' && r.kind === 'enabled')
)

const enrichedEmailEnabled = computed(() =>
  splitDatetime(emailTfaEnabledRows.value, ['activated_at', 'cancelled_at'])
)

const filteredEmailEnabled = computed(() => {
  let filtered = enrichedEmailEnabled.value.filter(r => matchesAll(r, eefFilters.value))
  
  // Apply date range filter on activated_at
  if (emailEnabledDateRange.value) {
    const [start, end] = emailEnabledDateRange.value
    const startDate = new Date(start).setHours(0, 0, 0, 0)
    const endDate = new Date(end).setHours(23, 59, 59, 999)
    
    filtered = filtered.filter(r => {
      const timestamp = r.activated_at || r.cancelled_at
      if (!timestamp) return false
      const recordDate = new Date(timestamp).getTime()
      return recordDate >= startDate && recordDate <= endDate
    })
  }
  
  return filtered
})

async function openEmailEnabledHistory() {
  emailEnabledHistoryOpen.value = true
  await store.fetchTwoFactorHistory()
}

const emailEnabledColumns = computed<DataTableColumns>(() =>
  mobileHistoryColumns(eefFilters.value, enrichedEmailEnabled.value, 'Ativo')
)

// ── 2FA history columns (combined view — kept for the existing globalBlacklist drawer) ──

const twoFactorHistoryColumns = computed<DataTableColumns>(() => [
  {
    key: 'usuario_email', width: 190, ellipsis: true,
    title: () => colHeader('Usuário', 'usuario_email', tfhFilters.value),
    render: (row: any) => userCell(row.usuario_id, row.usuario_nome, row.usuario_email),
  },
  {
    key: 'kind', width: 130,
    title: () => colHeaderSelect('Campo', 'kind', tfhFilters.value, [
      { label: '2FA Ativo',       value: 'enabled'  },
      { label: '2FA Obrigatório', value: 'required' },
    ]),
    render: (row: any) => h(NTag, { size: 'small', type: row.kind === 'enabled' ? 'info' : 'warning' },
      { default: () => row.kind === 'enabled' ? '2FA Ativo' : '2FA Obrigatório' }),
  },
  {
    key: 'method', width: 100,
    title: () => colHeaderSelect('Método', 'method', tfhFilters.value, [
      { label: 'Celular', value: 'mobile' },
      { label: 'Email',   value: 'email'  },
    ]),
    render: (row: any) => h(NTag, { size: 'small', type: row.method === 'mobile' ? 'info' : 'warning' },
      { default: () => row.method === 'mobile' ? 'Celular' : 'Email' }),
  },
  {
    key: 'value', width: 100,
    title: () => colHeaderSelect('Valor', 'value', tfhFilters.value, [
      { label: 'Sim', value: 'true'  },
      { label: 'Não', value: 'false' },
    ]),
    render: (row: any) => h(NTag, { size: 'small', type: row.value ? 'success' : 'default' },
      { default: () => row.value ? 'Sim' : 'Não' }),
  },
  {
    key: 'activated_by_email', width: 190, ellipsis: true,
    title: () => colHeader('Ativado por', 'activated_by_email', tfhFilters.value),
    render: (row: any) => row.activated_by
      ? userCell(row.activated_by, row.activated_by_nome, row.activated_by_email ?? row.activated_by)
      : h('span', { style: 'opacity:.5' }, '—'),
  },
  dateCol('Data ativação', 'activated_at', tfhFilters.value, enrichedTwoFactorHistory.value),
  { key: 'activated_at_time', width: W_TIME_COL,
    title: () => colHeader('Hora ativação', 'activated_at_time', tfhFilters.value),
    render: (row: any) => row.activated_at_time ?? '—' },
  {
    key: 'cancelled_by_email', width: 190, ellipsis: true,
    title: () => colHeader('Cancelado por', 'cancelled_by_email', tfhFilters.value),
    render: (row: any) => row.cancelled_by
      ? userCell(row.cancelled_by, row.cancelled_by_nome, row.cancelled_by_email ?? row.cancelled_by)
      : h('span', { style: 'opacity:.5' }, '—'),
  },
  dateCol('Data cancelamento', 'cancelled_at', tfhFilters.value, enrichedTwoFactorHistory.value),
  { key: 'cancelled_at_time', width: W_TIME_COL,
    title: () => colHeader('Hora cancelamento', 'cancelled_at_time', tfhFilters.value),
    render: (row: any) => row.cancelled_at_time ?? '—' },
])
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

