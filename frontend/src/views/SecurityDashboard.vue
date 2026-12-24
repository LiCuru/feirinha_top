<template>
  <div class="dashboard">
    <TituloDaAba titulo="Segurança" />
    <!-- FE-06: surface fetch errors that were previously swallowed into store.error
         and rendered in only one modal, so a failed load no longer looks like "no results". -->
    <n-alert
      v-if="store.error"
      type="error"
      title="Erro ao carregar dados"
      closable
      style="margin-bottom: 12px;"
      @close="store.error = null"
    >
      {{ store.error }}
    </n-alert>
    <!--
      Celular (2026-12-18, pedido dela): as doze abas passavam muito da largura
      da tela. No celular a faixa de abas dá lugar a esta grade de três colunas,
      com nomes curtos. A escolha entre faixa e grade é só do CSS (largura da
      tela); as duas mexem no mesmo `activeTab`. No computador nada muda.
      Âmbar em três abas: "Alertas" (alerta crítico ou aviso aberto) e
      "Reembolsos" e "Trocas" (item novo desde a última vez que a pessoa abriu
      aquela aba; ver utils/vistoNaSeguranca.ts). Na faixa do computador, as
      mesmas três ganham uma bolinha laranja com o número.
    -->
    <div class="seguranca-abas-grade" role="tablist" data-test="seg-abas-grade">
      <button
        v-for="a in abasDaGrade"
        :key="a.nome"
        type="button"
        role="tab"
        class="seg-aba-botao"
        :class="{ ativa: activeTab === a.nome, pendente: a.pendentes > 0 }"
        :title="a.titulo"
        :aria-selected="activeTab === a.nome"
        :data-test="'seg-aba-' + a.nome"
        @click="irParaAba(a.nome)"
      >{{ a.rotulo }}</button>
    </div>
    <n-tabs v-model:value="activeTab" type="card" size="large" animated class="seguranca-abas" @update:value="onTabChange">

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 1 — ALERTAS DE SEGURANÇA
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="alerts" :tab="rotuloDaFaixa('🚨 Alertas de Segurança', alertasAbertos)">
       <!-- Sub-abas: o que exige atenção agora × o que já foi alertado (auditoria). -->
       <n-tabs v-model:value="alertasSubAba" type="segment" size="small" class="alertas-subabas" animated>
       <n-tab-pane name="atuais" tab="Alertas atuais">

        <!-- Toolbar -->
        <div class="toolbar">
          <n-button :loading="store.alertsLoading" @click="store.fetchSecurityAlerts()" type="primary" ghost>
            Atualizar alertas
          </n-button>
          <n-button secondary @click="guiaAlertasAberto = true">📖 Guia dos alertas</n-button>
        </div>

        <!-- Error banner -->
        <n-alert v-if="store.alertsError" type="error" :title="'Erro: ' + store.alertsError" class="section-card" />

        <n-spin :show="store.alertsLoading">

          <!-- Alert Summary Cards -->
          <n-grid cols="1 s:2 l:4" :x-gap="12" :y-gap="12" responsive="screen" class="kpi-grid">
            <n-gi>
              <n-card size="small">
                <n-statistic label="🔴 Críticos" :value="store.alertSummary.critical">
                  <template #prefix>
                    <n-badge :value="store.alertSummary.critical" :max="99" type="error" />
                  </template>
                </n-statistic>
              </n-card>
            </n-gi>
            <n-gi>
              <n-card size="small">
                <n-statistic label="⚠️ Avisos" :value="store.alertSummary.warning">
                  <template #prefix>
                    <n-badge :value="store.alertSummary.warning" :max="99" type="warning" />
                  </template>
                </n-statistic>
              </n-card>
            </n-gi>
            <n-gi>
              <n-card size="small">
                <n-statistic label="ℹ️ Informações" :value="store.alertSummary.info">
                  <template #prefix>
                    <n-badge :value="store.alertSummary.info" :max="99" type="info" />
                  </template>
                </n-statistic>
              </n-card>
            </n-gi>
            <n-gi>
              <n-card size="small">
                <n-statistic label="📊 Total" :value="store.alertSummary.total" />
              </n-card>
            </n-gi>
          </n-grid>

          <!-- No alerts message -->
          <n-empty 
            v-if="!store.alertsLoading && store.securityAlerts.length === 0" 
            description="Nenhum alerta de segurança no momento. Tudo está bem! ✅" 
            class="section-card"
            style="margin-top: 2rem;"
          />

          <!-- Alert Cards -->
          <div v-else class="alerts-container">
            <n-card
              v-for="alert in store.securityAlerts"
              :key="alert.id"
              class="alert-card"
              :class="`alert-${alert.severity}`"
              :segmented="{ content: true, footer: 'soft' }"
            >
              <template #header>
                <n-space align="center">
                  <n-tag :type="getAlertTagType(alert.severity)" size="small">
                    {{ getAlertSeverityLabel(alert.severity) }}
                  </n-tag>
                  <n-tag :type="getAlertTypeTagType(alert.type)" size="small" :bordered="false">
                    {{ getAlertTypeLabel(alert.type) }}
                  </n-tag>
                  <n-text strong>{{ alert.title }}</n-text>
                </n-space>
              </template>

              <template #header-extra>
                <n-time :time="new Date(alert.timestamp)" format="dd/MM/yyyy HH:mm" />
              </template>

              <n-text>{{ alert.description }}</n-text>

              <!-- Metadata display -->
              <div v-if="alert.metadata" class="alert-metadata">
                <n-space size="small">
                  <n-tag v-if="alert.metadata.riskScore" size="small" :type="getRiskScoreTagType(alert.metadata.riskScore)">
                    Risco: {{ alert.metadata.riskScore }}
                  </n-tag>
                  <n-tag v-if="alert.metadata.ipAddress" size="small" :bordered="false">
                    IP: {{ alert.metadata.ipAddress }}
                  </n-tag>
                  <n-tag v-if="alert.metadata.usuarioNome" size="small" :bordered="false">
                    👤 {{ alert.metadata.usuarioNome }}
                  </n-tag>
                  <n-tag v-if="alert.metadata.iguais > 1" size="small" type="warning" :bordered="false">
                    ×{{ alert.metadata.iguais }} iguais — revisar uma revisa todas
                  </n-tag>
                  <n-tag v-if="alert.metadata.threatCount" size="small" type="warning">
                    {{ alert.metadata.threatCount }} ameaças
                  </n-tag>
                  <n-tag v-if="alert.metadata.hoursUntilExpiry !== undefined" size="small" type="info">
                    ⏰ {{ alert.metadata.hoursUntilExpiry }}h restantes
                  </n-tag>
                </n-space>
              </div>

              <template #footer>
                <n-space justify="end">
                  <!-- Critical Unreviewed Actions -->
                  <n-button
                    v-if="alert.type === 'critical_unreviewed' && alert.relatedId"
                    size="small"
                    type="primary"
                    @click="confirmMarkAsReviewed(alert)"
                    :loading="reviewingAlert === alert.relatedId"
                  >
                    {{ alert.metadata?.iguais > 1 ? `Marcar ${alert.metadata.iguais} como revisadas` : 'Marcar como revisado' }}
                  </n-button>

                  <!-- Expiring Block Actions -->
                  <n-popover v-if="alert.type === 'expiring_block' && alert.relatedId" trigger="click">
                    <template #trigger>
                      <n-button size="small" type="warning" :loading="extendingBlock === alert.relatedId">
                        Estender bloqueio
                      </n-button>
                    </template>
                    <n-space vertical>
                      <n-text strong>Estender bloqueio por:</n-text>
                      <n-button size="small" @click="handleExtendBlock(alert.relatedId, 6)">6 horas</n-button>
                      <n-button size="small" @click="handleExtendBlock(alert.relatedId, 24)">24 horas</n-button>
                      <n-button size="small" @click="handleExtendBlock(alert.relatedId, 72)">3 dias</n-button>
                      <n-button size="small" @click="handleExtendBlock(alert.relatedId, 168)">7 dias</n-button>
                    </n-space>
                  </n-popover>

                  <!-- View details button -->
                  <n-button
                    size="small"
                    secondary
                    @click="viewAlertDetails(alert)"
                  >
                    Ver detalhes
                  </n-button>
                </n-space>
              </template>
            </n-card>
          </div>

        </n-spin>
       </n-tab-pane>

       <n-tab-pane name="historico" tab="Histórico de alertas">
        <!-- Filtro de período: mesmo cabeçalho de Minhas finanças (presets +
             Início → Fim). Traz os episódios ativos em qualquer momento do intervalo. -->
        <div class="gastos-filtro">
          <div class="filtro-presets">
            <n-button size="small" :type="histPreset === '7' ? 'primary' : 'default'" @click="histAplicarPreset(7)">7 dias</n-button>
            <n-button size="small" :type="histPreset === '30' ? 'primary' : 'default'" @click="histAplicarPreset(30)">30 dias</n-button>
            <n-button size="small" :type="histPreset === 'all' ? 'primary' : 'default'" @click="histAplicarPreset('all')">Tudo</n-button>
          </div>
          <div class="filtro-datas">
            <n-date-picker
              v-model:value="histDesde"
              type="date"
              size="small"
              clearable
              input-readonly
              format="dd/MM/yyyy"
              placeholder="Início"
              style="flex: 1;"
              @update:value="histDatasMudaram"
            />
            <span class="filtro-sep">→</span>
            <n-date-picker
              v-model:value="histAte"
              type="date"
              size="small"
              clearable
              input-readonly
              format="dd/MM/yyyy"
              placeholder="Fim"
              style="flex: 1;"
              @update:value="histDatasMudaram"
            />
          </div>
        </div>

        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="histTipo"
            :options="histTipoOptions"
            placeholder="Todos os tipos"
            clearable
            style="width: 220px"
            @update:value="carregarHistoricoAlertas()"
          />
          <n-button :loading="store.alertHistoricoLoading" @click="carregarHistoricoAlertas()" type="primary" ghost>
            Atualizar
          </n-button>
          <n-button secondary @click="guiaAlertasAberto = true">📖 Guia dos alertas</n-button>
        </div>

        <n-alert v-if="store.alertHistoricoError" type="error" :title="'Erro: ' + store.alertHistoricoError" class="section-card" />

        <n-card class="section-card">
          <template #header>
            <n-text depth="3" style="font-size:0.9rem">
              {{ store.alertHistorico.length }} episódios · {{ histDescricaoJanela }}
            </n-text>
          </template>
          <n-data-table
            :columns="alertHistoricoColumns"
            :data="store.alertHistorico"
            :loading="store.alertHistoricoLoading"
            :pagination="{ pageSize: 25 }"
            size="small"
            striped
            :scroll-x="1890"
          />
        </n-card>
       </n-tab-pane>
       </n-tabs>
      </n-tab-pane>

      <!-- Consultas a dados pessoais e documentos pela moderação (D139). -->
      <n-tab-pane name="consultas" tab="🔎 Consultas a dados">
        <ConsultasDeDados />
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
              <n-form-item label="Motivo">
                <n-input
                  v-model:value="otpForm.reason"
                  type="textarea"
                  :autosize="{ minRows: 1, maxRows: 3 }"
                  placeholder="Motivo da redefinição (obrigatório, registrado na auditoria)"
                />
              </n-form-item>
              <n-form-item>
                <n-button
                  type="warning"
                  :disabled="!otpForm.targetUserId || otpForm.reason.trim().length < 3"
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
              <n-space>
                <n-button size="small" secondary @click="store.fetchActiveLockoutsAdmin()">
                  Atualizar
                </n-button>
                <n-button size="small" secondary @click="openHistoryDrawer('lockoutHistory')">
                  Ver histórico
                </n-button>
              </n-space>
            </template>
            <!-- 2026-11-26: bloqueio (acesso) x suspensão (moderação) — são
                 coisas diferentes e os nomes se parecem. -->
            <n-alert type="info" :show-icon="false" style="margin-bottom:10px" data-test="bloqueio-x-suspensao">
              <p style="margin:0 0 6px">
                <strong>O bloqueio só impede a pessoa de entrar na conta.</strong>
                Os anúncios dela continuam no ar, as vendas em andamento seguem
                e quem compra continua podendo fazer pedido.
              </p>
              <p style="margin:0 0 6px">
                Para tirar a conta e os anúncios do ar, use
                <router-link :to="{ path: '/moderacao', query: { aba: 'usuarios' } }" data-test="link-suspender">Suspender uma conta, na moderação</router-link>.
                Com a suspensão:
              </p>
              <ul style="margin:0; padding-left:18px">
                <li>o perfil e os anúncios saem da vitrine e ninguém consegue fazer pedido novo;</li>
                <li>os pedidos em que o pagamento ainda não foi confirmado são cancelados, e quem comprou é avisado (se já tinha feito o Pix, o aviso pede que guarde o comprovante);</li>
                <li>os pedidos com pagamento já confirmado não são cancelados: quem comprou recebe um aviso de que a conta foi suspensa e que deve guardar o comprovante do Pix;</li>
                <li>os pedidos de um grupo de que a pessoa participa não mudam: para tirar um grupo do ar, use "Suspender grupo", na aba Grupos da moderação.</li>
              </ul>
            </n-alert>
            <n-data-table
              :columns="adminLockoutColumns"
              :data="filteredAllUsersLockout"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
              :scroll-x="760"

            />
            <n-alert v-if="lockoutActionError" type="error" :title="lockoutActionError" closable @close="lockoutActionError = null" style="margin-top:8px" />
          </n-card>

          <!-- Session revocation card -->
          <n-card title="Revogar sessão ativa" class="section-card">
            <template #header-extra>
              <n-space>
                <n-button size="small" secondary @click="store.refreshActiveSessions()">
                  Atualizar
                </n-button>
                <n-button size="small" secondary @click="openHistoryDrawer('sessions')">
                  Ver sessões revogadas
                </n-button>
              </n-space>
            </template>
            <n-data-table
              :columns="sessionsColumns"
              :data="filteredSessions"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
              :scroll-x="760"

            />
            <n-alert v-if="sessionRevokeError" type="error" :title="sessionRevokeError" closable @close="sessionRevokeError = null" style="margin-top:10px" />
          </n-card>

          <!-- Forbidden device card -->
          <n-card title="Proibição de dispositivo por usuário" class="section-card">
            <template #header-extra>
              <n-space>
                <n-button size="small" secondary @click="store.refreshDevicesForBlacklist()">
                  Atualizar
                </n-button>
                <n-button size="small" secondary @click="openHistoryDrawer('blacklistHistory')">
                  Ver histórico
                </n-button>
              </n-space>
            </template>
            <n-data-table
              :columns="devicesColumns"
              :data="filteredDevices"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
              :scroll-x="760"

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
              <n-space>
                <n-button size="small" secondary @click="store.refreshAllDevices()">
                  Atualizar
                </n-button>
                <n-button size="small" secondary @click="openForbiddenDeviceHistory()">
                  Histórico de proibição de dispositivo
                </n-button>
              </n-space>
            </template>
            <n-data-table
              :columns="globalDevicesColumns"
              :data="filteredGlobalDevices"
              :pagination="{ pageSize: 10 }"
              size="small"
              striped
              :scroll-x="760"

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
                <n-button size="small" secondary @click="store.fetchTwoFactorStatus()">
                  Atualizar
                </n-button>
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
              :scroll-x="760"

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
              <n-space>
                <n-button size="small" secondary @click="store.fetchTwoFactorStatus()">
                  Atualizar
                </n-button>
                <n-button size="small" secondary @click="openEmailEnabledHistory()">
                  Histórico de ativação
                </n-button>
              </n-space>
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
              :scroll-x="760"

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
              :scroll-x="760"

            />
          </n-card>

        </n-spin>
      </n-tab-pane>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 3 — LOGS DE ATIVIDADE
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="activity" tab="📋 Logs de Atividade">

        <!-- App instalado (PWA): contado a partir destes mesmos logs
             (POST /auth/pwa/aberto e /auth/pwa/instalado). -->
        <n-alert v-if="pwaUso" type="info" :show-icon="false" style="margin-bottom: 12px" data-testid="pwa-uso">
          <strong>App instalado:</strong>
          {{ pwaUso.pessoas_no_periodo }} {{ pwaUso.pessoas_no_periodo === 1 ? 'pessoa abriu' : 'pessoas abriram' }}
          o app pelo ícone nos últimos {{ pwaUso.dias }} dias
          ({{ pwaUso.pessoas_total }} em todo o registro guardado).
          O navegador avisou a instalação de {{ pwaUso.instalacoes_avisadas }}
          {{ pwaUso.instalacoes_avisadas === 1 ? 'pessoa' : 'pessoas' }} — só Chrome/Android e computador avisam; iPhone e Firefox não.
          <br>
          <n-text depth="3" style="font-size: 0.85rem">
            É estimativa: conta quem abriu logada pelo ícone; não enxerga quem desinstalou nem quem instalou e nunca abriu.
            Para ver as linhas, filtre o endpoint por <code>/auth/pwa</code>.
          </n-text>
        </n-alert>

        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.activityLogsDays"
            :options="activityPeriodOptions"
            style="width: 160px"
            @update:value="activityLogsCustomDateRange = null; store.fetchActivityLogs()"
            :disabled="!!activityLogsCustomDateRange"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker 
            v-model:value="activityLogsCustomDateRange" 
            type="daterange" 
            clearable 
            placeholder="Selecionar período" 
            style="width:280px" 
            @update:value="onActivityLogsCustomDateChange"
          />
          <n-button v-if="activityLogsCustomDateRange" secondary size="small" @click="clearActivityLogsCustomDate">
            Usar dias predefinidos
          </n-button>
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
            v-model:value="store.activityLogsFilter.sessaoId"
            placeholder="Id da sessão"
            clearable
            style="width: 220px"
            data-testid="filtro-sessao"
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
          <n-tag v-if="store.activityLogsFilter.sessaoId" closable type="error" size="small"
            @close="store.activityLogsFilter.sessaoId = ''; store.fetchActivityLogs()">
            Sessão: {{ store.activityLogsFilter.sessaoId }}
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
              <template v-if="store.activityLogsFilter.sessaoId"> · só o que esta sessão fez; atividade anterior a 03/11/2026 não tem sessão gravada</template>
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
      <n-tab-pane name="suspicious-logs" tab="⚠️ Logs de Atividades Suspeitas">

        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.suspiciousActivityLogsDays"
            :options="suspiciousPeriodOptions"
            style="width: 160px"
            @update:value="suspiciousLogsCustomDateRange = null; store.fetchSuspiciousActivityLogs()"
            :disabled="!!suspiciousLogsCustomDateRange"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker 
            v-model:value="suspiciousLogsCustomDateRange" 
            type="daterange" 
            clearable 
            placeholder="Selecionar período" 
            style="width:280px" 
            @update:value="onSuspiciousLogsCustomDateChange"
          />
          <n-button v-if="suspiciousLogsCustomDateRange" secondary size="small" @click="clearSuspiciousLogsCustomDate">
            Usar dias predefinidos
          </n-button>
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
          <n-input
            v-model:value="store.suspiciousActivityLogsFilter.usuarioId"
            placeholder="Usuário ID"
            clearable
            style="width: 220px"
            @update:value="debouncedFetchSuspiciousActivityLogs"
          />
          <n-select
            v-model:value="store.suspiciousActivityLogsFilter.reason"
            :options="threatReasonOptions"
            placeholder="Filtrar por razão"
            clearable
            filterable
            style="width: 220px"
            @update:value="store.fetchSuspiciousActivityLogs()"
          />
          <n-select
            v-model:value="store.suspiciousActivityLogsFilter.autoAction"
            :options="autoActionTypeOptions"
            placeholder="Ação automática"
            clearable
            filterable
            style="width: 180px"
            @update:value="store.fetchSuspiciousActivityLogs()"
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
          <n-tag v-if="store.suspiciousActivityLogsFilter.usuarioId" closable type="info" size="small"
            @close="store.suspiciousActivityLogsFilter.usuarioId = ''; store.fetchSuspiciousActivityLogs()">
            Usuário: {{ store.suspiciousActivityLogsFilter.usuarioId.slice(0, 8) }}...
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
            @close="store.suspiciousActivityLogsFilter.riskScore = undefined; store.fetchSuspiciousActivityLogs()">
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
            :scroll-x="2030"
          />
        </n-card>

      </n-tab-pane>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 5 — LOG DE AÇÃO AUTOMÁTICA
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="auto-action-logs" tab="🤖 Log de ação automática">

        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.autoActionLogsDays"
            :options="autoActionPeriodOptions"
            style="width: 160px"
            @update:value="autoActionLogsCustomDateRange = null; store.fetchAutoActionLogs()"
            :disabled="!!autoActionLogsCustomDateRange"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker 
            v-model:value="autoActionLogsCustomDateRange" 
            type="daterange" 
            clearable 
            placeholder="Selecionar período" 
            style="width:280px" 
            @update:value="onAutoActionLogsCustomDateChange"
          />
          <n-button v-if="autoActionLogsCustomDateRange" secondary size="small" @click="clearAutoActionLogsCustomDate">
            Usar dias predefinidos
          </n-button>
          <n-select
            v-model:value="store.autoActionLogsFilter.actionType"
            :options="autoActionTypeOptions"
            placeholder="Tipo de ação"
            clearable
            filterable
            style="width: 200px"
            @update:value="store.fetchAutoActionLogs()"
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
          <n-select
            v-model:value="store.autoActionLogsFilter.threatReason"
            :options="threatReasonOptions"
            placeholder="Razão da ameaça"
            clearable
            filterable
            style="width: 180px"
            @update:value="store.fetchAutoActionLogs()"
          />
          <n-select
            v-model:value="store.autoActionLogsFilter.reviewed"
            placeholder="Revisado?"
            clearable
            :options="reviewedOptions"
            style="width: 130px"
            @update:value="store.fetchAutoActionLogs()"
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
            @close="store.autoActionLogsFilter.riskScore = undefined; store.fetchAutoActionLogs()">
            Risco ≥ {{ store.autoActionLogsFilter.riskScore }}
          </n-tag>
          <n-tag v-if="store.autoActionLogsFilter.threatReason" closable type="error" size="small"
            @close="store.autoActionLogsFilter.threatReason = ''; store.fetchAutoActionLogs()">
            Ameaça: {{ store.autoActionLogsFilter.threatReason }}
          </n-tag>
          <n-tag v-if="store.autoActionLogsFilter.reviewed" closable type="info" size="small"
            @close="store.autoActionLogsFilter.reviewed = ''; store.fetchAutoActionLogs()">
            Revisado: {{ store.autoActionLogsFilter.reviewed === 'true' ? 'Sim' : 'Não' }}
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
            :scroll-x="2100"
          />
        </n-card>

      </n-tab-pane>

      <!-- ═══════════════════════════════════════════════════════════════════════
           TAB 6 — IP BLOCKS MANAGEMENT
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="ip-blocks" tab="🌐 Bloqueio de IPs">

        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-input
            v-model:value="store.ipBlocksFilter.ipAddress"
            placeholder="Filtrar por IP"
            clearable
            style="width: 160px"
            @update:value="debouncedFetchIPBlocks"
          />
          <n-select
            v-model:value="store.ipBlocksFilter.status"
            placeholder="Status"
            :options="ipBlockStatusOptions"
            style="width: 150px"
            @update:value="store.fetchIPBlocks()"
          />
          <n-select
            v-model:value="store.ipBlocksFilter.blockedBy"
            placeholder="Bloqueado por"
            :options="ipBlockedByOptions"
            style="width: 150px"
            @update:value="store.fetchIPBlocks()"
          />
          <n-input-number
            v-model:value="store.ipBlocksFilter.riskScore"
            placeholder="Risco mínimo"
            clearable
            :min="0"
            :max="10"
            style="width: 140px"
            @update:value="debouncedFetchIPBlocks"
          />
          <n-button :loading="store.loading" @click="store.fetchIPBlocks()" type="primary" ghost>
            Atualizar
          </n-button>
          <n-button v-if="hasIPBlockFilters" @click="clearIPBlockFilters()" secondary>
            Limpar filtros
          </n-button>
          <n-button @click="openBlockIPModal()" type="warning">
            Bloquear IP
          </n-button>
          <n-button @click="openIPBlockHistory()" secondary>
            📜 Ver histórico
          </n-button>
        </div>

        <div v-if="hasIPBlockFilters" style="display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap;">
          <n-tag v-if="store.ipBlocksFilter.ipAddress" closable type="info" size="small"
            @close="store.ipBlocksFilter.ipAddress = ''; store.fetchIPBlocks()">
            IP: {{ store.ipBlocksFilter.ipAddress }}
          </n-tag>
          <n-tag v-if="store.ipBlocksFilter.status !== 'active'" closable type="warning" size="small"
            @close="store.ipBlocksFilter.status = 'active'; store.fetchIPBlocks()">
            Status: {{ store.ipBlocksFilter.status }}
          </n-tag>
          <n-tag v-if="store.ipBlocksFilter.blockedBy !== 'all'" closable type="success" size="small"
            @close="store.ipBlocksFilter.blockedBy = 'all'; store.fetchIPBlocks()">
            Bloqueado: {{ store.ipBlocksFilter.blockedBy }}
          </n-tag>
          <n-tag v-if="store.ipBlocksFilter.riskScore" closable type="error" size="small"
            @close="store.ipBlocksFilter.riskScore = undefined; store.fetchIPBlocks()">
            Risco ≥ {{ store.ipBlocksFilter.riskScore }}
          </n-tag>
        </div>

        <n-card class="section-card">
          <template #header>
            <n-text depth="3" style="font-size:0.9rem">
              {{ enrichedIPBlocks.length }} bloqueios de IP
            </n-text>
          </template>
          <n-data-table
            :columns="ipBlockColumns"
            :data="enrichedIPBlocks"
            :pagination="{ pageSize: 25 }"
            size="small"
            striped
            :scroll-x="1600"
          />
        </n-card>

      </n-tab-pane>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB — REEMBOLSOS CONTESTADOS (só leitura)
           Comprador disse "não recebi" num reembolso por fora. A plataforma
           não arbitra; o operador olha PADRÕES (contagem por lado no período).
           Ver docs/REEMBOLSO_CONTESTACAO.md.
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="reembolsos" :tab="rotuloDaFaixa('💸 Reembolsos contestados', novosReembolsos)">
        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.reembolsosContestadosDays"
            :options="[{ label: '7 dias', value: 7 }, { label: '30 dias', value: 30 }, { label: '90 dias', value: 90 }, { label: '365 dias', value: 365 }]"
            style="width: 130px"
            @update:value="store.fetchReembolsosContestados()"
          />
          <n-button :loading="store.reembolsosContestadosLoading" @click="store.fetchReembolsosContestados()" type="primary" ghost>
            Atualizar
          </n-button>
        </div>
        <n-card class="section-card">
          <template #header>
            <n-text depth="3" style="font-size:0.9rem">
              {{ store.reembolsosContestados.length }} contestações ·
              {{ store.reembolsosContestados.filter(r => r.aberta).length }} abertas
            </n-text>
          </template>
          <n-empty v-if="!store.reembolsosContestados.length && !store.reembolsosContestadosLoading" description="Nenhuma contestação no período" />
          <n-data-table
            v-else
            :columns="reembolsoContestadoColumns"
            :data="store.reembolsosContestados"
            :pagination="{ pageSize: 25 }"
            size="small"
            striped
            :scroll-x="1300"
          />
        </n-card>
      </n-tab-pane>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB — COMPROVANTES RECUSADOS (só leitura)
           Vendedor disse "não confere" sobre o comprovante de Pix do comprador.
           Um comprador recusado por VENDEDORES DIFERENTES é o padrão do
           comprovante reciclado. Ver docs/COMPROVANTE_PIX_RECUSA.md.
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="comprovantes" tab="🧾 Comprovantes recusados">
        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.comprovantesRecusadosDays"
            :options="[{ label: '7 dias', value: 7 }, { label: '30 dias', value: 30 }, { label: '90 dias', value: 90 }, { label: '365 dias', value: 365 }]"
            style="width: 130px"
            @update:value="store.fetchComprovantesRecusados()"
          />
          <n-button :loading="store.comprovantesRecusadosLoading" @click="store.fetchComprovantesRecusados()" type="primary" ghost>
            Atualizar
          </n-button>
          <!-- D56: motivo das ações por linha (quarentena / suspender). Fica
               no log de ações e vira o aviso à pessoa — por isso é obrigatório. -->
          <n-input v-model:value="acaoCompradorMotivo" placeholder="Motivo para quarentena/suspensão (obrigatório, vai no aviso à pessoa)" style="flex: 1; min-width: 260px;" />
        </div>
        <n-alert v-if="store.comprovantesRecusadosError" type="error" :title="store.comprovantesRecusadosError" closable style="margin-bottom: 8px;" @close="store.comprovantesRecusadosError = null" />
        <n-alert v-if="store.acaoCompradorMsg" type="info" :title="store.acaoCompradorMsg" closable style="margin-bottom: 8px;" @close="store.acaoCompradorMsg = null" />
        <n-card class="section-card">
          <template #header>
            <n-text depth="3" style="font-size:0.9rem">
              {{ store.comprovantesRecusados.length }} recusas ·
              {{ store.comprovantesRecusados.filter(r => r.aguardandoReenvio).length }} aguardando reenvio ·
              {{ store.comprovantesRecusados.filter(r => r.vendedoresDistintosComprador >= 2).length }} de compradores recusados por 2+ vendedores
            </n-text>
          </template>
          <n-empty v-if="!store.comprovantesRecusados.length && !store.comprovantesRecusadosLoading" description="Nenhuma recusa no período" />
          <n-data-table
            v-else
            :columns="comprovanteRecusadoColumns"
            :data="store.comprovantesRecusados"
            :pagination="{ pageSize: 25 }"
            size="small"
            striped
            :scroll-x="1400"
          />
        </n-card>
      </n-tab-pane>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB 7 — VISUALIZAÇÃO DE DISPOSITIVO POR ID
      ═══════════════════════════════════════════════════════════════════════ -->
      <!-- Auditoria do @: quem já usou um @ (usuários e grupos), com data e origem. -->
      <n-tab-pane name="slugs" tab="🔎 Busca de @">
        <div class="slug-busca">
          <n-input v-model:value="slugBuscaTermo" placeholder="@username ou @grupo" clearable style="max-width: 320px;" @keyup.enter="buscarSlug" />
          <n-button type="primary" :loading="store.slugBuscaLoading" @click="buscarSlug">Buscar</n-button>
        </div>
        <p class="slug-busca-ajuda">
          Responde "quem era @x em tal data": lista todas as contas e grupos que já usaram o @, com a data em que assumiram.
          Um @ liberado pode ser assumido por outra conta — o histórico é append-only.
        </p>
        <template v-if="store.slugBusca">
          <h3 class="slug-busca-titulo">Usuários ({{ store.slugBusca.usuarios.length }})</h3>
          <n-empty v-if="store.slugBusca.usuarios.length === 0" description="Nenhum usuário usou este @" size="small" />
          <n-table v-else size="small" :single-line="false">
            <thead><tr><th>Usuário</th><th>Email</th><th>Assumiu em</th><th>Origem</th><th>Atual</th><th></th></tr></thead>
            <tbody>
              <tr v-for="u in store.slugBusca.usuarios" :key="u.usuario_id + (u.timestamp ?? '')">
                <td>{{ u.nome ?? '—' }}<br /><span class="mono small">{{ u.usuario_id }}</span></td>
                <td>{{ u.email }}</td>
                <td>{{ u.timestamp ? fmtDate(u.timestamp) : 'antes do histórico' }}</td>
                <td>{{ u.origem ?? '—' }}</td>
                <td><n-tag size="small" :type="u.atual ? 'success' : 'default'">{{ u.atual ? 'sim' : 'não' }}</n-tag></td>
                <td><n-button size="tiny" tertiary @click="openUserDetail(u.usuario_id)">Detalhes</n-button></td>
              </tr>
            </tbody>
          </n-table>
          <h3 class="slug-busca-titulo">Grupos ({{ store.slugBusca.grupos.length }})</h3>
          <n-empty v-if="store.slugBusca.grupos.length === 0" description="Nenhum grupo usou este @" size="small" />
          <n-table v-else size="small" :single-line="false">
            <thead><tr><th>Grupo</th><th>Assumiu em</th><th>Origem</th><th>Atual</th></tr></thead>
            <tbody>
              <tr v-for="g in store.slugBusca.grupos" :key="g.grupo_id + (g.timestamp ?? '')">
                <td>{{ g.nome ?? '—' }}<br /><span class="mono small">{{ g.grupo_id }}</span></td>
                <td>{{ g.timestamp ? fmtDate(g.timestamp) : 'antes do histórico' }}</td>
                <td>{{ g.origem ?? '—' }}</td>
                <td><n-tag size="small" :type="g.atual ? 'success' : 'default'">{{ g.atual ? 'sim' : 'não' }}</n-tag></td>
              </tr>
            </tbody>
          </n-table>
        </template>
      </n-tab-pane>

      <n-tab-pane name="deviceview" tab="📱 Visualização de Dispositivo">
        
        <!-- Search Input -->
        <div class="toolbar">
          <n-input
            v-model:value="store.deviceDetailViewSearchId"
            placeholder="Digite um device_detail_id (UUID)"
            clearable
            style="max-width: 450px;"
          />
          <n-button
            type="primary"
            :loading="store.deviceDetailViewLoading"
            :disabled="!store.deviceDetailViewSearchId"
            @click="handleSearchDevice"
          >
            Buscar
          </n-button>
        </div>

        <!-- Error Display -->
        <n-alert
          v-if="store.deviceDetailViewError"
          type="error"
          title="Erro ao buscar dispositivo"
          class="section-card"
        >
          {{ store.deviceDetailViewError }}
        </n-alert>

        <!-- Loading State -->
        <n-spin :show="store.deviceDetailViewLoading">
          
          <!-- Results -->
          <div v-if="store.deviceDetailView && store.deviceDetailView.data">
            
            <!-- Device Info Card -->
            <n-card title="📱 Informações do Dispositivo" class="section-card" size="small">
              <n-descriptions :column="2" size="small" bordered>
                <n-descriptions-item label="ID">
                  <span class="mono">{{ store.deviceDetailView.device.id }}</span>
                </n-descriptions-item>
                <n-descriptions-item label="Fingerprint">
                  <span class="mono">{{ store.deviceDetailView.device.fingerprint_hash || 'N/A' }}</span>
                </n-descriptions-item>
                <n-descriptions-item label="Tipo">
                  {{ store.deviceDetailView.device.device_type || 'N/A' }}
                </n-descriptions-item>
                <n-descriptions-item label="Resolução">
                  {{ store.deviceDetailView.device.screen_resolution || 'N/A' }}
                </n-descriptions-item>
                <n-descriptions-item label="User Agent" :span="2">
                  <span class="mono" style="font-size: 0.75rem;">{{ store.deviceDetailView.device.user_agent || 'N/A' }}</span>
                </n-descriptions-item>
                <n-descriptions-item label="Criado em" :span="2">
                  {{ formatTimestamp(store.deviceDetailView.device.created_at) }}
                </n-descriptions-item>
              </n-descriptions>
            </n-card>

            <!-- Summary Stats -->
            <n-grid cols="1 s:2 l:4" :x-gap="12" :y-gap="12" responsive="screen" class="kpi-grid" style="margin-top: 1rem;">
              <n-gi>
                <n-card size="small">
                  <n-statistic label="🔒 Total de Sessões" :value="store.deviceDetailView.summary.totalSessions" />
                </n-card>
              </n-gi>
              <n-gi>
                <n-card size="small">
                  <n-statistic label="🔑 Tentativas de Login" :value="store.deviceDetailView.summary.totalLoginAttempts">
                    <template #suffix>
                      <n-text depth="3" style="font-size: 0.8rem;">
                        ({{ store.deviceDetailView.summary.successfulLogins }}/{{ store.deviceDetailView.summary.failedLogins }})
                      </n-text>
                    </template>
                  </n-statistic>
                </n-card>
              </n-gi>
              <n-gi>
                <n-card size="small">
                  <n-statistic label="⚠️ Atividades Suspeitas" :value="store.deviceDetailView.summary.suspiciousActivities">
                    <template #suffix>
                      <n-tag v-if="store.deviceDetailView.summary.highRiskActivities > 0" type="error" size="small">
                        {{ store.deviceDetailView.summary.highRiskActivities }} alto risco
                      </n-tag>
                    </template>
                  </n-statistic>
                </n-card>
              </n-gi>
              <n-gi>
                <n-card size="small">
                  <n-space vertical size="small">
                    <n-tag v-if="store.deviceDetailView.summary.isForbidden" type="error">🚫 Bloqueado</n-tag>
                    <n-tag v-if="store.deviceDetailView.summary.isTrusted" type="success">✅ Confiável</n-tag>
                    <n-text v-if="!store.deviceDetailView.summary.isForbidden && !store.deviceDetailView.summary.isTrusted" depth="3">
                      Status normal
                    </n-text>
                  </n-space>
                </n-card>
              </n-gi>
            </n-grid>

            <!-- Date Filter Toolbar -->
            <div class="toolbar" style="margin-top: 1.5rem; flex-wrap: wrap; gap: 8px;">
              <n-select
                v-model:value="deviceViewDays"
                :options="deviceViewPeriodOptions"
                style="width: 160px"
                @update:value="onDeviceViewDaysChange"
                :disabled="!!deviceViewCustomDateRange"
              />
              <n-text depth="3" style="font-size:0.85rem">ou</n-text>
              <n-date-picker 
                v-model:value="deviceViewCustomDateRange" 
                type="daterange" 
                clearable 
                placeholder="Selecionar período" 
                style="width:280px" 
                @update:value="onDeviceViewCustomDateChange"
              />
              <n-button v-if="deviceViewCustomDateRange" secondary size="small" @click="clearDeviceViewCustomDate">
                Usar dias predefinidos
              </n-button>
            </div>

            <!-- Table Selection Buttons -->
            <div style="margin-top: 1rem; display: flex; flex-wrap: wrap; gap: 8px;">
              <n-button
                :type="activeDeviceViewTable === 'sessions' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'sessions'"
                size="small"
              >
                🔒 Sessões ({{ store.deviceDetailView.data.sessions.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'sessiondetails' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'sessiondetails'"
                size="small"
              >
                🔐 Detalhes de Sessão ({{ store.deviceDetailView.data.sessionDetails.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'suspicious' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'suspicious'"
                size="small"
              >
                ⚠️ Atividades Suspeitas ({{ store.deviceDetailView.data.suspiciousActivities.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'autoactions' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'autoactions'"
                size="small"
              >
                ⚡ Ações Automáticas ({{ store.deviceDetailView.data.autoActions.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'activities' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'activities'"
                size="small"
              >
                📊 Log de Atividades ({{ store.deviceDetailView.data.userActivities.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'logins' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'logins'"
                size="small"
              >
                🔑 Tentativas de Login ({{ store.deviceDetailView.data.loginAttempts.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'lockouts' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'lockouts'"
                size="small"
              >
                🔒 Bloqueios de Usuário ({{ store.deviceDetailView.data.lockouts.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'forbidden' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'forbidden'"
                size="small"
              >
                🚫 Dispositivos Proibidos ({{ store.deviceDetailView.data.forbiddenDevices.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'trusted' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'trusted'"
                size="small"
              >
                ✅ Dispositivos Confiáveis ({{ store.deviceDetailView.data.trustedDevices.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'userforbidden' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'userforbidden'"
                size="small"
              >
                ⛔ Proibidos por Usuário ({{ store.deviceDetailView.data.userForbiddenDevices.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'twofa' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'twofa'"
                size="small"
              >
                🔐 Tentativas 2FA ({{ store.deviceDetailView.data.twoFactorAttempts.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'pwdresetask' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'pwdresetask'"
                size="small"
              >
                🔄 Reset de Senha Solicitante ({{ store.deviceDetailView.data.passwordResetAsking.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'pwdresetconfirm' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'pwdresetconfirm'"
                size="small"
              >
                ✅ Reset de Senha Confirmação ({{ store.deviceDetailView.data.passwordResetConfirmation.length }})
              </n-button>
              <n-button
                :type="activeDeviceViewTable === 'passwords' ? 'primary' : 'default'"
                @click="activeDeviceViewTable = 'passwords'"
                size="small"
              >
                🔑 Mudanças de Senha ({{ store.deviceDetailView.data.passwords.length }})
              </n-button>
            </div>

            <!-- Data Tables -->
            <n-card style="margin-top: 1rem;" size="small">
              <!-- Sessions -->
              <n-data-table
                v-if="activeDeviceViewTable === 'sessions'"
                :columns="deviceViewSessionsColumns"
                :data="store.deviceDetailView.data.sessions"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1200"
              />

              <!-- Session Details -->
              <n-data-table
                v-if="activeDeviceViewTable === 'sessiondetails'"
                :columns="deviceViewSessionDetailsColumns"
                :data="store.deviceDetailView.data.sessionDetails"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1200"
              />

              <!-- Suspicious Activities -->
              <n-data-table
                v-if="activeDeviceViewTable === 'suspicious'"
                :columns="deviceViewSuspiciousColumns"
                :data="store.deviceDetailView.data.suspiciousActivities"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1200"
              />

              <!-- Auto Actions -->
              <n-data-table
                v-if="activeDeviceViewTable === 'autoactions'"
                :columns="deviceViewAutoActionsColumns"
                :data="store.deviceDetailView.data.autoActions"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1200"
              />

              <!-- User Activities -->
              <n-data-table
                v-if="activeDeviceViewTable === 'activities'"
                :columns="deviceViewUserActivitiesColumns"
                :data="store.deviceDetailView.data.userActivities"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1400"
              />

              <!-- Login Attempts -->
              <n-data-table
                v-if="activeDeviceViewTable === 'logins'"
                :columns="deviceViewLoginAttemptsColumns"
                :data="store.deviceDetailView.data.loginAttempts"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1200"
              />

              <!-- Lockouts -->
              <n-data-table
                v-if="activeDeviceViewTable === 'lockouts'"
                :columns="deviceViewLockoutsColumns"
                :data="store.deviceDetailView.data.lockouts"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1000"
              />

              <!-- Forbidden Devices -->
              <n-data-table
                v-if="activeDeviceViewTable === 'forbidden'"
                :columns="deviceViewForbiddenDevicesColumns"
                :data="store.deviceDetailView.data.forbiddenDevices"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1000"
              />

              <!-- Trusted Devices -->
              <n-data-table
                v-if="activeDeviceViewTable === 'trusted'"
                :columns="deviceViewTrustedDevicesColumns"
                :data="store.deviceDetailView.data.trustedDevices"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1000"
              />

              <!-- User Forbidden Devices -->
              <n-data-table
                v-if="activeDeviceViewTable === 'userforbidden'"
                :columns="deviceViewUserForbiddenDevicesColumns"
                :data="store.deviceDetailView.data.userForbiddenDevices"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1000"
              />

              <!-- 2FA Attempts -->
              <n-data-table
                v-if="activeDeviceViewTable === 'twofa'"
                :columns="deviceViewTwoFactorAttemptsColumns"
                :data="store.deviceDetailView.data.twoFactorAttempts"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1200"
              />

              <!-- Password Reset (Asking) -->
              <n-data-table
                v-if="activeDeviceViewTable === 'pwdresetask'"
                :columns="deviceViewPasswordResetColumns"
                :data="store.deviceDetailView.data.passwordResetAsking"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1200"
              />

              <!-- Password Reset (Confirmation) -->
              <n-data-table
                v-if="activeDeviceViewTable === 'pwdresetconfirm'"
                :columns="deviceViewPasswordResetColumns"
                :data="store.deviceDetailView.data.passwordResetConfirmation"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1200"
              />

              <!-- Password Changes -->
              <n-data-table
                v-if="activeDeviceViewTable === 'passwords'"
                :columns="deviceViewPasswordsColumns"
                :data="store.deviceDetailView.data.passwords"
                :pagination="{ pageSize: 15 }"
                size="small"
                striped
                :scroll-x="1000"
              />
            </n-card>

          </div>

          <!-- Empty State -->
          <n-empty
            v-else-if="!store.deviceDetailViewLoading"
            description="Digite um device_detail_id acima e clique em Buscar para visualizar todos os dados relacionados."
            style="margin-top: 3rem;"
          />

        </n-spin>

      </n-tab-pane>

      <!-- ══════════════════════════════════════════════════════════════════════
           TAB — TROCAS DE DISPOSITIVO (fingerprint mismatch: legítimo vs suspeito)
      ═══════════════════════════════════════════════════════════════════════ -->
      <n-tab-pane name="device-swaps" :tab="rotuloDaFaixa('🔀 Trocas de dispositivo', novasTrocas)">
        <div class="toolbar" style="flex-wrap: wrap; gap: 8px;">
          <n-select
            v-model:value="store.deviceSwapsDays"
            :options="[{ label: '30 dias', value: 30 }, { label: '90 dias', value: 90 }, { label: '365 dias', value: 365 }]"
            style="width: 130px"
            @update:value="store.fetchDeviceSwaps()"
          />
          <n-button :loading="store.deviceSwapsLoading" @click="store.fetchDeviceSwaps()" type="primary" ghost>
            Atualizar
          </n-button>
        </div>
        <n-alert v-if="store.deviceSwapsError" type="error" :title="store.deviceSwapsError" closable style="margin-bottom: 8px;" @close="store.deviceSwapsError = null" />
        <n-text depth="3" style="font-size: 0.9rem">
          Sessões revogadas por impressão digital divergente: o dispositivo preso à sessão
          vs. o que tentou usar o cookie. {{ store.deviceSwaps.length }} incidente(s) no período.
        </n-text>
        <n-empty v-if="!store.deviceSwaps.length && !store.deviceSwapsLoading" description="Nenhuma troca de dispositivo no período" style="margin-top: 16px" />
        <n-spin :show="store.deviceSwapsLoading">
          <n-card v-for="inc in store.deviceSwaps" :key="inc.sessaoDetailId" class="section-card" style="margin-top: 12px">
            <template #header>
              <n-space align="center" :size="8">
                <n-text strong>{{ inc.email || inc.usuarioId || 'usuário desconhecido' }}</n-text>
                <n-text v-if="inc.usernameSlug" depth="3">@{{ inc.usernameSlug }}</n-text>
                <n-tag size="small" type="error">fingerprint_mismatch</n-tag>
                <n-text depth="3" style="font-size: 0.85rem">
                  {{ inc.revokedAt ? new Date(inc.revokedAt).toLocaleString('pt-BR') : '' }}
                </n-text>
              </n-space>
            </template>
            <n-table :bordered="false" size="small" class="cel-quebra">
              <thead>
                <tr>
                  <th style="width: 22%">Campo</th>
                  <th>✅ Legítimo (da sessão)</th>
                  <th>⚠️ Suspeito (tentou usar)</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="d in inc.diferencas" :key="d.campo">
                  <td><n-text depth="3">{{ d.label }}</n-text></td>
                  <td style="word-break: break-all">{{ d.legitimo ?? '—' }}</td>
                  <td style="word-break: break-all; background: rgba(240,80,80,0.10)">{{ d.suspeito ?? '—' }}</td>
                </tr>
                <tr v-if="!inc.diferencas.length">
                  <td colspan="3"><n-text depth="3">Sem diferenças de atributo registradas (só a impressão digital divergiu).</n-text></td>
                </tr>
              </tbody>
            </n-table>
            <n-space :size="8" style="margin-top: 8px">
              <n-button size="tiny" tertiary :disabled="!inc.legitimo"
                @click="store.deviceDetailViewSearchId = inc.legitimo?.id || ''; activeTab = 'deviceview'; handleSearchDevice()">
                Ver device legítimo
              </n-button>
              <n-button size="tiny" tertiary :disabled="!inc.suspeito"
                @click="store.deviceDetailViewSearchId = inc.suspeito?.id || ''; activeTab = 'deviceview'; handleSearchDevice()">
                Ver device suspeito
              </n-button>
            </n-space>
          </n-card>
        </n-spin>
      </n-tab-pane>

    </n-tabs>
  </div>

  <!-- ── Detail drawers ──────────────────────────────────────────────────── -->

  <!-- 2FA attempts -->
  <n-drawer v-model:show="drawerOpen.twoFactor" :width="DRAWER_W_TWOFACTOR" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Tentativas de 2FA</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ filteredTwoFactor.length }} / {{ store.twoFactorAttempts.length }}
          </n-text>
          <n-button size="small" @click="store.fetchTwoFactorAttempts()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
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
        <n-space align="center" style="width: 100%;">
          <span>Bloqueios de conta</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ filteredLockouts.length }} / {{ store.activeLockouts.length }}
          </n-text>
          <n-button size="small" @click="store.fetchActiveLockouts()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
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
        <n-space align="center" style="width: 100%;">
          <span>Atividades suspeitas</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ filteredSuspicious.length }} / {{ store.suspiciousActivities.length }}
          </n-text>
          <n-button size="small" @click="store.fetchSuspiciousActivities()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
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
        <n-space align="center" style="width: 100%;">
          <span>Dispositivos proibidos</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ filteredBlacklist.length }} / {{ store.blacklistedDevices.length }}
          </n-text>
          <n-button size="small" @click="store.fetchBlacklistedDevices()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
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
        <n-space align="center" style="width: 100%;">
          <span>Histórico de bloqueio de conta</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredLockoutHistory.length }} / {{ store.lockoutHistory.length }}</n-text>
          <n-button size="small" @click="store.fetchLockoutHistory()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-select
            v-model:value="lohPresetDays"
            :options="historyPeriodOptions"
            style="width: 150px"
            @update:value="applyLohPresetDays"
            :disabled="!!lohDateRange && lohDateRange[0] !== getDefaultDateRange()[0]"
            placeholder="Selecionar"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker v-model:value="lohDateRange" type="daterange" clearable placeholder="Personalizado" style="width:280px" @update:value="lohPresetDays = null" />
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
          :scroll-x="760"

        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Revoked sessions history drawer ──────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.sessions" width="900" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Sessões revogadas</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredRevokedSessions.length }} / {{ store.revokedSessionsHistory.length }}</n-text>
          <n-button size="small" @click="store.fetchRevokedSessionsHistory()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-select
            v-model:value="rsPresetDays"
            :options="historyPeriodOptions"
            style="width: 150px"
            @update:value="applyRsPresetDays"
            :disabled="!!rsDateRange && rsDateRange[0] !== getDefaultDateRange()[0]"
            placeholder="Selecionar"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker v-model:value="rsDateRange" type="daterange" clearable placeholder="Personalizado" style="width:280px" @update:value="rsPresetDays = null" />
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
          :scroll-x="760"

        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Forbidden devices history drawer ────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.blacklistHistory" width="960" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Histórico de proibição de dispositivo por usuário</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredBlacklistHistory.length }} / {{ store.blacklistedDevicesHistory.length }}</n-text>
          <n-button size="small" @click="store.fetchBlacklistedDevicesHistory()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-select
            v-model:value="blhPresetDays"
            :options="historyPeriodOptions"
            style="width: 150px"
            @update:value="applyBlhPresetDays"
            :disabled="!!blhDateRange && blhDateRange[0] !== getDefaultDateRange()[0]"
            placeholder="Selecionar"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker v-model:value="blhDateRange" type="daterange" clearable placeholder="Personalizado" style="width:280px" @update:value="blhPresetDays = null" />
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
          :scroll-x="760"

        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Globally forbidden devices drawer ────────────────────────────────── -->
  <n-drawer v-model:show="historyDrawer.globalBlacklist" width="900" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Dispositivos bloqueados globalmente</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">{{ filteredGloballyBlacklisted.length }} / {{ store.globallyBlacklistedDevices.length }}</n-text>
          <n-button size="small" @click="store.fetchGloballyBlacklistedDevices()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
      </template>
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center">
          <n-text strong>Período:</n-text>
          <n-select
            v-model:value="gbPresetDays"
            :options="historyPeriodOptions"
            style="width: 150px"
            @update:value="applyGbPresetDays"
            :disabled="!!gbDateRange && gbDateRange[0] !== getDefaultDateRange()[0]"
            placeholder="Selecionar"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker v-model:value="gbDateRange" type="daterange" clearable placeholder="Personalizado" style="width:280px" @update:value="gbPresetDays = null" />
          <n-button secondary size="small" @click="clearGbFilters">Limpar filtros</n-button>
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
          :scroll-x="760"

        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Forbidden device history drawer (server-side paginated) ──────────── -->
  <n-drawer v-model:show="fdHistoryDrawerOpen" width="1100" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Histórico de proibição de dispositivo</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ store.forbiddenDeviceHistoryTotal }} registro(s)
          </n-text>
          <n-button size="small" @click="loadForbiddenDeviceHistory()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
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
            :max-height="'calc(100vh - 180px)'"
            :scroll-x="760"

          />
          <div style="display:flex;justify-content:flex-end;margin-top:12px">
            <n-pagination
              v-model:page="fdHistoryPage"
              :page-count="store.forbiddenDeviceHistoryPages"
              :page-size="fdHistoryPageSize"
              :page-sizes="[10, 25, 50, 100]"
              show-size-picker
              @update:page="onFdHistoryPageChange"
              @update:page-size="(size: number) => { fdHistoryPageSize = size; applyFdHistoryFilters() }"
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
          <n-select
            v-model:value="rgPresetDays"
            :options="historyPeriodOptions"
            style="width: 150px"
            @update:value="applyRgPresetDays"
            :disabled="!!rgDateRange && rgDateRange[0] !== getDefaultDateRange()[0]"
            placeholder="Selecionar"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker v-model:value="rgDateRange" type="daterange" clearable placeholder="Personalizado" style="width:280px" @update:value="rgPresetDays = null" />
          <n-button secondary size="small" @click="clearRgFilters">Limpar filtros</n-button>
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
          :scroll-x="760"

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
          :scroll-x="760"

        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Mobile 2FA enabled history drawer ───────────────────────────────── -->
  <n-drawer v-model:show="mobileEnabledHistoryOpen" width="1000" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Histórico de ativação de 2FA via celular</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ filteredMobileEnabled.length }} / {{ mobileTfaEnabledRows.length }}
          </n-text>
          <n-button size="small" @click="store.fetchTwoFactorHistory()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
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
          :scroll-x="760"

        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Mobile 2FA required history drawer ───────────────────────────────── -->
  <n-drawer v-model:show="mobileRequiredHistoryOpen" width="1000" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Histórico de obrigatoriedade de 2FA via celular</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ filteredMobileRequired.length }} / {{ mobileTfaRequiredRows.length }}
          </n-text>
          <n-button size="small" @click="store.fetchTwoFactorHistory()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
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
          :scroll-x="760"

        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Email 2FA enabled history drawer ─────────────────────────────────── -->
  <n-drawer v-model:show="emailEnabledHistoryOpen" width="1000" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Histórico de ativação de 2FA via email</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ filteredEmailEnabled.length }} / {{ emailTfaEnabledRows.length }}
          </n-text>
          <n-button size="small" @click="store.fetchTwoFactorHistory()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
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
          :scroll-x="760"

        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── IP Block History drawer ──────────────────────────────────────────── -->
  <n-drawer v-model:show="ipBlockHistoryDrawerOpen" width="1100" placement="right" class="detail-drawer">
    <n-drawer-content closable class="detail-drawer-content">
      <template #header>
        <n-space align="center" style="width: 100%;">
          <span>Histórico de bloqueios de IP</span>
          <n-text depth="3" style="font-size:0.8rem;margin-left:8px">
            {{ filteredIPBlockHistory.length }} / {{ store.ipBlockHistory.length }} ({{ store.ipBlockHistoryTotal }} total)
          </n-text>
          <n-button size="small" @click="fetchIPBlockHistory()" secondary style="margin-left: auto;">
            Atualizar
          </n-button>
        </n-space>
      </template>

      <!-- Filters row -->
      <n-space vertical style="margin-bottom:12px">
        <n-space align="center" style="flex-wrap: wrap; gap: 8px;">
          <n-text strong>Período:</n-text>
          <n-select
            v-model:value="ipBlockHistoryPresetDays"
            :options="historyPeriodOptions"
            style="width: 150px"
            @update:value="applyIPBlockHistoryPresetDays"
            :disabled="!!ipBlockHistoryDateRange && ipBlockHistoryDateRange[0] !== getDefaultDateRange()[0]"
            placeholder="Selecionar"
          />
          <n-text depth="3" style="font-size:0.85rem">ou</n-text>
          <n-date-picker 
            v-model:value="ipBlockHistoryDateRange" 
            type="daterange" 
            clearable 
            placeholder="Personalizado" 
            style="width:280px" 
            @update:value="ipBlockHistoryPresetDays = null; fetchIPBlockHistory()" 
          />
          <n-input
            v-model:value="ipBlockHistoryFilters.ipAddress"
            placeholder="Filtrar por IP"
            clearable
            style="width: 140px"
            @update:value="fetchIPBlockHistory"
          />
          <n-select
            v-model:value="ipBlockHistoryFilters.status"
            :options="ipBlockStatusOptions"
            placeholder="Status"
            clearable
            style="width: 130px"
            @update:value="fetchIPBlockHistory"
          />
          <n-input-number
            v-model:value="ipBlockHistoryFilters.riskScore"
            placeholder="Risco mínimo"
            clearable
            :min="0"
            :max="10"
            style="width: 140px"
            @update:value="fetchIPBlockHistory"
          />
          <n-button secondary size="small" @click="clearIPBlockHistoryFilters">Limpar filtros</n-button>
          <n-text depth="3" style="font-size:0.85rem">(Padrão: últimos 7 dias)</n-text>
        </n-space>
        <div v-if="ipBlockHistoryFilters.ipAddress || ipBlockHistoryFilters.status || ipBlockHistoryFilters.riskScore" style="display: flex; gap: 6px; flex-wrap: wrap;">
          <n-tag v-if="ipBlockHistoryFilters.ipAddress" closable type="info" size="small"
            @close="ipBlockHistoryFilters.ipAddress = ''; fetchIPBlockHistory()">
            IP: {{ ipBlockHistoryFilters.ipAddress }}
          </n-tag>
          <n-tag v-if="ipBlockHistoryFilters.status" closable type="warning" size="small"
            @close="ipBlockHistoryFilters.status = ''; fetchIPBlockHistory()">
            Status: {{ ipBlockHistoryFilters.status }}
          </n-tag>
          <n-tag v-if="ipBlockHistoryFilters.riskScore" closable type="error" size="small"
            @close="ipBlockHistoryFilters.riskScore = null; fetchIPBlockHistory()">
            Risco ≥ {{ ipBlockHistoryFilters.riskScore }}
          </n-tag>
        </div>
      </n-space>

      <n-spin :show="store.historyLoading">
        <n-empty 
          v-if="!store.ipBlockHistory.length && !store.historyLoading" 
          description="Nenhum registro encontrado" 
          style="margin-top:2rem" 
        />
        <n-data-table
          v-else
          :columns="ipBlockHistoryColumns"
          :data="filteredIPBlockHistory"
          :pagination="false"
          size="small"
          striped
          :max-height="drawerTableHeight"
          :scroll-x="1400"
        />
        <n-pagination
          v-if="store.ipBlockHistoryTotal > ipBlockHistoryPageSize"
          v-model:page="ipBlockHistoryPage"
          :page-count="Math.ceil(store.ipBlockHistoryTotal / ipBlockHistoryPageSize)"
          :page-size="ipBlockHistoryPageSize"
          show-size-picker
          :page-sizes="[10, 25, 50]"
          @update:page="fetchIPBlockHistory"
          @update:page-size="(val: number) => { ipBlockHistoryPageSize = val; fetchIPBlockHistory(); }"
          style="margin-top:12px;display:flex;justify-content:center"
        />
      </n-spin>
    </n-drawer-content>
  </n-drawer>

  <!-- ── Device detail modal ──────────────────────────────────────────────── -->
  <n-modal :mask-closable="false" v-model:show="deviceModalOpen" preset="card" style="width:600px;max-width:96vw"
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
  <n-modal :mask-closable="false" v-model:show="userModalOpen" preset="card" style="width:560px;max-width:96vw"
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
          <!-- Auditoria: por quais @ a conta passou e quando (append-only). -->
          <n-descriptions-item label="Histórico de @" :span="2">
            <template v-if="store.userDetail.username_slugs?.length">
              <div v-for="h in store.userDetail.username_slugs" :key="h.username_slug + h.timestamp" class="slug-hist-linha">
                <span class="mono">@{{ h.username_slug }}</span>
                <span class="slug-hist-meta">
                  {{ fmtDate(h.timestamp) }}
                  <template v-if="h.origem === 'backfill'"> · registro inicial (data real da definição desconhecida)</template>
                </span>
              </div>
            </template>
            <span v-else>— (nenhuma troca registrada)</span>
          </n-descriptions-item>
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

  <!-- ── Alert detail modal ─────────────────────────────────────────────────── -->
  <!-- Ocorrências de um episódio do histórico: linhas da tabela de origem. -->
  <n-modal :mask-closable="false" v-model:show="ocorrenciasModalOpen" preset="card" style="width:820px;max-width:96vw"
    :title="`Ocorrências em ${ocorrenciasTabela}`" :bordered="false" size="medium">
    <n-text v-if="ocorrenciasEpisodio" depth="3" style="display:block; margin-bottom: 10px; font-size: 0.85rem;">
      {{ ocorrenciasEpisodio.title }} · {{ fmtDataHoraCurta(ocorrenciasEpisodio.primeiraVezEm) }}
      → {{ ocorrenciasEpisodio.encerradoEm ? fmtDataHoraCurta(ocorrenciasEpisodio.encerradoEm) : 'ativo' }}
    </n-text>
    <n-spin :show="ocorrenciasLoading">
      <n-empty v-if="!ocorrenciasLoading && !ocorrenciasLista.length" description="Nenhuma linha de origem encontrada (pode ter sido apagada pela retenção)." />
      <n-data-table
        v-else
        :columns="ocorrenciasColumns"
        :data="ocorrenciasLista"
        :pagination="ocorrenciasLista.length > 25 ? { pageSize: 25 } : false"
        size="small"
        striped
      />
    </n-spin>
    <p class="dim" style="margin: 8px 0 0; font-size: 0.8rem;">
      Clique no registro para abrir a linha e navegar pelas chaves estrangeiras (usuário, sessão, aparelho…).
    </p>
  </n-modal>

  <!-- Guia dos alertas: markdown embutido (src/docs), renderizado sem dependência. -->
  <n-modal :mask-closable="false" v-model:show="guiaAlertasAberto" preset="card" style="width:860px;max-width:96vw"
    title="Guia dos alertas de segurança" :bordered="false" size="medium">
    <div class="guia-markdown" v-html="guiaAlertasHtml"></div>
  </n-modal>

  <n-modal :mask-closable="false" v-model:show="alertDetailModalOpen" preset="card" style="width:700px;max-width:96vw"
    title="Detalhes do alerta de segurança" :bordered="false" size="medium">
    <template v-if="selectedAlert">
      <n-descriptions :column="1" bordered label-placement="left" size="small">
        <n-descriptions-item label="ID do Alerta">
          <span class="mono">{{ selectedAlert.id }}</span>
        </n-descriptions-item>
        <n-descriptions-item label="Tipo">
          <n-tag :type="getAlertTypeTagType(selectedAlert.type)" size="small">
            {{ getAlertTypeLabel(selectedAlert.type) }}
          </n-tag>
        </n-descriptions-item>
        <n-descriptions-item label="Severidade">
          <n-tag :type="getAlertTagType(selectedAlert.severity)" size="small">
            {{ getAlertSeverityLabel(selectedAlert.severity) }}
          </n-tag>
        </n-descriptions-item>
        <n-descriptions-item label="Título">
          {{ selectedAlert.title }}
        </n-descriptions-item>
        <n-descriptions-item label="Descrição">
          <span class="break-all">{{ selectedAlert.description }}</span>
        </n-descriptions-item>
        <n-descriptions-item label="Timestamp">
          {{ new Date(selectedAlert.timestamp).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' }) }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.relatedId" label="ID Relacionado">
          <span class="mono">{{ selectedAlert.relatedId }}</span>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.relatedTable" label="Tabela Relacionada">
          {{ selectedAlert.relatedTable }}
        </n-descriptions-item>
      </n-descriptions>

      <!-- Metadata section -->
      <!-- concurrent_session_anomaly: as sessões que estavam abertas ao mesmo
           tempo, como o detector viu na hora (snapshot em details.sessoes). -->
      <template v-if="selectedAlert.metadata?.details?.sessoes?.length">
        <n-divider style="margin: 16px 0;">Sessões simultâneas ({{ selectedAlert.metadata.details.sessoes.length }})</n-divider>
        <n-data-table
          :columns="sessoesSimultaneasColumns"
          :data="selectedAlert.metadata.details.sessoes"
          size="small"
          striped
          :scroll-x="760"
          data-testid="sessoes-simultaneas"
        />
        <p class="dim" style="margin: 6px 0 0; font-size: 0.8rem;">
          Localidade: IP privado (LAN/Docker) é reconhecido localmente; IP público vem da consulta de geolocalização
          (se ligada no servidor) ou de um prefixo aproximado. "atual" é a sessão que disparou o alerta.
          Faixas de rede diferentes: {{ (selectedAlert.metadata.details.locations ?? []).join(', ') }}.
        </p>
      </template>
      <n-divider v-if="selectedAlert.metadata" style="margin: 16px 0;">Metadados</n-divider>
      <n-descriptions v-if="selectedAlert.metadata" :column="1" bordered label-placement="left" size="small">
        <n-descriptions-item v-if="selectedAlert.metadata.riskScore !== undefined" label="Pontuação de Risco">
          <n-tag :type="getRiskScoreTagType(selectedAlert.metadata.riskScore)" size="small">
            {{ selectedAlert.metadata.riskScore }}
          </n-tag>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.ipAddress" label="Endereço IP">
          {{ selectedAlert.metadata.ipAddress }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.usuarioNome" label="Usuário">
          {{ selectedAlert.metadata.usuarioNome }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.usuarioId" label="ID do Usuário">
          <span class="mono">{{ selectedAlert.metadata.usuarioId }}</span>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.threatCount !== undefined" label="Contagem de Ameaças">
          <n-tag type="warning" size="small">{{ selectedAlert.metadata.threatCount }}</n-tag>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.avgRiskScore !== undefined" label="Risco Médio">
          {{ selectedAlert.metadata.avgRiskScore }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.maxRiskScore !== undefined" label="Risco Máximo">
          {{ selectedAlert.metadata.maxRiskScore }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.hoursUntilExpiry !== undefined" label="Horas até Expiração">
          <n-tag type="info" size="small">{{ selectedAlert.metadata.hoursUntilExpiry }}h</n-tag>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.reason" label="Razão">
          {{ selectedAlert.metadata.reason }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.reasons" label="Razões">
          <span class="break-all">{{ selectedAlert.metadata.reasons }}</span>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.actionType" label="Tipo de Ação">
          {{ selectedAlert.metadata.actionType }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.actionStatus" label="Status da Ação">
          <n-tag :type="selectedAlert.metadata.actionStatus === 'executed' ? 'success' : 'error'" size="small">
            {{ selectedAlert.metadata.actionStatus }}
          </n-tag>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.errorMessage" label="Mensagem de Erro">
          <n-text type="error">{{ selectedAlert.metadata.errorMessage }}</n-text>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.threatReason" label="Razão da Ameaça">
          {{ selectedAlert.metadata.threatReason }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.eventCount !== undefined" label="Contagem de Eventos">
          {{ selectedAlert.metadata.eventCount }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.fingerprint" label="Fingerprint do Dispositivo">
          <span class="mono break-all">{{ selectedAlert.metadata.fingerprint }}</span>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.blockedById" label="Bloqueado por (ID)">
          <span class="mono">{{ selectedAlert.metadata.blockedById }}</span>
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.blockedByNome" label="Bloqueado por">
          {{ selectedAlert.metadata.blockedByNome }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.blockedAt" label="Bloqueado em">
          {{ new Date(selectedAlert.metadata.blockedAt).toLocaleString('pt-BR') }}
        </n-descriptions-item>
        <n-descriptions-item v-if="selectedAlert.metadata.expiresAt" label="Expira em">
          {{ new Date(selectedAlert.metadata.expiresAt).toLocaleString('pt-BR') }}
        </n-descriptions-item>
      </n-descriptions>
    </template>
  </n-modal>

  <!-- ── Table record modal ────────────────────────────────────────────────── -->
  <n-modal :mask-closable="false" v-model:show="tableRecordModalOpen" preset="card"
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
import TituloDaAba from '../components/TituloDaAba.vue'
import ConsultasDeDados from '../components/ConsultasDeDados.vue'
import { agruparActivityLogs, type ActivityLogRow } from '../utils/activityLogGrupos'
import { linhasDoMotivo, temDetalheDoMotivo } from '../utils/motivoBloqueio'
import { ref, computed, onMounted, onBeforeUnmount, watch, h } from 'vue'
import { on as onRealtime } from '../utils/realtime'
import { lerVisto, marcarVisto, novosDesde } from '../utils/vistoNaSeguranca'
import type { Ref } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useAbaNoEndereco } from '../utils/abaNoEndereco'
import { useDialogoComVoltar } from '../utils/dialogoComVoltar'
import { useAdminNoCelular } from '../utils/adminNoCelular'
import {
  NTabs, NTabPane, NCard, NGrid, NGi, NStatistic, NText, NSpace, NTag,
  NDataTable, NButton, NSelect, NSpin, NEmpty, NForm, NFormItem,
  NAlert, NInput, NInputNumber, NDrawer, NDrawerContent, NModal, NDivider, NPagination,
  createDiscreteApi, darkTheme, NDatePicker, NAutoComplete,
  NPopover, NTime, NBadge, NDescriptions, NDescriptionsItem,
  type DataTableColumns, type AutoCompleteOption,
} from 'naive-ui'
import { useSecurityDashboardStore } from '../stores/SecurityDashboardStore'
import { useAuthStore } from '../stores/AuthStore'
import { api } from '../utils/api'
import { markdownParaHtml } from '../utils/markdownBasico'
import { explicarRazao, explicarAcao } from '../docs/explicacoesSeguranca'
import guiaAlertasMd from '../docs/GUIA_ALERTAS_SEGURANCA.md?raw'

const store  = useSecurityDashboardStore()
const authStore = useAuthStore()
const { dialog: dialogoCru, message } = createDiscreteApi(['dialog', 'message'], {
  configProviderProps: { theme: darkTheme },
})
// As caixas de confirmação (dialog.warning/info/create) também fecham no Voltar do celular.
const dialog = useDialogoComVoltar(dialogoCru)

const activeTab = ref<string>('alerts')
const activeDeviceViewTable = ref('sessions')

const activityPeriodOptions = [
  { label: 'Últimas 24 horas', value: 1 },
  { label: 'Últimos 3 dias',   value: 3 },
  { label: 'Últimos 7 dias',   value: 7 },
  { label: 'Últimos 30 dias',  value: 30 },
]

const historyPeriodOptions = [
  { label: 'Últimas 24 horas', value: 1 },
  { label: 'Últimos 3 dias',   value: 3 },
  { label: 'Últimos 7 dias',   value: 7 },
  { label: 'Últimos 30 dias',  value: 30 },
  { label: 'Últimos 90 dias',  value: 90 },
]

const suspiciousPeriodOptions = [
  { label: 'Últimas 24 horas', value: 1 },
  { label: 'Últimos 3 dias',   value: 3 },
  { label: 'Últimos 7 dias',   value: 7 },
  { label: 'Últimos 15 dias',  value: 15 },
  { label: 'Últimos 30 dias',  value: 30 },
]

const deviceViewPeriodOptions = [
  { label: 'Últimos 7 dias',   value: 7 },
  { label: 'Últimos 15 dias',  value: 15 },
  { label: 'Últimos 30 dias',  value: 30 },
  { label: 'Últimos 60 dias',  value: 60 },
  { label: 'Últimos 90 dias',  value: 90 },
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

const autoActionTypeOptions = [
  { label: 'Rate Limited', value: 'rate_limited' },
  { label: 'Verificação Adicional Necessária', value: 'additional_verification_required' },
  { label: 'Sessão Revogada', value: 'session_revoked' },
  { label: 'Dispositivo na Lista Negra', value: 'device_blacklisted' },
  { label: 'Conta Bloqueada', value: 'account_locked' },
  { label: 'CAPTCHA Necessário', value: 'captcha_required' },
  { label: 'Enumeração de Conta Bloqueada', value: 'account_enumeration_blocked' },
  { label: 'Bloqueio Temporário de IP', value: 'temporary_ip_block' },
  { label: 'Requisição Bloqueada', value: 'request_blocked' },
  { label: 'Nenhuma', value: 'none' },
]

const threatReasonOptions = [
  { label: 'Padrão de Força Bruta Detectado', value: 'brute_force_pattern_detected' },
  { label: 'Ataque de Força Bruta', value: 'brute_force_attack' },
  { label: 'Força Bruta Crítica', value: 'brute_force_critical' },
  { label: 'Acesso à Rede Tor', value: 'tor_network_access' },
  { label: 'Credential Stuffing', value: 'credential_stuffing' },
  { label: 'Tentativa de Bypass 2FA', value: '2fa_bypass_attempt' },
  { label: 'Força Bruta em Código de Backup 2FA', value: '2fa_backup_code_brute_force' },
  { label: 'Abuso de Recuperação 2FA', value: '2fa_recovery_abuse' },
  { label: 'Abuso de Redefinição de Senha', value: 'password_reset_abuse' },
  { label: 'Sequestro de Sessão Detectado', value: 'session_hijacking_detected' },
  { label: 'Rotação de IP', value: 'ip_rotation' },
  { label: 'Enumeração de Conta', value: 'account_enumeration' },
  { label: 'Limite de Taxa Excedido', value: 'rate_limit_exceeded' },
  { label: 'Tentativa de Acesso Não Autorizado', value: 'unauthorized_access_attempt' },
  { label: 'Anomalia de Geolocalização', value: 'geolocation_anomaly' },
  { label: 'Viagem Impossível', value: 'impossible_travel' },
  { label: 'Bot Detectado', value: 'bot_detected' },
  { label: 'Ataque de Pulverização de Senha', value: 'password_spray_attack' },
  { label: 'Acesso em Horário Incomum', value: 'unusual_access_time' },
  { label: 'Anomalia de Sessão Concorrente', value: 'concurrent_session_anomaly' },
  { label: 'Indicador de Tomada de Conta', value: 'account_takeover_indicator' },
  { label: 'VPN/Proxy Detectado', value: 'vpn_proxy_detected' },
  { label: 'Incompatibilidade de Impressão Digital do Dispositivo', value: 'device_fingerprint_mismatch' },
]

const ipBlockStatusOptions = [
  { label: 'Ativos', value: 'active' },
  { label: 'Expirados', value: 'expired' },
  { label: 'Desbloqueados', value: 'unblocked' },
  { label: 'Todos', value: 'all' },
]

const ipBlockedByOptions = [
  { label: 'Todos', value: 'all' },
  { label: 'Automático', value: 'auto' },
  { label: 'Manual', value: 'manual' },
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

// Leitura confortável no celular: tabelas viram cartões e as gavetas cabem
// na tela (ver utils/adminNoCelular.ts). No computador nada muda.
useAdminNoCelular()

onMounted(() => {
  if (!authStore.isAdmin) return
  // 2026-12-18: com os dados já na memória (pré-carga ou visita anterior), a
  // aba abre preenchida e confere com o servidor sem o "carregando" por cima.
  const silencioso = store.carregouUmaVez
  void Promise.all([
    store.fetchAllSecurityData(silencioso),
    store.fetchAccessData(silencioso),
    store.fetchSecurityAlerts(silencioso),
  ]).then(() => { store.carregouUmaVez = true })
  // Trocas e Reembolsos são buscadas já na abertura, para o botão da aba saber
  // se chegou algo novo (antes só carregavam ao abrir cada uma).
  if (!store.deviceSwaps.length) void store.fetchDeviceSwaps()
  if (!store.reembolsosContestados.length) void store.fetchReembolsosContestados()
  // O aviso de alerta novo (avisoSegurancaService.ts) chega pelo mesmo canal do
  // sino: com a aba aberta, os alertas se atualizam sozinhos, sem "carregando".
  pararDeOuvir = onRealtime('notificacao', (n: any) => { if (n?.tipo === 'seguranca_alerta') void store.fetchSecurityAlerts(true) })
})
let pararDeOuvir: (() => void) | null = null
onBeforeUnmount(() => { pararDeOuvir?.() })

// ─── Security Alerts Functions ───────────────────────────────────────────────

const reviewingAlert = ref<string | null>(null)
const extendingBlock = ref<string | null>(null)
/** Colunas do snapshot de sessões simultâneas (modal do alerta). */
const sessoesSimultaneasColumns = [
  { title: 'Sessão', key: 'id', width: 120, render: (r: any) => h('span', { class: 'mono' }, [String(r.id).slice(0, 8), r.atual ? h(NTag, { size: 'tiny', type: 'warning', style: 'margin-left:6px' }, { default: () => 'atual' }) : null]) },
  { title: 'IP', key: 'ip', width: 140, render: (r: any) => r.ip ?? '—' },
  { title: 'Localidade', key: 'localidade', width: 150, render: (r: any) => r.localidade ?? '—' },
  { title: 'Dispositivo', key: 'dispositivo', width: 200, render: (r: any) => r.dispositivo || '—' },
  { title: 'Criada em', key: 'criada_em', width: 150, render: (r: any) => fmtDataHora(r.criada_em) },
  { title: 'Último uso', key: 'ultimo_uso', width: 150, render: (r: any) => fmtDataHora(r.ultimo_uso) },
  { title: 'Ações', key: 'acoes', width: 110, render: (r: any) => h(NButton, {
      size: 'tiny', type: 'info', ghost: true,
      title: 'Ver só o que esta sessão fez, na aba Logs de Atividade',
      onClick: () => verAtividadeDaSessao(r.id),
    }, { default: () => 'Atividade' }) },
]
function fmtDataHora(v: string | null | undefined): string {
  return v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'
}

/**
 * "O que esta sessão fez?" — a pergunta que o alerta de sessões simultâneas
 * deixa no ar. Troca para a aba de atividade filtrando só pela sessão
 * (sessao_id gravado em cada requisição desde 2026-11-03), com janela de
 * 30 dias (vida máxima de uma sessão), e fecha o modal/diálogo de alerta.
 */
function verAtividadeDaSessao(sessaoId: string) {
  for (const k of Object.keys(store.activityLogsFilter) as Array<keyof typeof store.activityLogsFilter>) {
    store.activityLogsFilter[k] = ''
  }
  store.activityLogsFilter.sessaoId = sessaoId
  activityLogsCustomDateRange.value = null
  store.activityLogsDays = 30
  alertDetailModalOpen.value = false
  dialog.destroyAll()
  activeTab.value = 'activity'
  store.fetchActivityLogs()
}

const alertDetailModalOpen = ref(false)
const selectedAlert = ref<any>(null)

/** Pede confirmação antes de revisar — em lote, o clique revisa N atividades de uma vez. */
function confirmMarkAsReviewed(alert: any) {
  const n = Number(alert?.metadata?.iguais ?? 1)
  const quem = alert?.metadata?.usuarioNome ? ` de ${alert.metadata.usuarioNome}` : ''
  dialog.warning({
    title: n > 1 ? `Revisar ${n} atividades iguais?` : 'Marcar como revisada?',
    content: n > 1
      ? `As ${n} atividades "${alert.metadata?.reason ?? alert.title}"${quem} ainda não revisadas serão marcadas como revisadas por você, de uma vez. As demais recebem a nota "Revisada em lote".`
      : `A atividade "${alert.metadata?.reason ?? alert.title}"${quem} será marcada como revisada por você.`,
    positiveText: n > 1 ? `Revisar as ${n}` : 'Revisar',
    negativeText: 'Cancelar',
    onPositiveClick: () => handleMarkAsReviewed(alert.relatedId),
  })
}

async function handleMarkAsReviewed(activityId: string) {
  reviewingAlert.value = activityId
  try {
    const result = await store.markAlertAsReviewed(activityId)
    if (result.ok) {
      message.success(result.message || 'Atividade marcada como revisada')
    } else {
      message.error(result.error || 'Erro ao marcar como revisado')
    }
  } catch (e: any) {
    message.error(e.message || 'Erro inesperado')
  } finally {
    reviewingAlert.value = null
  }
}

async function handleExtendBlock(blockId: string, hours: number) {
  extendingBlock.value = blockId
  try {
    const result = await store.extendIPBlockExpiration(blockId, hours)
    if (result.ok) {
      message.success(`Bloqueio estendido por ${hours} horas`)
    } else {
      message.error(result.error || 'Erro ao estender bloqueio')
    }
  } catch (e: any) {
    message.error(e.message || 'Erro inesperado')
  } finally {
    extendingBlock.value = null
  }
}

function viewAlertDetails(alert: any) {
  selectedAlert.value = alert
  alertDetailModalOpen.value = true
}

// ─── Explicações didáticas de razão e tipo de ação ───────────────────────────
// Clique na razão (logs suspeitos, ação automática) ou no tipo de ação abre o
// que o sinal significa, como é detectado, o risco e o que fazer — com a opção
// de filtrar a tabela por aquele valor, que era o único comportamento antes.
function secaoExplicacao(titulo: string, texto: string | undefined) {
  if (!texto) return null
  return h('div', { style: 'margin-bottom: 10px;' }, [
    h('div', { style: 'font-weight: 600; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.03em; opacity: 0.7; margin-bottom: 2px;' }, titulo),
    h('div', { style: 'line-height: 1.5;' }, texto),
  ])
}

function abrirExplicacaoRazao(razao: string, aoFiltrar: () => void) {
  const e = explicarRazao(razao)
  dialog.create({
    title: e.titulo,
    style: { width: '640px', maxWidth: '95vw' },
    content: () => h('div', { style: 'padding: 6px 0;' }, [
      h('div', { class: 'mono', style: 'font-size: 0.8rem; opacity: 0.7; margin-bottom: 12px;' }, razao),
      secaoExplicacao('O que é', e.oQueE),
      secaoExplicacao('Como é detectado', e.comoDetecta),
      secaoExplicacao('Risco', e.risco),
      secaoExplicacao('O que o sistema faz e o que cabe a você', e.oQueFazer),
      secaoExplicacao('Quando não é ataque', e.falsoPositivo),
    ]),
    positiveText: 'Filtrar por esta razão',
    negativeText: 'Fechar',
    onPositiveClick: aoFiltrar,
  })
}

function abrirExplicacaoAcao(acao: string, aoFiltrar: () => void) {
  const e = explicarAcao(acao)
  dialog.create({
    title: e.titulo,
    style: { width: '640px', maxWidth: '95vw' },
    content: () => h('div', { style: 'padding: 6px 0;' }, [
      h('div', { class: 'mono', style: 'font-size: 0.8rem; opacity: 0.7; margin-bottom: 12px;' }, acao),
      secaoExplicacao('O que faz', e.oQueFaz),
      secaoExplicacao('Duração', e.duracao),
      secaoExplicacao('Como reverter', e.comoReverter),
      secaoExplicacao('Quando acontece', e.quandoAcontece),
    ]),
    positiveText: 'Filtrar por esta ação',
    negativeText: 'Fechar',
    onPositiveClick: aoFiltrar,
  })
}

// ─── Sub-abas de alertas: atuais × histórico; guia embutido ──────────────────
const alertasSubAba = ref<'atuais' | 'historico'>('atuais')
const guiaAlertasAberto = ref(false)
const guiaAlertasHtml = markdownParaHtml(guiaAlertasMd)

// Filtro de período do histórico: mesma lógica de Minhas finanças (GastosResumo) —
// presets rápidos + Início / Fim. Padrão: 30 dias.
type HistPreset = '7' | '30' | 'all' | 'custom'
const histPreset = ref<HistPreset>('30')
const _histFim = new Date(); _histFim.setHours(0, 0, 0, 0)
const _histIni = new Date(); _histIni.setHours(0, 0, 0, 0); _histIni.setDate(_histIni.getDate() - 29)
const histDesde = ref<number | null>(_histIni.getTime())
const histAte = ref<number | null>(_histFim.getTime())
const histTipo = ref<string | null>(null)
const histTipoOptions = [
  'critical_unreviewed', 'failed_action', 'expiring_block', 'repeated_threat', 'high_risk_cluster', 'comprador_em_quarentena',
].map(t => ({ label: getAlertTypeLabel(t), value: t }))

function histAplicarPreset(p: 7 | 30 | 'all') {
  if (p === 'all') {
    histPreset.value = 'all'
    histDesde.value = null
    histAte.value = null
  } else {
    histPreset.value = String(p) as HistPreset
    const end = new Date(); end.setHours(0, 0, 0, 0)
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (p - 1))
    histDesde.value = start.getTime()
    histAte.value = end.getTime()
  }
  carregarHistoricoAlertas()
}

function histDatasMudaram() {
  histPreset.value = (histDesde.value || histAte.value) ? 'custom' : 'all'
  carregarHistoricoAlertas()
}

// desde/ate como instantes exatos: início do dia de Início, fim do dia de Fim.
const HIST_DIA_MS = 24 * 3600_000
function carregarHistoricoAlertas() {
  return store.fetchAlertHistorico({
    desde: histDesde.value,
    ate: histAte.value ? histAte.value + HIST_DIA_MS - 1 : null,
    tipo: histTipo.value,
  })
}

const histDescricaoJanela = computed(() => {
  if (histPreset.value === 'all') return 'todo o histórico'
  const f = (ms: number | null) => ms ? new Date(ms).toLocaleDateString('pt-BR') : '…'
  return `${f(histDesde.value)} → ${f(histAte.value)}`
})

watch(alertasSubAba, (aba) => {
  if (aba === 'historico' && !store.alertHistorico.length) carregarHistoricoAlertas()
})

function fmtDataHoraCurta(v: string | null | undefined): string {
  return v ? new Date(v).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
}

// Ocorrências de um episódio: as linhas da tabela de origem que sustentaram o
// alerta. Cada linha abre o modal de registro (drill-down por FK), o mesmo de
// usuário/device nos logs.
const ocorrenciasModalOpen = ref(false)
const ocorrenciasLoading = ref(false)
const ocorrenciasEpisodio = ref<any>(null)
const ocorrenciasTabela = ref('')
const ocorrenciasLista = ref<{ tabela: string; id: string; quando: string | null; resumo: string }[]>([])

async function abrirOcorrenciasDoAlerta(row: any) {
  ocorrenciasEpisodio.value = row
  ocorrenciasTabela.value = row.relatedTable ?? ''
  ocorrenciasLista.value = []
  ocorrenciasModalOpen.value = true
  ocorrenciasLoading.value = true
  try {
    const data = await store.fetchAlertOcorrencias(row.id)
    if (data) {
      ocorrenciasTabela.value = data.tabela
      ocorrenciasLista.value = data.ocorrencias
    }
  } finally {
    ocorrenciasLoading.value = false
  }
}

const ocorrenciasColumns = computed<DataTableColumns>(() => [
  { key: 'quando', width: 130, title: 'Quando', render: (r: any) => fmtDataHoraCurta(r.quando) },
  {
    key: 'id', width: 120, title: 'Registro',
    render: (r: any) => h('span', {
      class: 'fp-link mono',
      title: `${r.id}\nAbrir o registro em ${r.tabela}`,
      onClick: () => openTableRecordModal(r.tabela, r.id),
    }, r.id.slice(0, 8) + '…'),
  },
  { key: 'resumo', title: 'Resumo', ellipsis: { tooltip: true } },
])

const alertHistoricoColumns = computed<DataTableColumns>(() => [
  { key: 'primeiraVezEm', width: 125, title: 'Início', render: (row: any) => fmtDataHoraCurta(row.primeiraVezEm) },
  {
    key: 'encerradoEm', width: 125, title: 'Fim',
    render: (row: any) => row.encerradoEm
      ? fmtDataHoraCurta(row.encerradoEm)
      : h(NTag, { type: 'warning', size: 'small', round: true }, { default: () => 'ativo' }),
  },
  {
    key: 'encerradoMotivo', width: 130, title: 'Motivo do fim',
    render: (row: any) => row.encerradoMotivo === 'revisado'
      ? h(NTag, { type: 'success', size: 'small' }, { default: () => 'revisado' })
      : row.encerradoMotivo === 'condicao_passou'
        ? h(NTag, { type: 'default', size: 'small' }, { default: () => 'condição passou' })
        : '—',
  },
  {
    key: 'severity', width: 100, title: 'Gravidade',
    render: (row: any) => h(NTag, { type: getAlertTagType(row.severity), size: 'small' }, { default: () => getAlertSeverityLabel(row.severity) }),
  },
  {
    key: 'type', width: 170, title: 'Tipo',
    render: (row: any) => h(NTag, { type: getAlertTypeTagType(row.type), size: 'small', bordered: false }, { default: () => getAlertTypeLabel(row.type) }),
  },
  { key: 'title', width: 260, title: 'Título', ellipsis: { tooltip: true } },
  {
    key: 'relatedTable', width: 190, title: 'Tabela de origem', ellipsis: true,
    render: (row: any) => row.relatedTable ? h('span', {
      class: 'fp-link',
      style: 'font-family: monospace',
      title: 'Clique para ver as ocorrências ligadas a este alerta',
      onClick: () => abrirOcorrenciasDoAlerta(row),
    }, row.relatedTable) : '—',
  },
  {
    key: 'quem', width: 160, title: 'Usuário / IP', ellipsis: { tooltip: true },
    render: (row: any) => row.metadata?.usuarioNome ?? row.metadata?.ipAddress ?? '—',
  },
  { key: 'vezesVisto', width: 70, title: 'Visto', render: (row: any) => `×${row.vezesVisto}` },
  {
    key: 'revisao', width: 220, title: 'Revisão', ellipsis: { tooltip: true },
    render: (row: any) => row.revisao
      ? `${row.revisao.porEmail ?? row.revisao.por ?? '?'} · ${fmtDataHoraCurta(row.revisao.em)}${row.revisao.nota ? ` · ${row.revisao.nota}` : ''}`
      : '—',
  },
  {
    key: 'acoes', width: 110, title: 'Ações', fixed: 'right',
    render: (row: any) => h(NButton, {
      size: 'small', secondary: true,
      onClick: () => viewAlertDetails({ ...row, timestamp: row.primeiraVezEm }),
    }, { default: () => 'Ver detalhes' }),
  },
])

function getAlertTagType(severity: string) {
  if (severity === 'critical') return 'error'
  if (severity === 'warning') return 'warning'
  return 'info'
}

function getAlertTypeTagType(type: string) {
  if (type === 'critical_unreviewed') return 'error'
  if (type === 'failed_action') return 'warning'
  if (type === 'expiring_block') return 'info'
  if (type === 'repeated_threat') return 'error'
  if (type === 'high_risk_cluster') return 'warning'
  return 'default'
}

function getAlertSeverityLabel(severity: string) {
  if (severity === 'critical') return 'Crítico'
  if (severity === 'warning') return 'Aviso'
  if (severity === 'info') return 'Informação'
  return severity
}

function getAlertTypeLabel(type: string) {
  if (type === 'critical_unreviewed') return 'Não revisado'
  if (type === 'failed_action') return 'Ação falhou'
  if (type === 'expiring_block') return 'Bloqueio expirando'
  if (type === 'repeated_threat') return 'Ameaças repetidas'
  if (type === 'high_risk_cluster') return 'Cluster de alto risco'
  if (type === 'comprador_em_quarentena') return 'Comprador em quarentena'
  return type
}

// FE-02: canonical risk scale is 0–10 across the whole console. A legacy 0–100
// value (from older ip-spoofing rows) is normalised down before thresholding so
// a single scale drives every tag and the "Risco mínimo" (0–10) filter.
function getRiskScoreTagType(riskScore: number) {
  const score = riskScore > 10 ? Math.round(riskScore / 10) : riskScore
  if (score >= 8) return 'error'
  if (score >= 6) return 'warning'
  return 'info'
}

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

// "Detalhes do usuário" (nome, email, 2FA, histórico de @) — a porta da
// busca de @; o modal já existia, mas nada o abria.
function openUserDetail(usuarioId: string) {
  userModalOpen.value = true
  void store.fetchUserDetail(usuarioId)
}

// ─── Busca de @ (auditoria) ───────────────────────────────────────────────────
const slugBuscaTermo = ref('')
function buscarSlug() {
  const termo = slugBuscaTermo.value.trim()
  if (!termo) return
  void store.fetchSlugBusca(termo)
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
  if (!entry) return
  tableNavStack.value = tableNavStack.value.slice(0, index + 1)
  tableRecordModalTitle.value = entry.tableName
  store.fetchTableRecord(entry.tableName, entry.tableId)
}

// Helpers for table-record modal display
function fmtFieldValue(val: unknown): string {
  if (val === null || val === undefined) return '—'
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não'
  if (val instanceof Date) return fmtDate(val.toISOString())
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) return fmtDate(val)
  return String(val)
}

// App instalado (PWA): resumo lido de user_activity_log (uma consulta leve).
interface PwaUso { dias: number; pessoas_no_periodo: number; pessoas_total: number; instalacoes_avisadas: number; ultima_abertura: string | null }
const pwaUso = ref<PwaUso | null>(null)
async function carregarPwaUso() {
  try {
    const res = await api.get('/admin/security/pwa-uso?days=30')
    if (res.ok) pwaUso.value = await res.json()
  } catch { /* o resumo é acessório: sem ele a aba segue igual */ }
}

// Load activity logs when switching to that tab (lazy — avoids an extra call on mount)
// FE-03: lazy-load a tab's data when it becomes active. Bound to <n-tabs>
// @update:value (fires on tab change) — the previous @click on <n-tab-pane>
// landed on the pane body, not the header, so switching tabs never loaded.
/** Grade do celular: troca de aba e dispara a mesma carga que a faixa dispara. */
function irParaAba(nome: string) {
  if (activeTab.value === nome) return
  activeTab.value = nome
  onTabChange(nome)
}
/** As doze abas, na ordem da faixa, com o nome curto da grade (o `titulo` é o nome inteiro). */
/** Alertas críticos e avisos abertos agora (os informativos não contam). */
const alertasAbertos = computed(() => store.alertSummary.critical + store.alertSummary.warning)
// "Novo desde a última vez que você abriu" para Trocas e Reembolsos: as duas
// listas são histórico de 90 dias, sem "resolvido" (utils/vistoNaSeguranca.ts).
const contaDaMarca = String(authStore.user?.id ?? 'sem-conta')
const vistoTrocas = ref(lerVisto(contaDaMarca, 'trocas'))
const vistoReembolsos = ref(lerVisto(contaDaMarca, 'reembolsos'))
const novasTrocas = computed(() => novosDesde(store.deviceSwaps.map((t) => t.revokedAt), vistoTrocas.value))
const novosReembolsos = computed(() => novosDesde(store.reembolsosContestados.map((r) => r.contestadoEm), vistoReembolsos.value))
// Com a aba aberta e a lista na tela, o que está ali foi visto: o âmbar apaga.
watch([activeTab, () => store.deviceSwaps, () => store.reembolsosContestados], () => {
  if (activeTab.value === 'device-swaps' && !store.deviceSwapsLoading) vistoTrocas.value = marcarVisto(contaDaMarca, 'trocas')
  if (activeTab.value === 'reembolsos' && !store.reembolsosContestadosLoading) vistoReembolsos.value = marcarVisto(contaDaMarca, 'reembolsos')
})
/** Faixa do computador: o nome da aba e, havendo pendência, uma bolinha laranja com o número. */
const rotuloDaFaixa = (nome: string, pendentes: number) => (pendentes > 0 ? `${nome} 🟠 ${pendentes}` : nome)
const comNumero = (nome: string, n: number) => (n > 0 ? `${nome} (${n})` : nome)
const abasDaGrade = computed(() => {
  const abertos = alertasAbertos.value
  return [
    { nome: 'alerts', rotulo: abertos > 0 ? `Alertas (${abertos})` : 'Alertas', titulo: 'Alertas de Segurança', pendentes: abertos },
    { nome: 'consultas', rotulo: 'Consultas', titulo: 'Consultas a dados', pendentes: 0 },
    { nome: 'acessos', rotulo: 'Acessos', titulo: 'Gerenciar Acessos', pendentes: 0 },
    { nome: 'activity', rotulo: 'Atividade', titulo: 'Logs de Atividade', pendentes: 0 },
    { nome: 'suspicious-logs', rotulo: 'Suspeitas', titulo: 'Logs de Atividades Suspeitas', pendentes: 0 },
    { nome: 'auto-action-logs', rotulo: 'Ação automática', titulo: 'Log de ação automática', pendentes: 0 },
    { nome: 'ip-blocks', rotulo: 'IPs', titulo: 'Bloqueio de IPs', pendentes: 0 },
    { nome: 'reembolsos', rotulo: comNumero('Reembolsos', novosReembolsos.value), titulo: 'Reembolsos contestados', pendentes: novosReembolsos.value },
    { nome: 'comprovantes', rotulo: 'Comprovantes', titulo: 'Comprovantes recusados', pendentes: 0 },
    { nome: 'slugs', rotulo: 'Busca de @', titulo: 'Busca de @', pendentes: 0 },
    { nome: 'deviceview', rotulo: 'Dispositivo', titulo: 'Visualização de Dispositivo', pendentes: 0 },
    { nome: 'device-swaps', rotulo: comNumero('Trocas', novasTrocas.value), titulo: 'Trocas de dispositivo', pendentes: novasTrocas.value },
  ]
})
function onTabChange(name: string) {
  switch (name) {
    case 'activity':
      if (!store.activityLogs.length) store.fetchActivityLogs()
      void carregarPwaUso()
      break
    case 'suspicious-logs':
      if (!store.suspiciousActivityLogs.length) store.fetchSuspiciousActivityLogs()
      break
    case 'auto-action-logs':
      if (!store.autoActionLogs.length) store.fetchAutoActionLogs()
      break
    case 'ip-blocks':
      if (!store.ipBlocks.length) store.fetchIPBlocks()
      break
    case 'reembolsos':
      if (!store.reembolsosContestados.length) store.fetchReembolsosContestados()
      break
    case 'comprovantes':
      if (!store.comprovantesRecusados.length) store.fetchComprovantesRecusados()
      break
    case 'device-swaps':
      if (!store.deviceSwaps.length) store.fetchDeviceSwaps()
      break
  }
}

// A aba aberta fica escrita no endereço (`?aba=`) e cada troca empilha uma
// entrada no histórico: o Voltar do celular reabre a aba anterior (2026-12-19,
// pedido dela; ver utils/abaNoEndereco.ts). O mesmo para as duas sub-abas de
// Alertas (`?alertas=historico`). Quando a aba muda pelo Voltar, `onTabChange`
// carrega os dados dela, como no toque.
const ABAS_DA_SEGURANCA = ['alerts', 'consultas', 'acessos', 'activity', 'suspicious-logs', 'auto-action-logs', 'ip-blocks', 'reembolsos', 'comprovantes', 'slugs', 'deviceview', 'device-swaps'] as const
useAbaNoEndereco(activeTab, { rota: 'seguranca', chave: 'aba', validas: ABAS_DA_SEGURANCA, padrao: 'alerts', aoMudarPeloEndereco: onTabChange })
useAbaNoEndereco(alertasSubAba, { rota: 'seguranca', chave: 'alertas', validas: ['atuais', 'historico'] as const, padrao: 'atuais' })

function handleSearchDevice() {
  if (store.deviceDetailViewSearchId) {
    store.fetchDeviceDetailView(store.deviceDetailViewSearchId, deviceViewDays.value)
  }
}

// ─── Custom Date Range Handlers for Log Tabs ──────────────────────────────────

function onActivityLogsCustomDateChange(range: [number, number] | null) {
  if (range) {
    const [start, end] = range
    const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24))
    store.activityLogsDays = days || 1
    store.fetchActivityLogs()
  }
}

function clearActivityLogsCustomDate() {
  activityLogsCustomDateRange.value = null
  store.activityLogsDays = 7
  store.fetchActivityLogs()
}

function onSuspiciousLogsCustomDateChange(range: [number, number] | null) {
  if (range) {
    const [start, end] = range
    const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24))
    store.suspiciousActivityLogsDays = days || 1
    store.fetchSuspiciousActivityLogs()
  }
}

function clearSuspiciousLogsCustomDate() {
  suspiciousLogsCustomDateRange.value = null
  store.suspiciousActivityLogsDays = 7
  store.fetchSuspiciousActivityLogs()
}

function onDeviceViewDaysChange() {
  deviceViewCustomDateRange.value = null
  handleSearchDevice()
}

function onDeviceViewCustomDateChange(range: [number, number] | null) {
  if (range) {
    const [start, end] = range
    const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24))
    deviceViewDays.value = days || 1
    handleSearchDevice()
  }
}

function clearDeviceViewCustomDate() {
  deviceViewCustomDateRange.value = null
  deviceViewDays.value = 7
  handleSearchDevice()
}

function onAutoActionLogsCustomDateChange(range: [number, number] | null) {
  if (range) {
    const [start, end] = range
    const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24))
    store.autoActionLogsDays = days || 1
    store.fetchAutoActionLogs()
  }
}

function clearAutoActionLogsCustomDate() {
  autoActionLogsCustomDateRange.value = null
  store.autoActionLogsDays = 7
  store.fetchAutoActionLogs()
}

// ─── Review Modals ────────────────────────────────────────────────────────────

function openSuspiciousActivityReviewModal(row: any) {
  const reviewNote = ref(row.reviewNote || '')
  const reviewLoading = ref(false)
  const reviewError = ref<string | null>(null)
  // Mesmo retrato que o modal de alerta desenha: a decisão fica revisável
  // depois, com o que estava na tela quando foi tomada.
  const sessoes: any[] = Array.isArray(row.details?.sessoes) ? row.details.sessoes : []

  dialog.create({
    title: row.reviewedBy ? 'Ver/Editar Revisão' : 'Revisar Atividade Suspeita',
    style: sessoes.length ? { width: '880px', maxWidth: '95vw' } : undefined,
    content: () => h('div', { style: 'display: flex; flex-direction: column; gap: 12px; padding: 10px 0;' }, [
      h('div', [
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'ID: '),
          h('span', { style: 'font-family: monospace; font-size: 0.9rem;' }, row.id.slice(0, 8) + '…')
        ]),
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'Razão: '),
          h('span', row.reason || '—')
        ]),
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'Usuário: '),
          h('span', row.usuarioEmail ?? (row.usuarioId ? row.usuarioId.slice(0, 8) + '…' : '—'))
        ]),
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'Risco: '),
          h(NTag, {
            type: row.riskScore >= 8 ? 'error' : row.riskScore >= 6 ? 'warning' : 'info',
            size: 'small',
          }, { default: () => row.riskScore })
        ]),
        row.reviewedBy ? h('div', { style: 'margin-bottom: 8px; padding: 8px; background: var(--n-color-target); border-radius: 4px;' }, [
          h('div', { style: 'font-size: 0.85rem; color: var(--n-text-color-disabled);' }, [
            'Revisado por: ', row.reviewedByEmail || row.reviewedBy
          ]),
          h('div', { style: 'font-size: 0.85rem; color: var(--n-text-color-disabled);' }, [
            'Em: ', row.reviewedAt_date || '—'
          ])
        ]) : null
      ]),
      sessoes.length ? h('div', [
        h(NDivider, { style: 'margin: 4px 0 12px;' }, { default: () => `Sessões simultâneas (${sessoes.length})` }),
        h(NDataTable, {
          columns: sessoesSimultaneasColumns,
          data: sessoes,
          size: 'small',
          striped: true,
          scrollX: 760,
        }),
        h('p', { class: 'dim', style: 'margin: 6px 0 0; font-size: 0.8rem;' },
          `Retrato do detector na hora do alerta. "atual" é a sessão que o disparou. Faixas de rede diferentes: ${(row.details?.locations ?? []).join(', ') || '—'}.`),
      ]) : null,
      h('div', [
        h('label', { style: 'display: block; margin-bottom: 4px; font-weight: 500;' }, 'Nota de Revisão'),
        h(NInput, {
          value: reviewNote.value,
          'onUpdate:value': (val: string) => reviewNote.value = val,
          type: 'textarea',
          placeholder: 'Adicione observações sobre esta atividade suspeita...',
          rows: 4,
        })
      ]),
      reviewError.value ? h(NAlert, {
        type: 'error',
        title: reviewError.value,
        closable: true,
        onClose: () => reviewError.value = null
      }) : null
    ].filter(Boolean)),
    positiveText: 'Salvar',
    negativeText: 'Cancelar',
    loading: reviewLoading.value,
    onPositiveClick: async () => {
      reviewLoading.value = true
      reviewError.value = null
      try {
        const res = await api.put(`/admin/security/suspicious-activity/${row.id}/review`, {
          reviewNote: reviewNote.value
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          reviewError.value = body.error ?? 'Erro ao salvar revisão'
          reviewLoading.value = false
          return false
        }
        message.success('Revisão salva com sucesso')
        await store.fetchSuspiciousActivityLogs()
        reviewLoading.value = false
        return true
      } catch (e: any) {
        reviewError.value = e.message
        reviewLoading.value = false
        return false
      }
    }
  })
}

function openAutoActionReviewModal(row: any) {
  const reviewNote = ref(row.reviewNote || '')
  const reviewLoading = ref(false)
  const reviewError = ref<string | null>(null)

  dialog.create({
    title: row.reviewedBy ? 'Ver/Editar Revisão' : 'Revisar Ação Automática',
    content: () => h('div', { style: 'display: flex; flex-direction: column; gap: 12px; padding: 10px 0;' }, [
      h('div', [
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'ID: '),
          h('span', { style: 'font-family: monospace; font-size: 0.9rem;' }, row.id.slice(0, 8) + '…')
        ]),
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'Tipo de Ação: '),
          h('span', row.actionType || '—')
        ]),
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'Status: '),
          h(NTag, {
            type: row.actionStatus === 'executed' ? 'success' : row.actionStatus === 'failed' ? 'error' : 'warning',
            size: 'small',
          }, { default: () => row.actionStatus })
        ]),
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'Razão da Ameaça: '),
          h('span', row.threatReason || '—')
        ]),
        h('div', { style: 'margin-bottom: 8px;' }, [
          h('strong', 'Risco: '),
          h(NTag, {
            type: row.riskScore >= 8 ? 'error' : row.riskScore >= 6 ? 'warning' : 'info',
            size: 'small',
          }, { default: () => row.riskScore })
        ]),
        row.reviewedBy ? h('div', { style: 'margin-bottom: 8px; padding: 8px; background: var(--n-color-target); border-radius: 4px;' }, [
          h('div', { style: 'font-size: 0.85rem; color: var(--n-text-color-disabled);' }, [
            'Revisado por: ', row.reviewedByEmail || row.reviewedBy
          ]),
          h('div', { style: 'font-size: 0.85rem; color: var(--n-text-color-disabled);' }, [
            'Em: ', row.reviewedAt_date || '—'
          ])
        ]) : null
      ]),
      h('div', [
        h('label', { style: 'display: block; margin-bottom: 4px; font-weight: 500;' }, 'Nota de Revisão'),
        h(NInput, {
          value: reviewNote.value,
          'onUpdate:value': (val: string) => reviewNote.value = val,
          type: 'textarea',
          placeholder: 'Adicione observações sobre esta ação automática...',
          rows: 4,
        })
      ]),
      reviewError.value ? h(NAlert, {
        type: 'error',
        title: reviewError.value,
        closable: true,
        onClose: () => reviewError.value = null
      }) : null
    ].filter(Boolean)),
    positiveText: 'Salvar',
    negativeText: 'Cancelar',
    loading: reviewLoading.value,
    onPositiveClick: async () => {
      reviewLoading.value = true
      reviewError.value = null
      try {
        const res = await api.put(`/admin/security/auto-action/${row.id}/review`, {
          reviewNote: reviewNote.value
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          reviewError.value = body.error ?? 'Erro ao salvar revisão'
          reviewLoading.value = false
          return false
        }
        message.success('Revisão salva com sucesso')
        await store.fetchAutoActionLogs()
        reviewLoading.value = false
        return true
      } catch (e: any) {
        reviewError.value = e.message
        reviewLoading.value = false
        return false
      }
    }
  })
}

