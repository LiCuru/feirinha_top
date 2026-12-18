import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../utils/api'

// ─── Types ────────────────────────────────────────────────────────────────────





export interface ActiveLockout {
  lockoutId: string; usuarioId: string; email: string
  lockedAt: string; lockedUntil: string
}

/** Reembolso por fora contestado pelo comprador (GET /admin/security/reembolsos-contestados). */
export interface ReembolsoContestado {
  compraId: string; contestadoEm: string; nota: string | null
  comprovanteEm: string | null; e2eId: string | null; aberta: boolean
  comprador: { id: string; email: string }
  vendedor: { id: string; email: string } | null
  grupoVendedorId: string | null
  contestacoesComprador: number; contestacoesVendedor: number
}

/** Comprovante de Pix do comprador recusado pelo vendedor (GET /admin/security/comprovantes-recusados). */
export interface ComprovanteRecusado {
  compraId: string; comprovanteId: string; recusadoEm: string
  motivo: string | null; nota: string | null; e2eId: string | null
  aguardandoReenvio: boolean; statusPedido: string
  comprador: { id: string; email: string }
  vendedor: { id: string; email: string } | null
  grupoVendedorId: string | null
  recusasComprador: number; vendedoresDistintosComprador: number; recusasVendedor: number
  // D56: estado da conta do comprador — decide a ação disponível na linha.
  compradorQuarentena: boolean; compradorSuspenso: boolean
}

export interface ForbiddenDevice {
  entryId: string; usuarioId: string; email: string; deviceDetailId: string
  fingerprintHash: string | null; userAgent: string | null; forbiddenAt: string
}

export interface DeviceDetail {
  id: string; fingerprintHash: string | null; macAddress: string | null
  userAgent: string | null; deviceType: string | null
  screenResolution: string | null; screenColorDepth: number | null
  pixelRatio: string | null; createdAt: string
}

export interface DeviceSwapDevice {
  id: string; fingerprint_hash: string | null; user_agent: string | null
  device_type: string | null; screen_resolution: string | null
  screen_color_depth: number | null; pixel_ratio: number | string | null
  mac_address: string | null; created_at: string
}
export interface DeviceSwapDiff { campo: string; label: string; legitimo: string | null; suspeito: string | null }
export interface DeviceSwapIncident {
  sessaoDetailId: string; sessaoId: string | null; usuarioId: string | null
  email: string | null; usernameSlug: string | null; revokedAt: string | null
  legitimo: DeviceSwapDevice | null; suspeito: DeviceSwapDevice | null
  diferencas: DeviceSwapDiff[]
}
export interface TwoFactorAttempt {
  id: string; email: string; attemptType: string; success: boolean
  failureReason: string | null; createdAt: string
}

export interface SuspiciousActivity {
  id: string; email: string | null; activityType: string
  description: string | null; ipAddress: string | null
  deviceType: string | null; userAgent: string | null; createdAt: string
}

/** Só as de plataforma; `acessos` = níveis válidos para cada uma (matriz do servidor). */
export interface Funcionalidade { id: string; funcionalidade: string; acessos?: string[] }
export interface Acesso { id: string; acesso: string }
export interface UsuarioOption { id: string; email: string; nome: string | null }

export interface UserDetail {
  id: string; email: string; username_slug: string | null
  banned: boolean; email_validado: boolean; two_factor_enabled: boolean
  created_at: string; deleted_at: string | null; nome: string | null
  /** Histórico do @ (auditoria), mais recente primeiro. */
  username_slugs?: Array<{ username_slug: string; timestamp: string; origem: 'alteracao' | 'backfill' | string }>
}

/** GET /admin/security/slugs?slug= — quem já usou um @ (usuários e grupos). */
export interface SlugBusca {
  slug: string
  usuarios: Array<{ usuario_id: string; email: string; nome: string | null; atual: boolean; username_slug: string; timestamp: string | null; origem: string | null }>
  grupos: Array<{ grupo_id: string; nome: string | null; atual: boolean; username_slug: string; timestamp: string | null; origem: string | null }>
}

export interface TwoFactorStatusRow {
  id: string; email: string; nome: string | null
  two_factor_enabled: boolean; two_factor_required: boolean
  mobile_2fa_enabled: boolean; mobile_2fa_required: boolean
  email_2fa_enabled:  boolean
}

// One row of GET /admin/access/two-factor-history (mapHistoryRows in the API).
export interface TwoFactorHistoryEntry {
  id: string
  kind: 'enabled' | 'required'
  method: 'mobile' | 'email'
  usuario_id: string
  usuario_email: string
  usuario_nome: string | null
  value: boolean
  activated_by: string | null
  activated_at: string | null
  activated_by_email: string | null
  activated_by_nome: string | null
  cancelled_by: string | null
  cancelled_at: string | null
  cancelled_by_email: string | null
  cancelled_by_nome: string | null
  changed_at: string | null
}

export interface SecurityAlert {
  id: string
  type: 'critical_unreviewed' | 'failed_action' | 'expiring_block' | 'repeated_threat' | 'high_risk_cluster'
  severity: 'critical' | 'warning' | 'info'
  title: string
  description: string
  timestamp: string
  relatedId?: string
  relatedTable?: string
  metadata?: any
}

export interface SecurityAlertHistoricoItem {
  id: string
  chave: string
  type: string
  severity: 'critical' | 'warning' | 'info'
  title: string
  description: string
  relatedId: string | null
  relatedTable: string | null
  metadata: any
  primeiraVezEm: string
  ultimaVezEm: string
  vezesVisto: number
  encerradoEm: string | null
  encerradoMotivo: 'revisado' | 'condicao_passou' | null
  revisao: { por: string | null; porEmail: string | null; em: string | null; nota: string | null } | null
}

export interface AlertSummary {
  critical: number
  warning: number
  info: number
  total: number
}

export interface TableRecord {
  tableName: string; tableId: string
  columns: string[]
  row: Record<string, unknown>
  fkLabels: Record<string, string>
  fkMap: Record<string, { foreignTable: string; foreignColumn: string }>
}

export interface ActivityLog {
  id: string
  timestamp: string
  usuarioId: string
  email: string | null
  deviceDetailId: string | null
  /** Sessão que fez a requisição; null no histórico anterior a 2026-11-03. */
  sessaoId: string | null
  ipAddress: string | null
  /** Porta de origem do IPv4; null em IPv6 ou quando o proxy não informa. */
  portaOrigem?: number | null
  httpMethod: string | null
  endpoint: string | null
  statusCode: number | null
  tableName: string | null
  tableId: string | null
}

