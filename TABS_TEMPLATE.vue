<!-- ═══════════════════════════════════════════════════════════════════════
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

<!-- ═══════════════════════════════════════════════════════════════════════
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