// ─── IP Block Modals ──────────────────────────────────────────────────────────

const blockIPForm = ref({
  ipAddress: '',
  reason: '',
  durationHours: 24,
})
const blockIPLoading = ref(false)
const blockIPError = ref<string | null>(null)

function openBlockIPModal() {
  dialog.create({
    title: 'Bloquear IP manualmente',
    content: () => h('div', { style: 'display: flex; flex-direction: column; gap: 12px; padding: 10px 0;' }, [
      h('div', [
        h('label', { style: 'display: block; margin-bottom: 4px; font-weight: 500;' }, 'Endereço IP'),
        h(NInput, {
          value: blockIPForm.value.ipAddress,
          'onUpdate:value': (val: string) => blockIPForm.value.ipAddress = val,
          placeholder: 'Ex: 192.168.1.100',
        })
      ]),
      h('div', [
        h('label', { style: 'display: block; margin-bottom: 4px; font-weight: 500;' }, 'Razão do bloqueio'),
        h(NInput, {
          value: blockIPForm.value.reason,
          'onUpdate:value': (val: string) => blockIPForm.value.reason = val,
          type: 'textarea',
          placeholder: 'Ex: Atividade suspeita repetida',
          rows: 3,
        })
      ]),
      h('div', [
        h('label', { style: 'display: block; margin-bottom: 4px; font-weight: 500;' }, 'Duração (horas)'),
        h(NInputNumber, {
          value: blockIPForm.value.durationHours,
          'onUpdate:value': (val: number | null) => { if (val != null) blockIPForm.value.durationHours = val },
          min: 1,
          max: 8760,
          placeholder: '24',
          style: 'width: 100%',
        })
      ]),
      blockIPError.value ? h(NAlert, {
        type: 'error',
        title: blockIPError.value,
        closable: true,
        onClose: () => blockIPError.value = null
      }) : null
    ].filter(Boolean)),
    positiveText: 'Bloquear',
    negativeText: 'Cancelar',
    loading: blockIPLoading.value,
    onPositiveClick: async () => {
      if (!blockIPForm.value.ipAddress || !blockIPForm.value.reason) {
        message.error('IP e razão são obrigatórios')
        return false
      }
      await handleBlockIP()
      return !blockIPError.value
    },
    onAfterLeave: () => {
      blockIPForm.value = { ipAddress: '', reason: '', durationHours: 24 }
      blockIPError.value = null
    }
  })
}