// Shape the API formats in ipBlock.controller (camelCase), for both
// /admin/security/ip-blocks and /admin/security/ip-blocks/history.
export interface IPBlock {
  id: string
  ipAddress: string
  blockedAt: string
  expiresAt: string
  reason: string
  riskScore: number | null
  blockedBy: string | null
  blockedByEmail: string | null
  blockedByNome: string | null
  autoActionLogId: string | null
  unblockedAt: string | null
  unblockedBy: string | null
  unblockedByEmail: string | null
  unblockedByNome: string | null
  unblockReason: string | null
  createdAt: string
  updatedAt: string
}

export interface ActiveSession {
  id:               string
  usuario_id:       string
  email:            string
  nome:             string | null
  device_detail_id: string | null
  user_agent:       string | null
  ip_address:       string | null
  created_at:       string
  last_used_at:     string | null
  expires_at:       string
  trusted_device:   boolean
}

export interface LinkedUser {
  id:    string
  email: string
  nome:  string | null
}

export interface GlobalDevice {
  id:                  string
  fingerprint_hash:    string | null
  user_agent:          string | null
  device_type:         string | null
  mac_address:         string | null
  created_at:          string
  blacklisted:         boolean
  blacklisted_by:      string | null
  blacklisted_by_email: string | null
  is_trusted:          boolean
  linked_users:        LinkedUser[]
}

export interface ForbiddenDeviceHistoryEntry {
  id:                   string
  device_detail_id:     string
  user_agent:           string | null
  device_type:          string | null
  fingerprint_hash:     string | null
  timestamp:            string
  forbidden_by:         string | null
  forbidden_by_email:   string | null
  forbidden_by_nome:    string | null
  unforbidden:          boolean
  unforbidden_at:       string | null
  unforbidden_by:       string | null
  unforbidden_by_email: string | null
  unforbidden_by_nome:  string | null
  linked_users:         LinkedUser[]
}

export interface ForbiddenDeviceHistoryPage {
  total:      number
  page:       number
  pageSize:   number
  totalPages: number
  data:       ForbiddenDeviceHistoryEntry[]
}

export interface DeviceForBlacklist {
  device_detail_id:   string
  usuario_id:         string
  email:              string
  nome:               string | null
  user_agent:         string | null
  fingerprint_hash:   string | null
  device_type:        string | null
  session_created_at: string
  blacklisted:        boolean
  blacklist_entry_id: string | null
  is_trusted:         boolean
}

export interface ActiveLockoutAdmin {
  id: string
  usuario_id: string
  email: string
  nome: string | null
  locked_at: string
  locked_until: string
  device_detail_id: string | null
  user_agent: string | null
  device_type: string | null
  locked_by: string | null
  locked_by_email: string | null
  locked_by_nome: string | null
}

export interface DeviceDetailViewData {
  device: {
    id: string
    fingerprint_hash: string | null
    user_agent: string | null
    device_type: string | null
    screen_resolution: string | null
    screen_color_depth: number | null
    pixel_ratio: string | null
    mac_address: string | null
    created_at: string
  }
  summary: {
    totalSessions: number
    totalLoginAttempts: number
    successfulLogins: number
    failedLogins: number
    suspiciousActivities: number
    highRiskActivities: number
    autoActions: number
    isForbidden: boolean
    isTrusted: boolean
    deviceCreatedAt: string
  }
  data: {
    sessions: any[]
    sessionDetails: any[]
    suspiciousActivities: any[]
    autoActions: any[]
    userActivities: any[]
    loginAttempts: any[]
    lockouts: any[]
    forbiddenDevices: any[]
    trustedDevices: any[]
    userForbiddenDevices: any[]
    twoFactorAttempts: any[]
    passwordResetAsking: any[]
    passwordResetConfirmation: any[]
    passwords: any[]
  }
}

export interface LockoutHistoryEntry extends ActiveLockoutAdmin {
  expired: boolean
  locked_by: string | null
  locked_by_email: string | null
  locked_by_nome: string | null
  unlocked_at: string | null
  unlocked_by: string | null
  unlocked_by_email: string | null
  unlocked_by_nome: string | null
}

export interface RevokedSession {
  id: string
  usuario_id: string
  email: string
  nome: string | null
  device_detail_id: string | null
  user_agent: string | null
  device_type: string | null
  ip_address: string | null
  created_at: string
  revoked_at: string | null
  revoked_reason: string | null
  revoked_by: string | null
  revoked_by_email: string | null
  revoked_by_nome: string | null
}

export interface ForbiddenDeviceEntry {
  id: string
  usuario_id: string
  email: string
  nome: string | null
  device_detail_id: string
  user_agent: string | null
  device_type: string | null
  fingerprint_hash: string | null
  blacklisted_at: string
  blacklisted_by: string | null
  blacklisted_by_email: string | null
  blacklisted_by_nome: string | null
  unblacklisted: boolean
  unblacklisted_at: string | null
  unblacklisted_by: string | null
  unblacklisted_by_email: string | null
  unblacklisted_by_nome: string | null
}

export interface GloballyForbiddenDevice {
  id: string
  fingerprint_hash: string | null
  user_agent: string | null
  device_type: string | null
  mac_address: string | null
  created_at: string
  blacklisted_by: string | null
  blacklisted_by_email: string | null
  blacklisted_by_nome: string | null
}

export interface RevokedGrant {
  id: string
  usuario_id: string
  email: string
  nome: string | null
  funcionalidade_id: string
  funcionalidade: string
  acesso_id: string
  acesso: string
  granted_by: string
  granter_email: string
  granter_nome: string | null
  granted_at: string
  deleted_at: string | null
  deleted_by: string | null
  deleted_by_email: string | null
  deleted_by_nome: string | null
}

export interface ActiveGrant {
  id: string
  usuario_id: string
  funcionalidade_id: string
  acesso_id: string
  granted_by: string
  granted_at: string
  deleted_at: string | null
  usuario: { id: string; email: string; usuario_nomes: { nome: string }[] }
  funcionalidade: Funcionalidade
  acesso: Acesso
  granter: { id: string; email: string; usuario_nomes: { nome: string }[] }
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useSecurityDashboardStore = defineStore('securityDashboard', () => {
  const days = ref(7)

  // Security info
  const activeLockouts     = ref<ActiveLockout[]>([])
  const blacklistedDevices = ref<ForbiddenDevice[]>([])

  // Single-record detail (for device modal)
  const deviceDetail        = ref<DeviceDetail | null>(null)
  const deviceDetailLoading = ref(false)

  // User detail modal
  const userDetail        = ref<UserDetail | null>(null)
  const userDetailLoading = ref(false)

  // Generic table-record modal
  const tableRecord        = ref<TableRecord | null>(null)
  const tableRecordLoading = ref(false)

  // 2FA management
  const twoFactorStatusList    = ref<TwoFactorStatusRow[]>([])
  const twoFactorStatusLoading = ref(false)
  const twoFactorHistory       = ref<TwoFactorHistoryEntry[]>([])

  // Detail lists (for drawers)
  const twoFactorAttempts  = ref<TwoFactorAttempt[]>([])
  const suspiciousActivities = ref<SuspiciousActivity[]>([])

  // Activity logs
  const activityLogs       = ref<ActivityLog[]>([])
  const activityLogsFilter = ref<{ 
    usuarioId: string; 
    deviceDetailId: string;
    sessaoId: string;
    ipAddress: string;
    httpMethod: string;
    statusCode: string;
    endpoint: string;
    tableName: string;
  }>({ 
    usuarioId: '', 
    deviceDetailId: '',
    sessaoId: '',
    ipAddress: '',
    httpMethod: '',
    statusCode: '',
    endpoint: '',
    tableName: '',
  })
  const activityLogsDays = ref(7)

  // Suspicious activity logs
  const suspiciousActivityLogs = ref<any[]>([])
  const suspiciousActivityLogsFilter = ref<{
    deviceDetailId: string;
    ipAddress: string;
    reason: string;
    autoAction: string;
    riskScore: number | undefined;
    reviewed: string;
    usuarioId: string;
  }>({
    deviceDetailId: '',
    ipAddress: '',
    reason: '',
    autoAction: '',
    riskScore: undefined,
    reviewed: '',
    usuarioId: '',
  })
  const suspiciousActivityLogsDays = ref(7)

  // Auto-action logs
  const autoActionLogs = ref<any[]>([])
  const autoActionLogsFilter = ref<{
    actionType: string;
    actionStatus: string;
    deviceDetailId: string;
    usuarioId: string;
    riskScore: number | undefined;
    threatReason: string;
    reviewed: string;
  }>({
    actionType: '',
    actionStatus: '',
    deviceDetailId: '',
    usuarioId: '',
    riskScore: undefined,
    threatReason: '',
    reviewed: '',
  })
  const autoActionLogsDays = ref(7)

  // Reembolsos contestados (só leitura)
  const comprovantesRecusados = ref<ComprovanteRecusado[]>([])
  const comprovantesRecusadosDays = ref(7)
  const comprovantesRecusadosLoading = ref(false)
  const comprovantesRecusadosError = ref<string | null>(null)
  // D56: ações de moderação direto da aba de recusas (exigem moderacao/gerenciar).
  const acaoCompradorBusy = ref<string | null>(null)
  const acaoCompradorMsg = ref<string | null>(null)
  async function acaoComprador(compradorId: string, acao: 'quarentena' | 'suspender', motivo: string) {
    acaoCompradorBusy.value = compradorId
    acaoCompradorMsg.value = null
    try {
      const url = acao === 'quarentena' ? `/auth/moderacao/usuarios/${compradorId}/quarentena` : `/auth/moderacao/usuarios/${compradorId}/suspender`
      const res = await api.post(url, { motivo })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { acaoCompradorMsg.value = body?.error ?? `Falha (${res.status}) — a ação exige o acesso moderacao/gerenciar` ; return false }
      acaoCompradorMsg.value = acao === 'quarentena'
        ? `Conta em quarentena de compra${body?.cancelados ? ` — ${body.cancelados} pedido(s) preso(s) cancelado(s)` : ''}.`
        : 'Conta suspensa — pedidos pendentes cancelados e estoque devolvido.'
      await fetchComprovantesRecusados()
      return true
    } catch (e: any) {
      acaoCompradorMsg.value = e?.message ?? 'Falha na ação'
      return false
    } finally {
      acaoCompradorBusy.value = null
    }
  }

  async function fetchComprovantesRecusados() {
    comprovantesRecusadosLoading.value = true
    comprovantesRecusadosError.value = null
    try {
      const res = await api.get(`/admin/security/comprovantes-recusados?days=${comprovantesRecusadosDays.value}`)
      if (!res.ok) throw new Error(String(res.status))
      comprovantesRecusados.value = await res.json()
    } catch (e: any) {
      comprovantesRecusadosError.value = e?.message ?? 'Falha ao carregar'
      console.error('[SecurityDashboardStore] comprovantesRecusados', e)
    }
    finally { comprovantesRecusadosLoading.value = false }
  }

  // Trocas de dispositivo: sessões revogadas por fingerprint_mismatch, com o
  // device legítimo e o suspeito lado a lado (comparação servida pelo backend).
  const deviceSwaps = ref<DeviceSwapIncident[]>([])
  const deviceSwapsDays = ref(90)
  const deviceSwapsLoading = ref(false)
  const deviceSwapsError = ref<string | null>(null)
  async function fetchDeviceSwaps() {
    deviceSwapsLoading.value = true
    deviceSwapsError.value = null
    try {
      const res = await api.get(`/admin/security/device-swaps?days=${deviceSwapsDays.value}`)
      if (!res.ok) throw new Error(String(res.status))
      deviceSwaps.value = await res.json()
    } catch (e: any) {
      deviceSwapsError.value = e?.message ?? 'Falha ao carregar'
      console.error('[SecurityDashboardStore] deviceSwaps', e)
    }
    finally { deviceSwapsLoading.value = false }
  }

  const reembolsosContestados = ref<ReembolsoContestado[]>([])
  const reembolsosContestadosDays = ref(7)
  const reembolsosContestadosLoading = ref(false)
  async function fetchReembolsosContestados() {
    reembolsosContestadosLoading.value = true
    try {
      const res = await api.get(`/admin/security/reembolsos-contestados?days=${reembolsosContestadosDays.value}`)
      if (!res.ok) throw new Error(await res.text())
      reembolsosContestados.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { reembolsosContestadosLoading.value = false }
  }

  // IP blocks
  const ipBlocks = ref<IPBlock[]>([])
  const ipBlocksFilter = ref<{
    ipAddress: string;
    status: string; // 'active', 'expired', 'unblocked', 'all'
    riskScore: number | undefined;
    blockedBy: string; // 'auto', 'manual', 'all'
  }>({
    ipAddress: '',
    status: 'active',
    riskScore: undefined,
    blockedBy: 'all',
  })

  const ipBlockHistory = ref<IPBlock[]>([])
  const ipBlockHistoryTotal = ref(0)

  // Device detail view
  const deviceDetailView = ref<DeviceDetailViewData | null>(null)
  const deviceDetailViewLoading = ref(false)
  const deviceDetailViewError = ref<string | null>(null)
  const deviceDetailViewSearchId = ref<string>('')

  // Access management
  const funcionalidades       = ref<Funcionalidade[]>([])
  const acessos               = ref<Acesso[]>([])
  const usuarios              = ref<UsuarioOption[]>([])
  const activeGrants          = ref<ActiveGrant[]>([])
  const activeSessions        = ref<ActiveSession[]>([])
  const devicesForBlacklist   = ref<DeviceForBlacklist[]>([])
  const allDevices            = ref<GlobalDevice[]>([])

  // Lockout management
  const activeLockoutsAdmin = ref<ActiveLockoutAdmin[]>([])
  const lockoutHistory      = ref<LockoutHistoryEntry[]>([])
  const lockoutLoading      = ref<string | null>(null)
  const lockoutError        = ref<string | null>(null)

  // Historical / revoked views
  const revokedSessionsHistory      = ref<RevokedSession[]>([])
  const blacklistedDevicesHistory   = ref<ForbiddenDeviceEntry[]>([])
  const globallyBlacklistedDevices  = ref<GloballyForbiddenDevice[]>([])
  const revokedGrants               = ref<RevokedGrant[]>([])
  const historyLoading              = ref(false)

  // Forbidden device history (server-side paginated)
  const forbiddenDeviceHistory      = ref<ForbiddenDeviceHistoryEntry[]>([])
  const forbiddenDeviceHistoryTotal = ref(0)
  const forbiddenDeviceHistoryPages = ref(1)
  const forbiddenDeviceHistoryLoading = ref(false)

  const loading   = ref(false)
  const error     = ref<string | null>(null)

  // ─── Security info fetches ─────────────────────────────────────────────────

  async function fetchActiveLockouts() {
    try {
      const res = await api.get(`/admin/security/lockouts`)
      if (!res.ok) throw new Error(await res.text())
      activeLockouts.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchDeviceDetail(deviceId: string) {
    deviceDetailLoading.value = true
    deviceDetail.value = null
    try {
      const res = await api.get(`/admin/security/device/${deviceId}`)
      if (!res.ok) throw new Error(await res.text())
      deviceDetail.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { deviceDetailLoading.value = false }
  }

  async function fetchTwoFactorAttempts() {
    try {
      const res = await api.get(`/admin/security/two-factor-attempts?days=${days.value}&limit=200`)
      if (!res.ok) throw new Error(await res.text())
      twoFactorAttempts.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchSuspiciousActivities() {
    try {
      const res = await api.get(`/admin/security/suspicious-activities?days=${days.value}&limit=200`)
      if (!res.ok) throw new Error(await res.text())
      suspiciousActivities.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  const slugBusca        = ref<SlugBusca | null>(null)
  const slugBuscaLoading = ref(false)
  async function fetchSlugBusca(slug: string) {
    slugBuscaLoading.value = true
    try {
      const res = await api.get(`/admin/security/slugs?slug=${encodeURIComponent(slug)}`)
      if (!res.ok) throw new Error(await res.text())
      slugBusca.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { slugBuscaLoading.value = false }
  }

  async function fetchUserDetail(usuarioId: string) {
    userDetailLoading.value = true
    userDetail.value = null
    try {
      const res = await api.get(`/admin/security/usuario/${usuarioId}`)
      if (!res.ok) throw new Error(await res.text())
      userDetail.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { userDetailLoading.value = false }
  }

  async function fetchTableRecord(tableName: string, tableId: string) {
    tableRecordLoading.value = true
    tableRecord.value = null
    try {
      const res = await api.get(`/admin/security/record/${encodeURIComponent(tableName)}/${encodeURIComponent(tableId)}`)
      if (!res.ok) throw new Error(await res.text())
      tableRecord.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { tableRecordLoading.value = false }
  }

  async function fetchActivityLogs() {
    try {
      const params = new URLSearchParams({ days: String(activityLogsDays.value), limit: '500' })
      if (activityLogsFilter.value.usuarioId)      params.set('usuarioId',      activityLogsFilter.value.usuarioId)
      if (activityLogsFilter.value.deviceDetailId) params.set('deviceDetailId', activityLogsFilter.value.deviceDetailId)
      if (activityLogsFilter.value.sessaoId)       params.set('sessaoId',       activityLogsFilter.value.sessaoId)
      if (activityLogsFilter.value.ipAddress)      params.set('ipAddress',      activityLogsFilter.value.ipAddress)
      if (activityLogsFilter.value.httpMethod)     params.set('httpMethod',     activityLogsFilter.value.httpMethod)
      if (activityLogsFilter.value.statusCode)     params.set('statusCode',     activityLogsFilter.value.statusCode)
      if (activityLogsFilter.value.endpoint)       params.set('endpoint',       activityLogsFilter.value.endpoint)
      if (activityLogsFilter.value.tableName)      params.set('tableName',      activityLogsFilter.value.tableName)
      const res = await api.get(`/admin/security/activity-logs?${params}`)
      if (!res.ok) throw new Error(await res.text())
      activityLogs.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchActivityLogUserSuggestions(query: string): Promise<string[]> {
    try {
      const params = new URLSearchParams({ q: query, limit: '10' })
      const res = await api.get(`/admin/security/activity-logs/user-suggestions?${params}`)
      if (!res.ok) throw new Error(await res.text())
      const data: { email: string; nome: string | null }[] = await res.json()
      return data.map(u => u.email)
    } catch (e: any) {
      console.error('Error fetching user suggestions:', e)
      return []
    }
  }

  async function fetchActivityLogTableSuggestions(query: string): Promise<string[]> {
    try {
      const params = new URLSearchParams({ q: query })
      const res = await api.get(`/admin/security/activity-logs/table-suggestions?${params}`)
      if (!res.ok) throw new Error(await res.text())
      return await res.json()
    } catch (e: any) {
      console.error('Error fetching table suggestions:', e)
      return []
    }
  }

  async function fetchSuspiciousActivityLogs() {
    try {
      const params = new URLSearchParams({ days: String(suspiciousActivityLogsDays.value), limit: '500' })
      if (suspiciousActivityLogsFilter.value.deviceDetailId) params.set('deviceDetailId', suspiciousActivityLogsFilter.value.deviceDetailId)
      if (suspiciousActivityLogsFilter.value.ipAddress)      params.set('ipAddress',      suspiciousActivityLogsFilter.value.ipAddress)
      if (suspiciousActivityLogsFilter.value.reason)         params.set('reason',         suspiciousActivityLogsFilter.value.reason)
      if (suspiciousActivityLogsFilter.value.autoAction)     params.set('autoAction',     suspiciousActivityLogsFilter.value.autoAction)
      if (suspiciousActivityLogsFilter.value.riskScore != null) params.set('riskScore', String(suspiciousActivityLogsFilter.value.riskScore))
      if (suspiciousActivityLogsFilter.value.reviewed)       params.set('reviewed',       suspiciousActivityLogsFilter.value.reviewed)
      if (suspiciousActivityLogsFilter.value.usuarioId)      params.set('usuarioId',      suspiciousActivityLogsFilter.value.usuarioId)
      const res = await api.get(`/admin/security/suspicious-activity-logs?${params}`)
      if (!res.ok) throw new Error(await res.text())
      suspiciousActivityLogs.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchSuspiciousActivityReasonSuggestions(query: string): Promise<string[]> {
    try {
      const params = new URLSearchParams({ q: query, limit: '10' })
      const res = await api.get(`/admin/security/suspicious-activity-logs/reason-suggestions?${params}`)
      if (!res.ok) throw new Error(await res.text())
      return await res.json()
    } catch (e: any) {
      console.error('Error fetching reason suggestions:', e)
      return []
    }
  }

  async function fetchAutoActionLogs() {
    try {
      const params = new URLSearchParams({ days: String(autoActionLogsDays.value), limit: '500' })
      if (autoActionLogsFilter.value.actionType)     params.set('actionType',     autoActionLogsFilter.value.actionType)
      if (autoActionLogsFilter.value.actionStatus)   params.set('actionStatus',   autoActionLogsFilter.value.actionStatus)
      if (autoActionLogsFilter.value.deviceDetailId) params.set('deviceDetailId', autoActionLogsFilter.value.deviceDetailId)
      if (autoActionLogsFilter.value.usuarioId)      params.set('usuarioId',      autoActionLogsFilter.value.usuarioId)
      if (autoActionLogsFilter.value.riskScore != null) params.set('riskScore', String(autoActionLogsFilter.value.riskScore))
      if (autoActionLogsFilter.value.threatReason)   params.set('threatReason',   autoActionLogsFilter.value.threatReason)
      if (autoActionLogsFilter.value.reviewed)       params.set('reviewed',       autoActionLogsFilter.value.reviewed)
      const res = await api.get(`/admin/security/auto-action-logs?${params}`)
      if (!res.ok) throw new Error(await res.text())
      autoActionLogs.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchAutoActionTypeSuggestions(query: string): Promise<string[]> {
    try {
      const params = new URLSearchParams({ q: query, limit: '10' })
      const res = await api.get(`/admin/security/auto-action-logs/type-suggestions?${params}`)
      if (!res.ok) throw new Error(await res.text())
      return await res.json()
    } catch (e: any) {
      console.error('Error fetching action type suggestions:', e)
      return []
    }
  }

  async function fetchIPBlocks() {
    try {
      const params = new URLSearchParams()
      if (ipBlocksFilter.value.ipAddress)  params.set('ipAddress',  ipBlocksFilter.value.ipAddress)
      if (ipBlocksFilter.value.status !== 'all')     params.set('status',     ipBlocksFilter.value.status)
      if (ipBlocksFilter.value.riskScore != null)  params.set('riskScore',  String(ipBlocksFilter.value.riskScore))
      if (ipBlocksFilter.value.blockedBy !== 'all')  params.set('blockedBy',  ipBlocksFilter.value.blockedBy)
      const res = await api.get(`/admin/security/ip-blocks?${params}`)
      if (!res.ok) throw new Error(await res.text())
      ipBlocks.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchIPBlockHistory(params: any) {
    historyLoading.value = true
    try {
      const queryParams = new URLSearchParams()
      if (params.page) queryParams.set('page', params.page.toString())
      if (params.pageSize) queryParams.set('pageSize', params.pageSize.toString())
      if (params.startDate) queryParams.set('startDate', params.startDate)
      if (params.endDate) queryParams.set('endDate', params.endDate)
      
      const res = await api.get(`/admin/security/ip-blocks/history?${queryParams}`)
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      ipBlockHistory.value = data.blocks || []
      ipBlockHistoryTotal.value = data.total || 0
    } catch (e: any) {
      error.value = e.message
      ipBlockHistory.value = []
      ipBlockHistoryTotal.value = 0
    } finally {
      historyLoading.value = false
    }
  }

  async function fetchDeviceDetailView(deviceDetailId: string, days: number = 7) {
    deviceDetailViewLoading.value = true
    deviceDetailViewError.value = null
    try {
      const res = await api.get(`/admin/security/device-detail-view/${deviceDetailId}?days=${days}`)
      if (!res.ok) {
        const errorText = await res.text()
        throw new Error(errorText || 'Erro ao buscar dados do dispositivo')
      }
      deviceDetailView.value = await res.json()
      deviceDetailViewSearchId.value = deviceDetailId
    } catch (e: any) {
      deviceDetailViewError.value = e.message
      deviceDetailView.value = null
    } finally {
      deviceDetailViewLoading.value = false
    }
  }

  async function fetchBlacklistedDevices() {
    try {
      const res = await api.get(`/admin/security/blacklisted-devices`)
      if (!res.ok) throw new Error(await res.text())
      blacklistedDevices.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  // 2026-12-18: `silencioso` recarrega sem o "carregando" por cima do que já
  // está na tela (a aba abre com o que a pré-carga ou a visita anterior deixou).
  const carregouUmaVez = ref(false)
  /** Pré-carga em segundo plano (router.ts): a primeira abertura da aba já encontra os dados. */
  async function preCarregar(): Promise<void> {
    if (carregouUmaVez.value) return
    await Promise.all([fetchAllSecurityData(true), fetchAccessData(true), fetchSecurityAlerts(true)])
    carregouUmaVez.value = true
  }

  async function fetchAllSecurityData(silencioso = false) {
    if (!silencioso) loading.value = true
    error.value = null
    // FE-09: a aba de visão geral saiu; as rotas e fetchers dela foram
    // removidos junto (overview/risk-users/timelines/revoked-sessions).
    await Promise.all([
      fetchActiveLockouts(),
      fetchBlacklistedDevices(),
      fetchTwoFactorAttempts(),
      fetchSuspiciousActivities(),
    ])
    loading.value = false
  }

  // ─── Access management fetches ─────────────────────────────────────────────

  async function fetchAccessData(silencioso = false) {
    if (!silencioso) loading.value = true
    error.value = null
    try {
      const [fRes, acRes, uRes, gRes, sRes, dRes, adRes, tfRes] = await Promise.all([
        api.get('/admin/access/funcionalidades'),
        api.get('/admin/access/acessos'),
        api.get('/admin/access/usuarios'),
        api.get('/admin/access/grants'),
        api.get('/admin/access/sessions'),
        api.get('/admin/access/devices'),
        api.get('/admin/access/all-devices'),
        api.get('/admin/access/two-factor-status'),
      ])
      funcionalidades.value     = await fRes.json()
      acessos.value             = await acRes.json()
      usuarios.value            = await uRes.json()
      activeGrants.value        = await gRes.json()
      activeSessions.value      = await sRes.json()
      devicesForBlacklist.value = await dRes.json()
      if (tfRes.ok) twoFactorStatusList.value = await tfRes.json()
      allDevices.value          = await adRes.json()
      await fetchActiveLockoutsAdmin()
    } catch (e: any) {
      error.value = e.message
    } finally {
      loading.value = false
    }
  }

  /**
   * `confirmarCompartilhado`: o identificador descreve o tipo de aparelho, não
   * o exemplar; se várias contas usam o mesmo, o servidor recusa com
   * `contas` e só proíbe depois de a pessoa confirmar que quer barrar todas.
   */
  async function globalBlacklistDevice(deviceDetailId: string, reason: string, confirmarCompartilhado = false): Promise<{ ok: boolean; error?: string; sessionsRevoked?: number; contasCompartilhadas?: number }> {
    try {
      const res = await api.post('/admin/access/global-blacklist-device', { deviceDetailId, reason, ...(confirmarCompartilhado ? { confirmarCompartilhado: true } : {}) })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        if (body?.code === 'IDENTIFICADOR_COMPARTILHADO') return { ok: false, error: body.error, contasCompartilhadas: Number(body.contas) || 0 }
        return { ok: false, error: body.error ?? 'Erro ao adicionar dispositivo à lista de proibidos global' }
      }
      const body = await res.json()
      const device = allDevices.value.find(d => d.id === deviceDetailId)
      if (device) { device.blacklisted = true; device.is_trusted = false }
      return { ok: true, sessionsRevoked: body.sessionsRevoked }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  async function globalUnblacklistDevice(deviceDetailId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.delete(`/admin/access/global-blacklist-device/${deviceDetailId}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao remover dispositivo da lista de proibidos global' }
      }
      const device = allDevices.value.find(d => d.id === deviceDetailId)
      if (device) device.blacklisted = false
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  async function adminBlacklistDevice(usuarioId: string, deviceDetailId: string, reason: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.post('/admin/access/blacklist-device', { usuarioId, deviceDetailId, reason })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao adicionar dispositivo à lista de proibidos' }
      }
      // Optimistically update local state
      const device = devicesForBlacklist.value.find(d => d.device_detail_id === deviceDetailId)
      if (device) {
        const entry = await res.json()
        device.blacklisted = true
        device.blacklist_entry_id = entry.id
        device.is_trusted = false
      }
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  async function adminUnblacklistDevice(entryId: string, deviceDetailId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.delete(`/admin/access/blacklist-device/${entryId}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao remover dispositivo da lista de proibidos' }
      }
      const device = devicesForBlacklist.value.find(d => d.device_detail_id === deviceDetailId)
      if (device) {
        device.blacklisted = false
        device.blacklist_entry_id = null
      }
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  async function fetchActiveLockoutsAdmin() {
    try {
      const res = await api.get('/admin/access/lockouts')
      if (!res.ok) throw new Error(await res.text())
      activeLockoutsAdmin.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchLockoutHistory() {
    historyLoading.value = true
    try {
      const res = await api.get('/admin/access/lockout-history')
      if (!res.ok) throw new Error(await res.text())
      lockoutHistory.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { historyLoading.value = false }
  }

  async function adminLockUser(usuarioId: string, durationMinutes = 60, reason = ''): Promise<{ ok: boolean; error?: string }> {
    lockoutLoading.value = usuarioId
    lockoutError.value = null
    try {
      const res = await api.post('/admin/access/lockouts', { usuarioId, durationMinutes, reason })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao bloquear usuário' }
      }
      await fetchActiveLockoutsAdmin()
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    } finally {
      lockoutLoading.value = null
    }
  }

  async function adminUnlockUser(usuarioId: string): Promise<{ ok: boolean; error?: string }> {
    lockoutLoading.value = usuarioId
    lockoutError.value = null
    try {
      const res = await api.delete(`/admin/access/lockouts/${usuarioId}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao desbloquear usuário' }
      }
      activeLockoutsAdmin.value = activeLockoutsAdmin.value.filter(l => l.usuario_id !== usuarioId)
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    } finally {
      lockoutLoading.value = null
    }
  }

  async function fetchRevokedSessionsHistory() {
    historyLoading.value = true
    try {
      const res = await api.get('/admin/access/revoked-sessions')
      if (!res.ok) throw new Error(await res.text())
      revokedSessionsHistory.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { historyLoading.value = false }
  }

  async function fetchBlacklistedDevicesHistory() {
    historyLoading.value = true
    try {
      const res = await api.get('/admin/access/blacklisted-devices-history')
      if (!res.ok) throw new Error(await res.text())
      blacklistedDevicesHistory.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { historyLoading.value = false }
  }

  async function fetchGloballyBlacklistedDevices() {
    historyLoading.value = true
    try {
      const res = await api.get('/admin/access/globally-blacklisted-devices')
      if (!res.ok) throw new Error(await res.text())
      globallyBlacklistedDevices.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { historyLoading.value = false }
  }

  async function fetchRevokedGrants() {
    historyLoading.value = true
    try {
      const res = await api.get('/admin/access/revoked-grants')
      if (!res.ok) throw new Error(await res.text())
      revokedGrants.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { historyLoading.value = false }
  }

  async function adminRevokeSession(sessionId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.delete(`/admin/access/sessions/${sessionId}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao revogar sessão' }
      }
      activeSessions.value = activeSessions.value.filter(s => s.id !== sessionId)
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  async function grantAccess(targetUserId: string, funcionalidadeId: string, acessoId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.post('/admin/access/grant', { targetUserId, funcionalidadeId, acessoId })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao conceder permissão' }
      }
      await fetchAccessData()
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  async function revokeAccess(targetUserId: string, funcionalidadeId: string, acessoId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.post('/admin/access/revoke', { targetUserId, funcionalidadeId, acessoId })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao revogar permissão' }
      }
      await fetchAccessData()
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  async function setOneTimePassword(targetUserId: string, reason: string): Promise<{ ok: boolean; temporaryPassword?: string; error?: string }> {
    try {
      const res = await api.post('/admin/access/set-one-time-password', { targetUserId, reason })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) return { ok: false, error: body.error ?? 'Erro ao definir senha temporária' }
      return { ok: true, temporaryPassword: body.temporaryPassword }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  // Granular refresh helpers for the per-card "Atualizar" buttons (FE-01).
  async function refreshActiveSessions() {
    try {
      const res = await api.get('/admin/access/sessions')
      if (res.ok) activeSessions.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }
  async function refreshDevicesForBlacklist() {
    try {
      const res = await api.get('/admin/access/devices')
      if (res.ok) devicesForBlacklist.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }
  async function refreshAllDevices() {
    try {
      const res = await api.get('/admin/access/all-devices')
      if (res.ok) allDevices.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchTwoFactorStatus() {
    twoFactorStatusLoading.value = true
    try {
      const res = await api.get('/admin/access/two-factor-status')
      if (!res.ok) throw new Error(await res.text())
      twoFactorStatusList.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { twoFactorStatusLoading.value = false }
  }

  async function fetchTwoFactorHistory() {
    historyLoading.value = true
    try {
      const res = await api.get('/admin/access/two-factor-history')
      if (!res.ok) throw new Error(await res.text())
      twoFactorHistory.value = await res.json()
    } catch (e: any) { error.value = e.message }
    finally { historyLoading.value = false }
  }

  async function fetchForbiddenDeviceHistory(opts: {
    page?: number
    pageSize?: number
    deviceDetailId?: string
    forbiddenBy?: string
    unforbidden?: 'true' | 'false' | ''
    startDate?: string
    endDate?: string
  } = {}): Promise<void> {
    forbiddenDeviceHistoryLoading.value = true
    try {
      const params = new URLSearchParams()
      params.set('page',     String(opts.page     ?? 1))
      params.set('pageSize', String(opts.pageSize ?? 25))
      if (opts.deviceDetailId) params.set('deviceDetailId', opts.deviceDetailId)
      if (opts.forbiddenBy)    params.set('forbiddenBy',    opts.forbiddenBy)
      if (opts.unforbidden)    params.set('unforbidden',    opts.unforbidden)
      if (opts.startDate)      params.set('startDate',      opts.startDate)
      if (opts.endDate)        params.set('endDate',        opts.endDate)
      const res = await api.get(`/admin/access/forbidden-device-history?${params}`)
      if (!res.ok) throw new Error(await res.text())
      const body: ForbiddenDeviceHistoryPage = await res.json()
      forbiddenDeviceHistory.value      = body.data
      forbiddenDeviceHistoryTotal.value = body.total
      forbiddenDeviceHistoryPages.value = body.totalPages
    } catch (e: any) { error.value = e.message }
    finally { forbiddenDeviceHistoryLoading.value = false }
  }

  async function adminSetTwoFactorRequired(usuarioId: string, required: boolean): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.post('/admin/access/two-factor-required', { usuarioId, required, method: 'mobile' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao atualizar política de 2FA' }
      }
      const row = twoFactorStatusList.value.find(u => u.id === usuarioId)
      if (row) { row.two_factor_required = required; row.mobile_2fa_required = required }
      return { ok: true }
    } catch (e: any) { return { ok: false, error: e.message } }
  }

  async function adminSetEmailTwoFactorEnabled(usuarioId: string, enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.patch(`/admin/access/two-factor/email/${usuarioId}`, { enabled })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao atualizar 2FA por email' }
      }
      const row = twoFactorStatusList.value.find(u => u.id === usuarioId)
      if (row) row.email_2fa_enabled = enabled
      return { ok: true }
    } catch (e: any) { return { ok: false, error: e.message } }
  }

  async function adminDisable2FA(usuarioId: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.delete(`/admin/access/two-factor/${usuarioId}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.error ?? 'Erro ao desativar 2FA' }
      }
      const row = twoFactorStatusList.value.find(u => u.id === usuarioId)
      if (row) row.two_factor_enabled = false
      return { ok: true }
    } catch (e: any) { return { ok: false, error: e.message } }
  }

  // ─── Security Alerts ──────────────────────────────────────────────────────────
  const securityAlerts = ref<SecurityAlert[]>([])
  const alertSummary = ref<AlertSummary>({ critical: 0, warning: 0, info: 0, total: 0 })
  const alertsLoading = ref(false)
  const alertsError = ref<string | null>(null)

  async function fetchSecurityAlerts(silencioso = false): Promise<void> {
    if (!silencioso) alertsLoading.value = true
    alertsError.value = null
    try {
      const res = await api.get('/admin/security/alerts')
      if (!res.ok) throw new Error('Falha ao buscar alertas')
      const body = await res.json()
      securityAlerts.value = body.data.alerts
      alertSummary.value = body.data.summary
    } catch (e: any) {
      alertsError.value = e.message
      console.error('[SecurityDashboardStore] fetchSecurityAlerts:', e)
    } finally {
      alertsLoading.value = false
    }
  }

  // Histórico de alertas (auditoria): episódios de security_alert_historico.
  // desde/ate em ms, como o filtro de período de Minhas finanças manda.
  const alertHistorico = ref<SecurityAlertHistoricoItem[]>([])
  const alertHistoricoLoading = ref(false)
  const alertHistoricoError = ref<string | null>(null)

  async function fetchAlertHistorico(filtro: { desde?: number | null; ate?: number | null; tipo?: string | null } = {}): Promise<void> {
    alertHistoricoLoading.value = true
    alertHistoricoError.value = null
    try {
      const params = new URLSearchParams({ limit: '500' })
      if (filtro.desde) params.set('desde', String(filtro.desde))
      if (filtro.ate)   params.set('ate',   String(filtro.ate))
      if (filtro.tipo)  params.set('tipo',  filtro.tipo)
      const res = await api.get(`/admin/security/alerts/historico?${params}`)
      if (!res.ok) throw new Error('Falha ao buscar histórico de alertas')
      const body = await res.json()
      alertHistorico.value = body.data.itens
    } catch (e: any) {
      alertHistoricoError.value = e.message
      console.error('[SecurityDashboardStore] fetchAlertHistorico:', e)
    } finally {
      alertHistoricoLoading.value = false
    }
  }

  /** Linhas da tabela de origem ligadas a um episódio do histórico. */
  async function fetchAlertOcorrencias(episodioId: string): Promise<{ tabela: string; ocorrencias: { tabela: string; id: string; quando: string | null; resumo: string }[] } | null> {
    try {
      const res = await api.get(`/admin/security/alerts/historico/${encodeURIComponent(episodioId)}/ocorrencias`)
      if (!res.ok) throw new Error('Falha ao buscar ocorrências do alerta')
      const body = await res.json()
      return body.data
    } catch (e: any) {
      console.error('[SecurityDashboardStore] fetchAlertOcorrencias:', e)
      return null
    }
  }

  async function markAlertAsReviewed(activityId: string): Promise<{ ok: boolean; error?: string; revisadas?: number; message?: string }> {
    try {
      const res = await api.post(`/admin/security/alerts/${activityId}/review`, {})
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.message ?? 'Erro ao marcar como revisado' }
      }
      const body = await res.json().catch(() => ({}))
      // Remove the alert from the list
      securityAlerts.value = securityAlerts.value.filter(alert => alert.relatedId !== activityId)
      // Update summary
      await fetchSecurityAlerts()
      return { ok: true, revisadas: body?.data?.revisadas ?? 1, message: body?.message }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  async function extendIPBlockExpiration(blockId: string, hours: number): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await api.post(`/admin/security/alerts/ip-blocks/${blockId}/extend`, { hours })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        return { ok: false, error: body.message ?? 'Erro ao estender bloqueio' }
      }
      // Refresh alerts
      await fetchSecurityAlerts()
      return { ok: true }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  return {
    days,
    activeLockouts, blacklistedDevices, fetchActiveLockouts, fetchBlacklistedDevices,
    deviceDetail, deviceDetailLoading, fetchDeviceDetail,
    twoFactorAttempts, suspiciousActivities,
    activityLogs, activityLogsFilter, activityLogsDays, fetchActivityLogs,
    fetchActivityLogUserSuggestions, fetchActivityLogTableSuggestions,
    suspiciousActivityLogs, suspiciousActivityLogsFilter, suspiciousActivityLogsDays, fetchSuspiciousActivityLogs,
    fetchSuspiciousActivityReasonSuggestions,
    autoActionLogs, autoActionLogsFilter, autoActionLogsDays, fetchAutoActionLogs,
    fetchAutoActionTypeSuggestions,
    ipBlocks, ipBlocksFilter, fetchIPBlocks,
    reembolsosContestados, reembolsosContestadosDays, reembolsosContestadosLoading, fetchReembolsosContestados,
    comprovantesRecusados, comprovantesRecusadosDays, comprovantesRecusadosLoading, comprovantesRecusadosError, fetchComprovantesRecusados,
    acaoCompradorBusy, acaoCompradorMsg, acaoComprador,
    deviceSwaps, deviceSwapsDays, deviceSwapsLoading, deviceSwapsError, fetchDeviceSwaps,
    ipBlockHistory, ipBlockHistoryTotal, fetchIPBlockHistory,
    deviceDetailView, deviceDetailViewLoading, deviceDetailViewError, deviceDetailViewSearchId, fetchDeviceDetailView,
    userDetail, userDetailLoading, fetchUserDetail,
    slugBusca, slugBuscaLoading, fetchSlugBusca,
    tableRecord, tableRecordLoading, fetchTableRecord,
    funcionalidades, acessos, usuarios, activeGrants, activeSessions, devicesForBlacklist, allDevices,
    activeLockoutsAdmin, lockoutHistory, lockoutLoading, lockoutError,
    fetchActiveLockoutsAdmin, fetchLockoutHistory, adminLockUser, adminUnlockUser,
    revokedSessionsHistory, blacklistedDevicesHistory, globallyBlacklistedDevices, revokedGrants,
    historyLoading,
    loading, error,
    fetchAllSecurityData, fetchAccessData, carregouUmaVez, preCarregar,
    fetchTwoFactorAttempts, fetchSuspiciousActivities,
    fetchRevokedSessionsHistory, fetchBlacklistedDevicesHistory,
    fetchGloballyBlacklistedDevices, fetchRevokedGrants,
    grantAccess, revokeAccess, setOneTimePassword, adminRevokeSession,
    refreshActiveSessions, refreshDevicesForBlacklist, refreshAllDevices,
    adminBlacklistDevice, adminUnblacklistDevice,
    globalBlacklistDevice, globalUnblacklistDevice,
    twoFactorStatusList, twoFactorStatusLoading,
    twoFactorHistory,
    fetchTwoFactorStatus, fetchTwoFactorHistory, adminSetTwoFactorRequired, adminSetEmailTwoFactorEnabled, adminDisable2FA,
    forbiddenDeviceHistory, forbiddenDeviceHistoryTotal, forbiddenDeviceHistoryPages, forbiddenDeviceHistoryLoading,
    fetchForbiddenDeviceHistory,
    securityAlerts,
    alertHistorico, alertHistoricoLoading, alertHistoricoError, fetchAlertHistorico, fetchAlertOcorrencias, alertSummary, alertsLoading, alertsError,
    fetchSecurityAlerts, markAlertAsReviewed, extendIPBlockExpiration,
  }
})