async function handleBlockIP() {
  blockIPLoading.value = true
  blockIPError.value = null
  try {
    const res = await api.post('/admin/security/ip-blocks', {
      ipAddress: blockIPForm.value.ipAddress,
      reason: blockIPForm.value.reason,
      durationHours: blockIPForm.value.durationHours,
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      blockIPError.value = body.error ?? 'Erro ao bloquear IP'
      return
    }
    message.success('IP bloqueado com sucesso')
    await store.fetchIPBlocks()
  } catch (e: any) {
    blockIPError.value = e.message
  } finally {
    blockIPLoading.value = false
  }
}

function openUnblockIPModal(row: any) {
  const unblockReason = ref('')
  const unblockError = ref<string | null>(null)

  dialog.create({
    title: 'Desbloquear IP',
    content: () => h('div', { style: 'display: flex; flex-direction: column; gap: 12px; padding: 10px 0;' }, [
      h('div', [
        h('strong', `IP: `),
        h('span', { style: 'font-family: monospace; font-size: 1.1em;' }, row.ipAddress)
      ]),
      h('div', [
        h('div', { style: 'margin-bottom: 4px; color: #888;' }, 'Bloqueado em: ' + fmtDate(row.blockedAt)),
        h('div', { style: 'margin-bottom: 4px; color: #888;' }, 'Expira em: ' + fmtDate(row.expiresAt)),
        h('div', { style: 'margin-bottom: 8px; color: #888;' }, 'Razão: ' + row.reason),
      ]),
      h('div', [
        h('label', { style: 'display: block; margin-bottom: 4px; font-weight: 500;' }, 'Razão do desbloqueio'),
        h(NInput, {
          value: unblockReason.value,
          'onUpdate:value': (val: string) => unblockReason.value = val,
          type: 'textarea',
          placeholder: 'Ex: Falso positivo - usuário legítimo',
          rows: 3,
        })
      ]),
      unblockError.value ? h(NAlert, {
        type: 'error',
        title: unblockError.value,
        closable: true,
        onClose: () => unblockError.value = null
      }) : null
    ].filter(Boolean)),
    positiveText: 'Desbloquear',
    negativeText: 'Cancelar',
    onPositiveClick: async () => {
      if (!unblockReason.value) {
        message.error('Razão do desbloqueio é obrigatória')
        return false
      }
      try {
        // Pelo helper `api`: ele cuida de auth (cookie em prod, Bearer em dev),
        // device-info e credentials — sem ler o token do localStorage à mão.
        const res = await api.delete(`/admin/security/ip-blocks/${encodeURIComponent(row.ipAddress)}`, {
          body: JSON.stringify({ reason: unblockReason.value }),
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          console.error('[unblockIP] Error response:', res.status, body)
          unblockError.value = body.error ?? `Erro ao desbloquear IP (${res.status})`
          return false
        }
        message.success('IP desbloqueado com sucesso')
        await store.fetchIPBlocks()
        return true
      } catch (e: any) {
        unblockError.value = e.message
        return false
      }
    }
  })
}

type DrawerKey = 'twoFactor' | 'lockouts' | 'suspicious' | 'blacklist'
const drawerOpen = ref<Record<DrawerKey, boolean>>({
  twoFactor:  false,
  lockouts:   false,
  suspicious: false,
  blacklist:  false,
})
// ─── Helpers ──────────────────────────────────────────────────────────────────

function revokeTagType(reason: string) {
  if (reason === 'fingerprint_mismatch') return 'error'
  if (reason === 'ip_anomaly')           return 'warning'
  return 'default'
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
function formatTimestamp(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' })
}

/** Adds _date / _time virtual fields for every ISO datetime field listed. */
type SplitDatetimeExtra = { [k: `${string}_date` | `${string}_time`]: string | undefined }
function splitDatetime<T extends Record<string, any>>(rows: T[], fields: string[]): (T & SplitDatetimeExtra)[] {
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
// Níveis válidos para a funcionalidade escolhida (matriz da plataforma); sem
// escolha, só os níveis que existem na plataforma. Trocar a funcionalidade limpa um nível que não vale mais.
const acessoOptions = computed(() => {
  const f = store.funcionalidades.find((x) => x.id === grantForm.value.funcionalidadeId)
  // 2026-12-18: sem funcionalidade escolhida a lista mostrava TODOS os níveis do
  // catálogo, inclusive "aprovar" e "entregar", que são só de grupo e o servidor
  // recusa aqui. Agora mostra só os níveis que a plataforma usa (hoje
  // "visualizar" e "gerenciar"), tirados da própria matriz que o servidor manda.
  const permitidos = f?.acessos ?? [...new Set(store.funcionalidades.flatMap((x) => x.acessos ?? []))]
  return store.acessos
    .filter((a) => permitidos.includes(a.acesso))
    .map(a => ({ label: a.acesso, value: a.id }))
})
watch(() => grantForm.value.funcionalidadeId, () => {
  if (grantForm.value.acessoId && !acessoOptions.value.some((o) => o.value === grantForm.value.acessoId)) grantForm.value.acessoId = null
})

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

const otpForm          = ref({ targetUserId: null as string | null, reason: '' })
const otpLoading       = ref(false)
const otpError         = ref<string | null>(null)
const otpResult        = ref<string | null>(null)
const otpResultVisible = ref(false)
const otpCopied        = ref(false)

async function handleSetOneTimePassword() {
  if (!otpForm.value.targetUserId) return
  // BE-04: the backend requires a justification for this takeover-capable action.
  if (!otpForm.value.reason || otpForm.value.reason.trim().length < 3) {
    otpError.value = 'Informe um motivo (mínimo 3 caracteres) para redefinir a senha.'
    return
  }
  otpLoading.value = true
  otpError.value   = null
  otpResult.value  = null
  const result = await store.setOneTimePassword(otpForm.value.targetUserId, otpForm.value.reason.trim())
  otpLoading.value = false
  if (result.ok) {
    otpResult.value        = result.temporaryPassword ?? null
    otpResultVisible.value = true
    otpForm.value          = { targetUserId: null, reason: '' }
  } else {
    otpError.value = result.error ?? 'Erro desconhecido'
  }
}

async function handleCopyId(id: string, label: string = 'ID') {
  try {
    await navigator.clipboard.writeText(id)
    message.success(`${label} copiado para a área de transferência`)
  } catch (e) {
    message.error(`Erro ao copiar ${label}`)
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
    key: 'actions', width: 200,
    title: 'Ações',
    render: (row: any) => h('div', { style: 'display:flex; gap:6px;' }, [
      h(NButton, {
        size: 'small', type: 'info', ghost: true,
        title: 'Ver só o que esta sessão fez, na aba Logs de Atividade',
        onClick: () => verAtividadeDaSessao(row.id),
      }, { default: () => 'Atividade' }),
      h(NButton, {
        size: 'small', type: 'error', ghost: true,
        loading: sessionRevokeLoading.value === row.id,
        onClick: () => handleRevokeSession(row.id),
      }, { default: () => 'Revogar' }),
    ]),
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
    const motivo = await pedirMotivo('Proibir este aparelho nesta conta', 'Proibir')
    if (!motivo) return
    deviceBlacklistLoading.value = row.device_detail_id
    deviceBlacklistError.value   = null
    const result = await store.adminBlacklistDevice(row.usuario_id, row.device_detail_id, motivo)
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
  // O motivo é pedido uma vez e reaproveitado se o servidor pedir a
  // confirmação do identificador compartilhado.
  let motivoGlobal: string | null = null
  const doGlobalBlacklist = async (confirmarCompartilhado = false) => {
    if (!motivoGlobal) motivoGlobal = await pedirMotivo('Proibir este aparelho para todas as contas', 'Proibir para todos')
    if (!motivoGlobal) return
    globalBlacklistLoading.value = row.id
    globalBlacklistError.value   = null
    const result = await store.globalBlacklistDevice(row.id, motivoGlobal, confirmarCompartilhado)
    globalBlacklistLoading.value = null
    // O identificador é do TIPO de aparelho (navegador, sistema, tela): várias
    // contas podem ter o mesmo. Antes de barrar todas, a pessoa vê quantas são.
    if (!result.ok && result.contasCompartilhadas) {
      dialog.warning({
        title: `Este identificador é usado por ${result.contasCompartilhadas} contas`,
        content: 'O identificador descreve o tipo de aparelho (navegador, sistema e tela), não um aparelho único: pessoas com o mesmo modelo de celular e o mesmo navegador têm o mesmo. Proibi-lo para todo mundo encerra a sessão de todas essas contas e impede que entrem por esse tipo de aparelho. Para barrar uma pessoa só, use a proibição do aparelho na conta dela.',
        positiveText: `Proibir para as ${result.contasCompartilhadas} contas`,
        negativeText: 'Cancelar',
        onPositiveClick: () => doGlobalBlacklist(true),
      })
      return
    }
    if (!result.ok) globalBlacklistError.value = result.error ?? 'Erro'
  }

  if (row.is_trusted) {
    dialog.warning({
      title: 'Dispositivo confiável',
      content: 'Este dispositivo está marcado como confiável por um ou mais usuários. Ao bloqueá-lo globalmente, todos os registros de confiança serão revogados. Deseja continuar?',
      positiveText: 'Bloquear globalmente mesmo assim',
      negativeText: 'Cancelar',
      onPositiveClick: () => doGlobalBlacklist(),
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
  motivoCol(),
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

const hasActivityFilters = computed(() => 
  store.activityLogsFilter.usuarioId || 
  store.activityLogsFilter.deviceDetailId || 
  store.activityLogsFilter.sessaoId ||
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
  store.suspiciousActivityLogsFilter.reviewed ||
  store.suspiciousActivityLogsFilter.usuarioId
)

const hasAutoActionFilters = computed(() =>
  store.autoActionLogsFilter.actionType ||
  store.autoActionLogsFilter.actionStatus ||
  store.autoActionLogsFilter.deviceDetailId ||
  store.autoActionLogsFilter.usuarioId ||
  store.autoActionLogsFilter.riskScore ||
  store.autoActionLogsFilter.threatReason ||
  store.autoActionLogsFilter.reviewed
)

const hasIPBlockFilters = computed(() =>
  store.ipBlocksFilter.ipAddress ||
  store.ipBlocksFilter.status !== 'active' ||
  store.ipBlocksFilter.riskScore ||
  store.ipBlocksFilter.blockedBy !== 'all'
)

// Autocomplete suggestions
const userSuggestions = ref<AutoCompleteOption[]>([])
const tableSuggestions = ref<AutoCompleteOption[]>([])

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

let suspiciousActivityLogsDebounceTimer: ReturnType<typeof setTimeout> | null = null
function debouncedFetchSuspiciousActivityLogs() {
  if (suspiciousActivityLogsDebounceTimer) clearTimeout(suspiciousActivityLogsDebounceTimer)
  suspiciousActivityLogsDebounceTimer = setTimeout(() => {
    store.fetchSuspiciousActivityLogs()
  }, 500)
}

let autoActionLogsDebounceTimer: ReturnType<typeof setTimeout> | null = null
function debouncedFetchAutoActionLogs() {
  if (autoActionLogsDebounceTimer) clearTimeout(autoActionLogsDebounceTimer)
  autoActionLogsDebounceTimer = setTimeout(() => {
    store.fetchAutoActionLogs()
  }, 500)
}

function clearActivityFilters() {
  store.activityLogsFilter.usuarioId      = ''
  store.activityLogsFilter.deviceDetailId = ''
  store.activityLogsFilter.sessaoId       = ''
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
  store.suspiciousActivityLogsFilter.riskScore      = undefined
  store.suspiciousActivityLogsFilter.reviewed       = ''
  store.suspiciousActivityLogsFilter.usuarioId      = ''
  store.fetchSuspiciousActivityLogs()
}

function clearAutoActionFilters() {
  store.autoActionLogsFilter.actionType     = ''
  store.autoActionLogsFilter.actionStatus   = ''
  store.autoActionLogsFilter.deviceDetailId = ''
  store.autoActionLogsFilter.usuarioId      = ''
  store.autoActionLogsFilter.riskScore      = undefined
  store.autoActionLogsFilter.threatReason   = ''
  store.autoActionLogsFilter.reviewed       = ''
  store.fetchAutoActionLogs()
}


// IP blocks - debounced fetch and filters
let ipBlocksDebounceTimer: ReturnType<typeof setTimeout> | null = null
function debouncedFetchIPBlocks() {
  if (ipBlocksDebounceTimer) clearTimeout(ipBlocksDebounceTimer)
  ipBlocksDebounceTimer = setTimeout(() => {
    store.fetchIPBlocks()
  }, 500)
}

function clearIPBlockFilters() {
  store.ipBlocksFilter.ipAddress  = ''
  store.ipBlocksFilter.status     = 'active'
  store.ipBlocksFilter.riskScore  = undefined
  store.ipBlocksFilter.blockedBy  = 'all'
  store.fetchIPBlocks()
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

// Uma linha por requisição (o servidor manda uma por tabela tocada): a regra
// mora em utils/activityLogGrupos.ts, com teste próprio.
const enrichedActivityLogs = computed((): ActivityLogRow[] =>
  agruparActivityLogs(splitDatetime(store.activityLogs, ['timestamp'])))

const enrichedSuspiciousActivityLogs = computed(() => {
  return splitDatetime(store.suspiciousActivityLogs, ['createdAt', 'reviewedAt'])
})

const enrichedAutoActionLogs = computed(() => {
  return splitDatetime(store.autoActionLogs, ['executedAt', 'reviewedAt'])
})

const enrichedIPBlocks = computed(() => {
  return splitDatetime(store.ipBlocks, ['blockedAt', 'expiresAt', 'unblockedAt'])
})

const enrichedIPBlockHistory = computed(() => {
  return splitDatetime(store.ipBlockHistory, ['blockedAt', 'expiresAt', 'unblockedAt'])
})

const filteredIPBlockHistory = computed(() => {
  let filtered = enrichedIPBlockHistory.value

  if (ipBlockHistoryFilters.value.ipAddress) {
    filtered = filtered.filter(r => 
      r.ipAddress?.toLowerCase().includes(ipBlockHistoryFilters.value.ipAddress.toLowerCase())
    )
  }

  if (ipBlockHistoryFilters.value.status) {
    const now = new Date()
    filtered = filtered.filter(r => {
      const expires = new Date(r.expiresAt)
      const isExpired = expires < now
      const isUnblocked = r.unblockedAt !== null
      
      if (ipBlockHistoryFilters.value.status === 'active') return !isUnblocked && !isExpired
      if (ipBlockHistoryFilters.value.status === 'expired') return !isUnblocked && isExpired
      if (ipBlockHistoryFilters.value.status === 'unblocked') return isUnblocked
      return true
    })
  }

  if (ipBlockHistoryFilters.value.riskScore != null) {
    filtered = filtered.filter(r => 
      r.riskScore != null && r.riskScore >= ipBlockHistoryFilters.value.riskScore!
    )
  }

  return filtered
})

const AL_UUID_SHORT = 115
const AL_METHOD     =  85
const AL_STATUS     =  75
const AL_ENDPOINT   = 230
const AL_TABLE      = 260
const AL_IP         = 130

const AL_COLS = colSum(
  W_DATE_COL, W_TIME_COL,
  AL_UUID_SHORT, AL_UUID_SHORT, AL_UUID_SHORT,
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
    key: 'sessaoId', width: AL_UUID_SHORT, title: 'Sessão',
    render: (row: any) => row.sessaoId
      ? h('span', {
          class: 'fp-link',
          title: `${row.sessaoId}\nClique para ver só o que esta sessão fez`,
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            verAtividadeDaSessao(row.sessaoId)
          },
        }, row.sessaoId.slice(0, 8) + '…')
      : h('span', { class: 'dim', title: 'Atividade anterior a 03/11/2026: a sessão não era gravada' }, '—'),
  },

  {
    key: 'ipAddress', width: AL_IP, title: 'IP',
    render: (row: any) => row.ipAddress
      ? h('span', {
          class: 'fp-link',
          title: `${row.ipAddress}${row.portaOrigem ? `\nPorta de origem: ${row.portaOrigem}` : ''}\nClique para filtrar`,
          onClick: (e: MouseEvent) => {
            e.stopPropagation()
            store.activityLogsFilter.ipAddress = row.ipAddress
            store.fetchActivityLogs()
          },
          // A porta de origem só existe para IPv4 e quando o proxy a informa.
        }, row.portaOrigem ? `${row.ipAddress}:${row.portaOrigem}` : row.ipAddress)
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
      title: `${row.reason}\nClique para entender esta razão ou filtrar por ela`,
      onClick: () => abrirExplicacaoRazao(row.reason, () => {
        store.suspiciousActivityLogsFilter.reason = row.reason
        store.fetchSuspiciousActivityLogs()
      })
    }, row.reason) : '—'
  },
  {
    key: 'autoActionTaken', width: 200, title: 'Ação Automática', ellipsis: true,
    render: (row: any) => row.autoActionTaken ? h(NTag, {
      type: 'success',
      size: 'small',
      style: 'cursor:pointer',
      title: `${row.autoActionTaken}\nClique para entender esta ação ou filtrar por ela`,
      onClick: () => abrirExplicacaoAcao(row.autoActionTaken, () => {
        store.suspiciousActivityLogsFilter.autoAction = row.autoActionTaken
        store.fetchSuspiciousActivityLogs()
      })
    }, { default: () => row.autoActionTaken }) : '—'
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
            store.suspiciousActivityLogsFilter.usuarioId = row.usuarioId
            store.fetchSuspiciousActivityLogs()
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
  {
    key: 'reviewNote', width: 200, title: 'Nota de Revisão', ellipsis: true,
    render: (row: any) => row.reviewNote ? h('span', {
      title: row.reviewNote,
      style: 'font-style: italic; color: var(--n-text-color-disabled)'
    }, row.reviewNote) : '—'
  },
  {
    key: 'actions', width: 100, title: 'Ações', fixed: 'right',
    render: (row: any) => h(NButton, {
      size: 'small',
      type: row.reviewedBy ? 'default' : 'primary',
      onClick: () => openSuspiciousActivityReviewModal(row)
    }, { default: () => row.reviewedBy ? 'Ver/Editar' : 'Revisar' })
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
      title: `${row.actionType}\nClique para entender esta ação ou filtrar por ela`,
      onClick: () => abrirExplicacaoAcao(row.actionType, () => {
        store.autoActionLogsFilter.actionType = row.actionType
        store.fetchAutoActionLogs()
      })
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
      title: `${row.threatReason}\nClique para entender esta razão ou filtrar por ela`,
      onClick: () => abrirExplicacaoRazao(row.threatReason, () => {
        store.autoActionLogsFilter.threatReason = row.threatReason
        store.fetchAutoActionLogs()
      })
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
  {
    key: 'reviewNote', width: 200, title: 'Nota de Revisão', ellipsis: true,
    render: (row: any) => row.reviewNote ? h('span', {
      title: row.reviewNote,
      style: 'font-style: italic; color: var(--n-text-color-disabled)'
    }, row.reviewNote) : '—'
  },
  {
    key: 'actions', width: 100, title: 'Ações', fixed: 'right',
    render: (row: any) => h(NButton, {
      size: 'small',
      type: row.reviewedBy ? 'default' : 'primary',
      onClick: () => openAutoActionReviewModal(row)
    }, { default: () => row.reviewedBy ? 'Ver/Editar' : 'Revisar' })
  },
])

const MOTIVO_RECUSA: Record<string, string> = {
  valor_diferente: 'Valor diferente', favorecido_errado: 'Favorecido errado',
  nao_esta_no_extrato: 'Não está no extrato', ilegivel: 'Ilegível', outro: 'Outro',
}
const comprovanteRecusadoColumns: DataTableColumns = [
  { title: 'Quando',     key: 'recusadoEm',  width: 150, render: (row: any) => fmtDate(row.recusadoEm) },
  { title: 'Estado',     key: 'aguardandoReenvio', width: 150,
    render: (row: any) => h(NTag, { size: 'small', type: row.aguardandoReenvio ? 'warning' : 'default' },
      { default: () => (row.aguardandoReenvio ? 'Aguardando reenvio' : row.statusPedido) }) },
  { title: 'Motivo',     key: 'motivo',      width: 160, render: (row: any) => MOTIVO_RECUSA[row.motivo] ?? row.motivo ?? '—' },
  { title: 'Comprador',  key: 'comprador',   ellipsis: true, render: (row: any) => row.comprador.email },
  { title: '× compr.',   key: 'recusasComprador', width: 90 },
  { title: 'vend. dist.', key: 'vendedoresDistintosComprador', width: 100,
    render: (row: any) => h(NTag, { size: 'small', type: row.vendedoresDistintosComprador >= 2 ? 'error' : 'default' }, { default: () => String(row.vendedoresDistintosComprador) }) },
  { title: 'Vendedor',   key: 'vendedor',    ellipsis: true, render: (row: any) => row.vendedor?.email ?? (row.grupoVendedorId ? 'grupo' : '—') },
  { title: '× vend.',    key: 'recusasVendedor', width: 90 },
  { title: 'E2E',        key: 'e2eId',       width: 300, ellipsis: true, render: (row: any) => row.e2eId ?? '—' },
  { title: 'Nota',       key: 'nota',        ellipsis: true, render: (row: any) => row.nota ?? '—' },
  { title: 'Pedido',     key: 'compraId',    width: 120, ellipsis: true, render: (row: any) => row.compraId.slice(0, 8) + '…' },
  // D56: estado da conta e ações. Quarentena é reversível (pode ser automática
  // ou daqui); suspender é global e fica para padrão claro. Ambas exigem
  // moderacao/gerenciar no servidor — sem o acesso, o erro aparece acima.
  { title: 'Conta', key: 'conta', width: 130,
    render: (row: any) => row.compradorSuspenso
      ? h(NTag, { size: 'small', type: 'error' }, { default: () => 'suspensa' })
      : row.compradorQuarentena
        ? h(NTag, { size: 'small', type: 'warning' }, { default: () => 'quarentena' })
        : h(NTag, { size: 'small' }, { default: () => 'ativa' }) },
  { title: 'Ações', key: 'acoes', width: 230,
    render: (row: any) => h(NSpace, { size: 'small' }, { default: () => [
      h(NButton, {
        size: 'tiny', type: 'warning', ghost: true,
        disabled: row.compradorSuspenso || row.compradorQuarentena || !acaoCompradorMotivo.value.trim(),
        loading: store.acaoCompradorBusy === row.comprador.id,
        onClick: () => store.acaoComprador(row.comprador.id, 'quarentena', acaoCompradorMotivo.value.trim()),
      }, { default: () => 'Quarentena' }),
      h(NButton, {
        size: 'tiny', type: 'error', ghost: true,
        disabled: row.compradorSuspenso || !acaoCompradorMotivo.value.trim(),
        loading: store.acaoCompradorBusy === row.comprador.id,
        onClick: () => store.acaoComprador(row.comprador.id, 'suspender', acaoCompradorMotivo.value.trim()),
      }, { default: () => 'Suspender' }),
    ] }) },
]
const acaoCompradorMotivo = ref('')
const reembolsoContestadoColumns: DataTableColumns = [
  { title: 'Quando',     key: 'contestadoEm', width: 150, render: (row: any) => fmtDate(row.contestadoEm) },
  { title: 'Estado',     key: 'aberta',       width: 100,
    render: (row: any) => h(NTag, { size: 'small', type: row.aberta ? 'warning' : 'default' }, { default: () => (row.aberta ? 'Aberta' : 'Encerrada') }) },
  { title: 'Comprador',  key: 'comprador',    ellipsis: true, render: (row: any) => row.comprador.email },
  { title: '× compr.',   key: 'contestacoesComprador', width: 90 },
  { title: 'Vendedor',   key: 'vendedor',     ellipsis: true, render: (row: any) => row.vendedor?.email ?? (row.grupoVendedorId ? 'grupo' : '—') },
  { title: '× vend.',    key: 'contestacoesVendedor',  width: 90 },
  { title: 'E2E',        key: 'e2eId',        width: 300, ellipsis: true, render: (row: any) => row.e2eId ?? '—' },
  { title: 'Nota',       key: 'nota',         ellipsis: true, render: (row: any) => row.nota ?? '—' },
  { title: 'Pedido',     key: 'compraId',     width: 120, ellipsis: true, render: (row: any) => row.compraId.slice(0, 8) + '…' },
]

const ipBlockColumns = computed<DataTableColumns>(() => [
  { key: 'blockedAt_date', width: W_DATE_COL, title: 'Bloqueado em', render: (row: any) => row.blockedAt_date ?? '—' },
  { key: 'blockedAt_time', width: W_TIME_COL, title: 'Hora', render: (row: any) => row.blockedAt_time ?? '—' },
  {
    key: 'ipAddress', width: 140, title: 'IP', ellipsis: false,
    render: (row: any) => h('span', {
      class: 'fp-link',
      style: 'font-family: monospace',
      onClick: () => {
        store.ipBlocksFilter.ipAddress = row.ipAddress
        store.fetchIPBlocks()
      }
    }, row.ipAddress)
  },
  {
    key: 'status', width: 120, title: 'Status',
    render: (row: any) => {
      const now = new Date()
      const expires = new Date(row.expiresAt)
      const isExpired = expires < now
      const isUnblocked = row.unblockedAt !== null

      let label = ''
      let type: 'success' | 'error' | 'warning' | 'info' = 'success'

      if (isUnblocked) {
        label = 'Desbloqueado'
        type = 'info'
      } else if (isExpired) {
        label = 'Expirado'
        type = 'warning'
      } else {
        label = 'Ativo'
        type = 'error'
      }

      return h(NTag, { type, size: 'small', round: true }, { default: () => label })
    }
  },
  {
    key: 'expiresAt_date', width: W_DATE_COL, title: 'Expira em', render: (row: any) => {
      if (row.unblockedAt) return '—'
      return row.expiresAt_date ?? '—'
    }
  },
  { key: 'expiresAt_time', width: W_TIME_COL, title: 'Hora', render: (row: any) => {
    if (row.unblockedAt) return '—'
    return row.expiresAt_time ?? '—'
  }},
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
    key: 'reason', width: 250, title: 'Razão', ellipsis: { tooltip: true },
    render: (row: any) => row.reason ?? '—'
  },
  {
    key: 'blockedBy', width: 130, title: 'Bloqueado por', ellipsis: true,
    render: (row: any) => {
      if (!row.blockedBy) {
        return h(NTag, { type: 'info', size: 'small' }, { default: () => 'Automático' })
      }
      const label = row.blockedByNome ?? row.blockedByEmail?.split('@')[0] ?? 'Manual'
      return h('span', {
        class: 'fp-link',
        title: row.blockedByEmail,
        onClick: () => openTableRecordModal('usuario', row.blockedBy)
      }, label)
    }
  },
  {
    key: 'unblockedAt_date', width: W_DATE_COL, title: 'Desbloqueado', render: (row: any) => {
      if (!row.unblockedAt) return '—'
      return row.unblockedAt_date ?? '—'
    }
  },
  {
    key: 'unblockedBy', width: 130, title: 'Desbloqueado por', ellipsis: true,
    render: (row: any) => {
      if (!row.unblockedBy) return '—'
      const label = row.unblockedByNome ?? row.unblockedByEmail?.split('@')[0] ?? 'Admin'
      return h('span', {
        class: 'fp-link',
        title: row.unblockedByEmail,
        onClick: () => openTableRecordModal('usuario', row.unblockedBy)
      }, label)
    }
  },
  {
    key: 'actions', width: 110, title: 'Ações', fixed: 'right' as const,
    render: (row: any) => {
      const now = new Date()
      const expires = new Date(row.expiresAt)
      const isActive = !row.unblockedAt && expires > now

      if (!isActive) return '—'

      return h(NButton, {
        size: 'small',
        type: 'success',
        ghost: true,
        onClick: () => openUnblockIPModal(row)
      }, { default: () => 'Desbloquear' })
    }
  },
])

const ipBlockHistoryColumns = computed<DataTableColumns>(() => [
  { key: 'blockedAt_date', width: W_DATE_COL, title: 'Bloqueado em', render: (row: any) => row.blockedAt_date ?? '—' },
  { key: 'blockedAt_time', width: W_TIME_COL, title: 'Hora', render: (row: any) => row.blockedAt_time ?? '—' },
  {
    key: 'ipAddress', width: 140, title: 'IP', ellipsis: false,
    render: (row: any) => h('span', {
      style: 'font-family: monospace'
    }, row.ipAddress)
  },
  {
    key: 'status', width: 120, title: 'Status',
    render: (row: any) => {
      const now = new Date()
      const expires = new Date(row.expiresAt)
      const isExpired = expires < now
      const isUnblocked = row.unblockedAt !== null

      let label = ''
      let type: 'success' | 'error' | 'warning' | 'info' = 'success'

      if (isUnblocked) {
        label = 'Desbloqueado'
        type = 'success'
      } else if (isExpired) {
        label = 'Expirado'
        type = 'warning'
      } else {
        label = 'Ativo'
        type = 'error'
      }

      return h(NTag, { type, size: 'small', round: true }, { default: () => label })
    }
  },
  {
    key: 'expiresAt_date', width: W_DATE_COL, title: 'Expirou/Expira em', render: (row: any) => row.expiresAt_date ?? '—'
  },
  { key: 'expiresAt_time', width: W_TIME_COL, title: 'Hora', render: (row: any) => row.expiresAt_time ?? '—' },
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
    key: 'reason', width: 250, title: 'Razão do bloqueio', ellipsis: { tooltip: true },
    render: (row: any) => row.reason ?? '—'
  },
  {
    key: 'blockedBy', width: 130, title: 'Bloqueado por', ellipsis: true,
    render: (row: any) => {
      if (!row.blockedBy) {
        return h(NTag, { type: 'info', size: 'small' }, { default: () => 'Automático' })
      }
      const label = row.blockedByNome ?? row.blockedByEmail?.split('@')[0] ?? 'Manual'
      return h('span', {
        class: 'fp-link',
        title: row.blockedByEmail,
        onClick: () => openTableRecordModal('usuario', row.blockedBy)
      }, label)
    }
  },
  {
    key: 'unblockedAt_date', width: W_DATE_COL, title: 'Desbloqueado em', render: (row: any) => {
      if (!row.unblockedAt) return '—'
      return row.unblockedAt_date ?? '—'
    }
  },
  {
    key: 'unblockedAt_time', width: W_TIME_COL, title: 'Hora', render: (row: any) => {
      if (!row.unblockedAt) return '—'
      return row.unblockedAt_time ?? '—'
    }
  },
  {
    key: 'unblockedBy', width: 130, title: 'Desbloqueado por', ellipsis: true,
    render: (row: any) => {
      if (!row.unblockedBy) return '—'
      const label = row.unblockedByNome ?? row.unblockedByEmail?.split('@')[0] ?? 'Admin'
      return h('span', {
        class: 'fp-link',
        title: row.unblockedByEmail,
        onClick: () => openTableRecordModal('usuario', row.unblockedBy)
      }, label)
    }
  },
  {
    key: 'unblockReason', width: 250, title: 'Razão do desbloqueio', ellipsis: { tooltip: true },
    render: (row: any) => row.unblockReason ?? '—'
  },
])

// ──── DEVICE DETAIL VIEW COLUMNS ──────────────────────────────────────────

const deviceViewSessionsColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('sessao', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? '—') : '—'
  },
  { key: 'ip_address', width: 130, title: 'IP', render: (row: any) => row.ip_address ?? '—' },
  { key: 'device_type', width: 100, title: 'Tipo', render: (row: any) => row.device_type ?? '—' },
  { key: 'created_at', width: 150, title: 'Criado em', render: (row: any) => formatTimestamp(row.created_at) },
  { key: 'expires_at', width: 150, title: 'Expira em', render: (row: any) => formatTimestamp(row.expires_at) },
  { key: 'revoked', width: 90, title: 'Revogado', render: (row: any) => row.revoked ? h(NTag, { type: 'error', size: 'small' }, { default: () => 'Sim' }) : h(NTag, { type: 'success', size: 'small' }, { default: () => 'Não' }) },
  { key: 'revoked_reason', width: 200, title: 'Razão', ellipsis: { tooltip: true }, render: (row: any) => row.revoked_reason ?? '—' },
])

const deviceViewSessionDetailsColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('sessao_detail', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'sessao_id', width: 100, title: 'Sessão ID', ellipsis: true, 
    render: (row: any) => row.sessao_id ? h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.sessao_id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('sessao', row.sessao_id) }
    }, row.sessao_id.slice(0, 8)) : '—'
  },
  { key: 'created_at', width: 150, title: 'Criado em', render: (row: any) => formatTimestamp(row.created_at) },
  { key: 'logout_time', width: 150, title: 'Logout', render: (row: any) => row.logout_time ? formatTimestamp(row.logout_time) : '—' },
  { key: 'revoked', width: 90, title: 'Revogado', render: (row: any) => row.revoked ? h(NTag, { type: 'error', size: 'small' }, { default: () => 'Sim' }) : h(NTag, { type: 'success', size: 'small' }, { default: () => 'Não' }) },
  { key: 'revoked_reason', width: 200, title: 'Razão', ellipsis: { tooltip: true }, render: (row: any) => row.revoked_reason ?? '—' },
])

const deviceViewSuspiciousColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('suspicious_activity_log', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { key: 'risk_score', width: 85, title: 'Risco', render: (row: any) => {
    const score = row.risk_score
    if (score == null) return '—'
    return h(NTag, { type: score >= 8 ? 'error' : score >= 6 ? 'warning' : 'info', size: 'small', round: true }, { default: () => score })
  }},
  { key: 'reason', width: 250, title: 'Razão', ellipsis: { tooltip: true }, render: (row: any) => row.reason ?? '—' },
  { key: 'auto_action_taken', width: 150, title: 'Ação', ellipsis: true, render: (row: any) => row.auto_action_taken ?? '—' },
  { key: 'created_at', width: 150, title: 'Data', render: (row: any) => formatTimestamp(row.created_at) },
  { key: 'review_note', width: 200, title: 'Nota de Revisão', ellipsis: { tooltip: true }, render: (row: any) => row.review_note ?? '—' },
])

const deviceViewAutoActionsColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('auto_action_log', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { key: 'action_type', width: 150, title: 'Tipo', render: (row: any) => row.action_type ?? '—' },
  { key: 'action_status', width: 120, title: 'Status', render: (row: any) => {
    const status = row.action_status
    // FE-04: real enum is executed / skipped / failed (not success/pending).
    const typeMap: Record<string, 'success' | 'error' | 'warning' | 'info'> = { executed: 'success', failed: 'error', skipped: 'warning' }
    return h(NTag, { type: typeMap[status] || 'info', size: 'small' }, { default: () => status ?? '—' })
  }},
  { key: 'risk_score', width: 85, title: 'Risco', render: (row: any) => {
    const score = row.risk_score
    if (score == null) return '—'
    return h(NTag, { type: score >= 8 ? 'error' : score >= 6 ? 'warning' : 'info', size: 'small', round: true }, { default: () => score })
  }},
  { key: 'threat_reason', width: 200, title: 'Razão', ellipsis: { tooltip: true }, render: (row: any) => row.threat_reason ?? '—' },
  { key: 'executed_at', width: 150, title: 'Executado em', render: (row: any) => formatTimestamp(row.executed_at) },
  { key: 'error_message', width: 200, title: 'Erro', ellipsis: { tooltip: true }, render: (row: any) => row.error_message ?? '—' },
])

const deviceViewUserActivitiesColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('user_activity_log', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? '—') : '—'
  },
  { key: 'http_method', width: 90, title: 'Método', render: (row: any) => h(NTag, { size: 'small' }, { default: () => row.http_method ?? '—' }) },
  { key: 'endpoint', width: 250, title: 'Endpoint', ellipsis: { tooltip: true }, render: (row: any) => row.endpoint ?? '—' },
  { key: 'status_code', width: 90, title: 'Status', render: (row: any) => {
    const code = row.status_code
    const type = code >= 500 ? 'error' : code >= 400 ? 'warning' : code >= 200 ? 'success' : 'info'
    return h(NTag, { type, size: 'small' }, { default: () => code ?? '—' })
  }},
  { key: 'ip_address', width: 130, title: 'IP', render: (row: any) => row.ip_address ?? '—' },
  { key: 'timestamp', width: 150, title: 'Data', render: (row: any) => formatTimestamp(row.timestamp) },
])

const deviceViewLoginAttemptsColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('login_attempt', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email ?? row.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? row.email ?? '—') : (row.email ?? '—')
  },
  { key: 'success', width: 90, title: 'Sucesso', render: (row: any) => row.success ? h(NTag, { type: 'success', size: 'small' }, { default: () => 'Sim' }) : h(NTag, { type: 'error', size: 'small' }, { default: () => 'Não' }) },
  { key: 'failure_reason', width: 200, title: 'Razão da Falha', ellipsis: { tooltip: true }, render: (row: any) => row.failure_reason ?? '—' },
  { key: 'attempt_time', width: 150, title: 'Data', render: (row: any) => formatTimestamp(row.attempt_time) },
])

const deviceViewLockoutsColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('usuario_lockout', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? '—') : '—'
  },
  { key: 'locked_at', width: 150, title: 'Bloqueado em', render: (row: any) => formatTimestamp(row.locked_at) },
  { key: 'unlocked_at', width: 150, title: 'Desbloqueado em', render: (row: any) => row.unlocked_at ? formatTimestamp(row.unlocked_at) : '—' },
  motivoCol(),
])

const deviceViewForbiddenDevicesColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('forbidden_device', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { key: 'timestamp', width: 150, title: 'Proibido em', render: (row: any) => formatTimestamp(row.timestamp) },
  motivoCol(),
  { key: 'unforbidden', width: 90, title: 'Despermitido', render: (row: any) => row.unforbidden ? h(NTag, { type: 'success', size: 'small' }, { default: () => 'Sim' }) : h(NTag, { type: 'error', size: 'small' }, { default: () => 'Não' }) },
  { key: 'unforbidden_at', width: 150, title: 'Despermitido em', render: (row: any) => row.unforbidden_at ? formatTimestamp(row.unforbidden_at) : '—' },
])

const deviceViewTrustedDevicesColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('usuario_trusted_device', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? '—') : '—'
  },
  { key: 'timestamp', width: 150, title: 'Confiável desde', render: (row: any) => formatTimestamp(row.timestamp) },
  { key: 'untrusted_at', width: 150, title: 'Removido em', render: (row: any) => row.untrusted_at ? formatTimestamp(row.untrusted_at) : '—' },
])

const deviceViewUserForbiddenDevicesColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('usuario_forbidden_device', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? '—') : '—'
  },
  { key: 'timestamp', width: 150, title: 'Proibido em', render: (row: any) => formatTimestamp(row.timestamp) },
  motivoCol(),
  { key: 'unforbidden_at', width: 150, title: 'Despermitido em', render: (row: any) => row.unforbidden_at ? formatTimestamp(row.unforbidden_at) : '—' },
])

const deviceViewTwoFactorAttemptsColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('two_factor_attempt', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? '—') : '—'
  },
  { key: 'attempt_type', width: 120, title: 'Tipo', render: (row: any) => row.attempt_type ?? '—' },
  { key: 'method', width: 100, title: 'Método', render: (row: any) => row.method ?? '—' },
  { key: 'success', width: 90, title: 'Sucesso', render: (row: any) => row.success ? h(NTag, { type: 'success', size: 'small' }, { default: () => 'Sim' }) : h(NTag, { type: 'error', size: 'small' }, { default: () => 'Não' }) },
  { key: 'failure_reason', width: 200, title: 'Razão da Falha', ellipsis: { tooltip: true }, render: (row: any) => row.failure_reason ?? '—' },
  { key: 'created_at', width: 150, title: 'Data', render: (row: any) => formatTimestamp(row.created_at) },
])

const deviceViewPasswordResetColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('password_reset_attempt', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email ?? row.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? row.email ?? '—') : (row.email ?? '—')
  },
  { key: 'success', width: 90, title: 'Sucesso', render: (row: any) => row.success ? h(NTag, { type: 'success', size: 'small' }, { default: () => 'Sim' }) : h(NTag, { type: 'error', size: 'small' }, { default: () => 'Não' }) },
  { key: 'failure_reason', width: 200, title: 'Razão da Falha', ellipsis: { tooltip: true }, render: (row: any) => row.failure_reason ?? '—' },
  { key: 'attempted_at', width: 150, title: 'Data', render: (row: any) => formatTimestamp(row.attempted_at) },
])

const deviceViewPasswordsColumns = computed<DataTableColumns>(() => [
  { 
    key: 'id', width: 100, title: 'ID', ellipsis: true, 
    render: (row: any) => h('span', { 
      class: 'fp-link mono', 
      style: 'font-size: 0.75rem',
      title: row.id,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openTableRecordModal('usuario_password', row.id) }
    }, row.id.slice(0, 8)) 
  },
  { 
    key: 'email', width: 180, title: 'Email', ellipsis: true, 
    render: (row: any) => row.usuario_id ? h('span', {
      class: 'fp-link',
      title: row.usuario?.email,
      onClick: (e: MouseEvent) => { e.stopPropagation(); openUserModal(row.usuario_id) }
    }, row.usuario?.email ?? '—') : '—'
  },
  { key: 'is_one_time', width: 120, title: 'Temporária', render: (row: any) => row.is_one_time ? h(NTag, { type: 'warning', size: 'small' }, { default: () => 'Sim' }) : h(NTag, { type: 'info', size: 'small' }, { default: () => 'Não' }) },
  { key: 'created_at', width: 150, title: 'Criado em', render: (row: any) => formatTimestamp(row.created_at) },
])

// ── Motivo de um bloqueio (D110, 2026-11-28) ─────────────────────────────────
// Coluna única para as tabelas de conta bloqueada e de aparelho proibido: a
// frase do motivo e, ao tocar, a regra, quem decidiu, os números do momento e
// os registros que serviram de base. Bloqueios antigos mostram o que tinham.
function abrirMotivo(row: any) {
  dialog.info({
    title: 'Por que foi bloqueado',
    style: 'width: 92vw; max-width: 560px;',
    positiveText: 'Fechar',
    content: () => h('div', { 'data-test': 'motivo-do-bloqueio' }, linhasDoMotivo(row).map((b) =>
      h('div', { style: 'margin-bottom: 10px;' }, [
        h('div', { style: 'font-weight: 600; font-size: 0.85rem;' }, b.titulo),
        ...b.linhas.map((l) => h('div', { style: 'font-size: 0.85rem; overflow-wrap: anywhere;' }, l)),
      ]))),
  })
}
/**
 * Bloqueio feito à mão exige o motivo escrito (D110): sem ele a decisão não
 * pode ser conferida nem contestada depois. Abre uma janela com o campo e só
 * devolve o texto quando há pelo menos 3 caracteres; cancelar devolve null.
 */
function pedirMotivo(titulo: string, botao: string): Promise<string | null> {
  return new Promise((resolve) => {
    const texto = ref('')
    const erro = ref(false)
    let resolvido = false
    const fim = (v: string | null) => { if (!resolvido) { resolvido = true; resolve(v) } }
    dialog.warning({
      title: titulo,
      style: 'width: 92vw; max-width: 480px;',
      positiveText: botao,
      negativeText: 'Cancelar',
      maskClosable: false,
      content: () => h('div', { 'data-test': 'pedir-motivo' }, [
        h('p', { style: 'font-size: 0.88rem; margin: 0 0 8px;' },
          'Escreva o motivo. Ele fica gravado junto do bloqueio e aparece na coluna "Motivo" para quem for conferir depois.'),
        h(NInput, {
          value: texto.value, type: 'textarea', rows: 3, maxlength: 255, showCount: true,
          placeholder: 'Ex.: a dona da conta avisou que perdeu o celular',
          status: erro.value ? 'error' : undefined,
          'onUpdate:value': (v: string) => { texto.value = v; if (v.trim().length >= 3) erro.value = false },
          inputProps: { 'data-test': 'pedir-motivo-texto' },
        }),
        erro.value ? h('p', { style: 'font-size: 0.82rem; color: #d03050; margin: 6px 0 0;', 'data-test': 'pedir-motivo-erro' }, 'O motivo é obrigatório (pelo menos 3 letras).') : null,
      ]),
      onPositiveClick: () => {
        const t = texto.value.trim()
        if (t.length < 3) { erro.value = true; return false }
        fim(t)
        return true
      },
      onNegativeClick: () => fim(null),
      onClose: () => fim(null),
      onMaskClick: () => fim(null),
    })
  })
}

function motivoCol(): any {
  return {
    key: 'reason', width: 260, title: 'Motivo', ellipsis: true,
    render: (row: any) => row.reason
      ? h('span', {
          class: 'fp-link',
          title: `${row.reason}\nClique para ver ${temDetalheDoMotivo(row) ? 'os números e as provas' : 'o detalhe'}`,
          onClick: (e: MouseEvent) => { e.stopPropagation(); abrirMotivo(row) },
        }, row.reason)
      : h('span', { class: 'dim', title: 'Bloqueio anterior a 28/11/2026: o motivo não era gravado' }, '—'),
  }
}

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
  // Grant antigo de funcionalidade de GRUPO concedido como plataforma: não dá
  // poder em grupo nenhum (as lentes leem outra tabela), mas é ruído — marcado
  // para revogar. A lista de plataforma vem do servidor (matriz).
  { title: 'Funcionalidade', key: 'funcionalidade', width: 190,
    render: (row: any) => {
      const nome = row.funcionalidade.funcionalidade
      const daPlataforma = store.funcionalidades.length === 0 || store.funcionalidades.some((f) => f.funcionalidade === nome)
      return h('span', { style: 'display:inline-flex;gap:4px;align-items:center;flex-wrap:wrap' }, [
        h(NTag, { size: 'small', type: daPlataforma ? 'default' : 'warning' }, { default: () => nome }),
        daPlataforma ? null : h(NTag, { size: 'tiny', type: 'warning', bordered: false, title: 'Permissão de grupo concedida como plataforma — sem efeito; revogue.' }, { default: () => 'fora do escopo' }),
      ])
    } },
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
  const motivo = await pedirMotivo(
    indefinite ? 'Bloquear esta conta por tempo indeterminado' : `Bloquear esta conta por ${duration} minutos`, 'Bloquear')
  if (!motivo) return
  const result = await store.adminLockUser(row.usuario_id, duration, motivo)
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
  motivoCol(),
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

const ipBlockHistoryDrawerOpen = ref(false)
const ipBlockHistoryPage       = ref(1)
const ipBlockHistoryPageSize   = ref(25) // FE-05: ref so page-count recomputes reactively
const ipBlockHistoryFilters    = ref({
  ipAddress: '',
  status: '',
  riskScore: null as number | null,
})
const fdHistoryFilterDevice    = ref('')
const fdHistoryFilterForbiddenBy = ref('')
const fdHistoryFilterStatus    = ref<'' | 'true' | 'false'>('')
const fdHistoryDateRange       = ref<[number, number] | null>(null)

async function openForbiddenDeviceHistory() {
  fdHistoryDrawerOpen.value = true
  fdHistoryPage.value = 1
  await loadForbiddenDeviceHistory()
}

async function openIPBlockHistory() {
  ipBlockHistoryDrawerOpen.value = true
  ipBlockHistoryPage.value = 1
  await fetchIPBlockHistory()
}

async function fetchIPBlockHistory() {
  const params: any = {
    page: ipBlockHistoryPage.value,
    pageSize: ipBlockHistoryPageSize.value,
  }
  
  if (ipBlockHistoryDateRange.value) {
    params.startDate = new Date(ipBlockHistoryDateRange.value[0]).toISOString()
    params.endDate = new Date(ipBlockHistoryDateRange.value[1]).toISOString()
  }
  
  await store.fetchIPBlockHistory(params)
}

function clearIPBlockHistoryFilters() {
  ipBlockHistoryDateRange.value = getDefaultDateRange()
  ipBlockHistoryPresetDays.value = DEFAULT_HISTORY_DAYS
  ipBlockHistoryFilters.value.ipAddress = ''
  ipBlockHistoryFilters.value.status = ''
  ipBlockHistoryFilters.value.riskScore = null
  ipBlockHistoryPage.value = 1
  fetchIPBlockHistory()
}

function applyIPBlockHistoryPresetDays(days: number | null) {
  if (days) {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    ipBlockHistoryDateRange.value = [start.getTime(), end.getTime()]
    fetchIPBlockHistory()
  }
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
const ipBlockHistoryDateRange = ref<[number, number] | null>(getDefaultDateRange())
const tfhFilters = ref<Record<string, string>>({}) // 2FA history

// Preset days for history drawers
const lohPresetDays = ref<number | null>(DEFAULT_HISTORY_DAYS)
const rsPresetDays = ref<number | null>(DEFAULT_HISTORY_DAYS)
const blhPresetDays = ref<number | null>(DEFAULT_HISTORY_DAYS)
const gbPresetDays = ref<number | null>(DEFAULT_HISTORY_DAYS)
const rgPresetDays = ref<number | null>(DEFAULT_HISTORY_DAYS)
const ipBlockHistoryPresetDays = ref<number | null>(DEFAULT_HISTORY_DAYS)

// Custom date ranges for log tabs
const activityLogsCustomDateRange = ref<[number, number] | null>(null)
const suspiciousLogsCustomDateRange = ref<[number, number] | null>(null)
const autoActionLogsCustomDateRange = ref<[number, number] | null>(null)
const deviceViewCustomDateRange = ref<[number, number] | null>(null)
const deviceViewDays = ref(7)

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
  lohPresetDays.value = DEFAULT_HISTORY_DAYS
}

function applyLohPresetDays(days: number | null) {
  if (days) {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    lohDateRange.value = [start.getTime(), end.getTime()]
  }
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
  rsPresetDays.value = DEFAULT_HISTORY_DAYS
}

function applyRsPresetDays(days: number | null) {
  if (days) {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    rsDateRange.value = [start.getTime(), end.getTime()]
  }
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
  blhPresetDays.value = DEFAULT_HISTORY_DAYS
}

function applyBlhPresetDays(days: number | null) {
  if (days) {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    blhDateRange.value = [start.getTime(), end.getTime()]
  }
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
  gbPresetDays.value = DEFAULT_HISTORY_DAYS
}

function applyGbPresetDays(days: number | null) {
  if (days) {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    gbDateRange.value = [start.getTime(), end.getTime()]
  }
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
  rgPresetDays.value = DEFAULT_HISTORY_DAYS
}

function applyRgPresetDays(days: number | null) {
  if (days) {
    const end = new Date()
    const start = new Date()
    start.setDate(start.getDate() - days)
    rgDateRange.value = [start.getTime(), end.getTime()]
  }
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
  motivoCol(),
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
      let status: string
      let tagType: 'success' | 'default' | 'warning'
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
  motivoCol(),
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
  motivoCol(),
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

// Phone/browser Back closes these modals/drawers instead of navigating away.
// Record-keyed drawers (drawerOpen.*, historyDrawer.*) are bridged to boolean
// refs via a writable computed; simple refs are passed directly.
function backCloseKey<K extends string>(rec: Ref<Record<K, boolean>>, key: K) {
  useBackButtonClose(computed({
    get: () => rec.value[key],
    set: (v) => { rec.value[key] = v },
  }))
}
;(['twoFactor', 'lockouts', 'suspicious', 'blacklist'] as const)
  .forEach((k) => backCloseKey(drawerOpen, k))
;(['sessions', 'blacklistHistory', 'globalBlacklist', 'revokedGrants', 'lockoutHistory', 'twoFactorHistory'] as const)
  .forEach((k) => backCloseKey(historyDrawer, k))
useBackButtonClose(alertDetailModalOpen)
useBackButtonClose(deviceModalOpen)
useBackButtonClose(userModalOpen)
useBackButtonClose(tableRecordModalOpen)
useBackButtonClose(emailEnabledHistoryOpen)
useBackButtonClose(mobileEnabledHistoryOpen)
useBackButtonClose(mobileRequiredHistoryOpen)
useBackButtonClose(fdHistoryDrawerOpen)
useBackButtonClose(ipBlockHistoryDrawerOpen)
useBackButtonClose(ocorrenciasModalOpen)
useBackButtonClose(guiaAlertasAberto)
</script>

<style scoped lang="sass">
.dashboard
  padding: 1.5rem 0

// Celular: um respiro dos lados, para filtros e textos não colarem na borda.
@media (max-width: 700px)
  .dashboard
    padding: 1rem 8px

// Grade das abas no celular (três colunas, nomes curtos). Mesmo desenho e
// mesmas cores da grade de subabas da Moderação: âmbar = pendência, fundo
// azul = aba aberta. Escondida no computador, onde a faixa continua.
.seguranca-abas-grade
  display: none

.seg-aba-botao
  appearance: none
  background: transparent
  color: rgba(255, 255, 255, 0.82)
  border: 1px solid rgba(255, 255, 255, 0.24)
  border-radius: 6px
  padding: 4px
  min-height: 34px
  font: inherit
  font-size: 0.8rem
  line-height: 1.15
  text-align: center
  overflow-wrap: anywhere
  cursor: pointer
  &.pendente
    color: #f2c97d
    border-color: #f2c97d
    font-weight: 600
  &.ativa
    border-color: #70c0e8
    background: rgba(112, 192, 232, 0.2)
    font-weight: 600
  &.ativa:not(.pendente)
    color: #70c0e8

@media (max-width: 700px)
  .seguranca-abas-grade
    display: grid
    grid-template-columns: repeat(3, minmax(0, 1fr))
    gap: 6px
    margin-bottom: 12px
  // Só a faixa de abas de cima; as faixas internas (ex.: "Alertas atuais" /
  // "Histórico de alertas") continuam aparecendo.
  .seguranca-abas > :deep(.n-tabs-nav)
    display: none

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
// Busca de @ (auditoria).
.slug-busca
  display: flex
  gap: 8px
  align-items: center
  margin: 8px 0
.slug-busca-ajuda
  font-size: 0.85rem
  opacity: 0.75
  margin: 0 0 12px
.slug-busca-titulo
  font-size: 0.95rem
  margin: 14px 0 6px
.small
  font-size: 0.75rem
  opacity: 0.7

// Histórico de @ no detalhe do usuário (auditoria).
.slug-hist-linha
  display: flex
  gap: 10px
  align-items: baseline
  flex-wrap: wrap
.slug-hist-meta
  font-size: 0.8rem
  opacity: 0.7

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

// ── Security Alerts ──────────────────────────────────────────────────────────

// ── Alertas: sub-abas, filtro de período (receita de Minhas finanças) e guia ──
.alertas-subabas
  margin-bottom: 1rem

.gastos-filtro
  display: flex
  flex-direction: column
  gap: 8px
  margin: 8px 0 22px
  max-width: 560px

.filtro-presets
  display: flex
  gap: 8px
  justify-content: space-around
  margin: 14px 0 20px

.filtro-datas
  display: flex
  align-items: center
  gap: 8px

.filtro-sep
  opacity: 0.5
  flex-shrink: 0

.guia-markdown
  line-height: 1.55
  font-size: 0.93rem
  :deep(h1)
    font-size: 1.35rem
    margin: 0 0 0.6rem
  :deep(h2)
    font-size: 1.1rem
    margin: 1.4rem 0 0.5rem
  :deep(h3)
    font-size: 1rem
    margin: 1.1rem 0 0.4rem
  :deep(p), :deep(li)
    margin: 0.35rem 0
  :deep(ul), :deep(ol)
    padding-left: 1.3rem
  :deep(code)
    font-family: monospace
    font-size: 0.85em
    padding: 1px 4px
    border-radius: 3px
    background: rgba(127, 127, 127, 0.15)
  :deep(table)
    border-collapse: collapse
    width: 100%
    margin: 0.6rem 0 1rem
    font-size: 0.86rem
  :deep(th), :deep(td)
    border: 1px solid rgba(127, 127, 127, 0.35)
    padding: 6px 8px
    vertical-align: top
    text-align: left
  :deep(th)
    background: rgba(127, 127, 127, 0.12)
  :deep(blockquote)
    margin: 0.6rem 0
    padding: 2px 12px
    border-left: 3px solid rgba(127, 127, 127, 0.5)
    opacity: 0.9
  // Celular: as tabelas do guia têm 5 colunas; rolam de lado em vez de
  // espremer uma sílaba por linha.
  @media (max-width: 700px)
    :deep(table)
      display: block
      overflow-x: auto
    :deep(th), :deep(td)
      min-width: 130px

.alerts-container
  display: flex
  flex-direction: column
  gap: 12px
  margin-top: 16px

.alert-card
  border-left: 4px solid transparent
  transition: all 0.2s ease

.alert-card.alert-critical
  border-left-color: var(--n-error-color, #d03050)
  background: rgba(208, 48, 80, 0.05)

.alert-card.alert-warning
  border-left-color: var(--n-warning-color, #f0a020)
  background: rgba(240, 160, 32, 0.05)

.alert-card.alert-info
  border-left-color: var(--n-info-color, #2080f0)
  background: rgba(32, 128, 240, 0.05)

.alert-metadata
  margin-top: 12px
  padding-top: 12px
  border-top: 1px solid rgba(255, 255, 255, 0.08)
</style>

