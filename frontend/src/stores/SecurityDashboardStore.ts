import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../utils/api'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SystemOverview {
  range: { start: string; end: string }
  accounts: { total: number; newInPeriod: number; banned: number; deleted: number; twoFactorEnabled: number; twoFactorEnabledPct: number }
  sessions: { activeSessions: number; revokedInPeriod: number; revocationBreakdown: Record<string, number>; trustedDeviceSessions: number }
  loginAttempts: { total: number; successful: number; failed: number; failureRate: number; failureBreakdown: Record<string, number> }
  twoFactorAttempts: { total: number; successful: number; failed: number; failureRate: number; failureBreakdown: Record<string, number> }
  passwordResets: { total: number; successful: number; failed: number; failureRate: number }
  lockouts: { total: number; activeRightNow: number; uniqueUsers: number }
  suspiciousActivity: { total: number; uniqueDevices: number; uniqueSessionsAffected: number }
  blacklistedDevices: { totalActive: number; blacklistedInPeriod: number; unblacklistedInPeriod: number }
}

export interface RiskUser {
  usuarioId: string; email: string; riskScore: number
  failedLogins: number; lockouts: number; suspiciousDeviceEvents: number
  revokedSessions: number; failedTwoFactor: number
}

export interface DailyLoginStats { date: string; successful: number; failed: number; total: number }
export interface DailySuspiciousStats { date: string; count: number; uniqueDevices: number }

export interface RevokedSession {
  sessionId: string; usuarioId: string; email: string
  revokedAt: string; revokedReason: string | null; ipAddress: string | null; deviceType: string | null
}

export interface ActiveLockout {
  lockoutId: string; usuarioId: string; email: string
  lockedAt: string; lockedUntil: string; failedAttemptsCount: number | null
}

export interface BlacklistedDevice {
  entryId: string; usuarioId: string; email: string; deviceDetailId: string
  fingerprintHash: string | null; userAgent: string | null; blacklistedAt: string
}

export interface DeviceDetail {
  id: string; fingerprintHash: string | null; macAddress: string | null
  userAgent: string | null; deviceType: string | null
  screenResolution: string | null; screenColorDepth: number | null
  pixelRatio: string | null; createdAt: string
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

export interface Funcionalidade { id: string; funcionalidade: string }
export interface Acesso { id: string; acesso: string }
export interface UsuarioOption { id: string; email: string; nome: string | null }

export interface UserDetail {
  id: string; email: string; username_slug: string | null
  banned: boolean; email_validado: boolean; two_factor_enabled: boolean
  created_at: string; deleted_at: string | null; nome: string | null
}

export interface TableRecord {
  tableName: string; tableId: string
  columns: string[]
  row: Record<string, unknown>
  fkLabels: Record<string, string>
}

export interface ActivityLog {
  id: string
  timestamp: string
  usuarioId: string
  email: string | null
  deviceDetailId: string | null
  ipAddress: string | null
  httpMethod: string | null
  endpoint: string | null
  statusCode: number | null
  tableName: string | null
  tableId: string | null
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
  const days = ref(30)

  // Security info
  const overview           = ref<SystemOverview | null>(null)
  const riskUsers          = ref<RiskUser[]>([])
  const loginTimeline      = ref<DailyLoginStats[]>([])
  const suspiciousTimeline = ref<DailySuspiciousStats[]>([])
  const revokedSessions    = ref<RevokedSession[]>([])
  const activeLockouts     = ref<ActiveLockout[]>([])
  const blacklistedDevices = ref<BlacklistedDevice[]>([])

  // Single-record detail (for device modal)
  const deviceDetail        = ref<DeviceDetail | null>(null)
  const deviceDetailLoading = ref(false)

  // User detail modal
  const userDetail        = ref<UserDetail | null>(null)
  const userDetailLoading = ref(false)

  // Generic table-record modal
  const tableRecord        = ref<TableRecord | null>(null)
  const tableRecordLoading = ref(false)

  // Detail lists (for drawers)
  const twoFactorAttempts  = ref<TwoFactorAttempt[]>([])
  const suspiciousActivities = ref<SuspiciousActivity[]>([])

  // Activity logs
  const activityLogs       = ref<ActivityLog[]>([])
  const activityLogsFilter = ref<{ usuarioId: string; deviceDetailId: string }>({ usuarioId: '', deviceDetailId: '' })

  // Access management
  const funcionalidades    = ref<Funcionalidade[]>([])
  const acessos            = ref<Acesso[]>([])
  const usuarios           = ref<UsuarioOption[]>([])
  const activeGrants       = ref<ActiveGrant[]>([])

  const loading   = ref(false)
  const error     = ref<string | null>(null)

  // ─── Security info fetches ─────────────────────────────────────────────────

  async function fetchOverview() {
    try {
      const res = await api.get(`/admin/security/overview?days=${days.value}`)
      if (!res.ok) throw new Error(await res.text())
      overview.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchRiskUsers() {
    try {
      const res = await api.get(`/admin/security/risk-users?days=${days.value}&limit=20`)
      if (!res.ok) throw new Error(await res.text())
      riskUsers.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchLoginTimeline() {
    try {
      const res = await api.get(`/admin/security/login-timeline?days=${days.value}`)
      if (!res.ok) throw new Error(await res.text())
      loginTimeline.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchSuspiciousTimeline() {
    try {
      const res = await api.get(`/admin/security/suspicious-timeline?days=${days.value}`)
      if (!res.ok) throw new Error(await res.text())
      suspiciousTimeline.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchRevokedSessions() {
    try {
      const res = await api.get(`/admin/security/revoked-sessions?days=${days.value}&limit=50`)
      if (!res.ok) throw new Error(await res.text())
      revokedSessions.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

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
      const params = new URLSearchParams({ days: String(days.value), limit: '500' })
      if (activityLogsFilter.value.usuarioId)      params.set('usuarioId',      activityLogsFilter.value.usuarioId)
      if (activityLogsFilter.value.deviceDetailId) params.set('deviceDetailId', activityLogsFilter.value.deviceDetailId)
      const res = await api.get(`/admin/security/activity-logs?${params}`)
      if (!res.ok) throw new Error(await res.text())
      activityLogs.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchBlacklistedDevices() {
    try {
      const res = await api.get(`/admin/security/blacklisted-devices`)
      if (!res.ok) throw new Error(await res.text())
      blacklistedDevices.value = await res.json()
    } catch (e: any) { error.value = e.message }
  }

  async function fetchAllSecurityData() {
    loading.value = true
    error.value = null
    await Promise.all([
      fetchOverview(),
      fetchRiskUsers(),
      fetchLoginTimeline(),
      fetchSuspiciousTimeline(),
      fetchRevokedSessions(),
      fetchActiveLockouts(),
      fetchBlacklistedDevices(),
      fetchTwoFactorAttempts(),
      fetchSuspiciousActivities(),
    ])
    loading.value = false
  }

  // ─── Access management fetches ─────────────────────────────────────────────

  async function fetchAccessData() {
    loading.value = true
    error.value = null
    try {
      const [fRes, aRes, uRes, gRes] = await Promise.all([
        api.get('/admin/access/funcionalidades'),
        api.get('/admin/access/acessos'),
        api.get('/admin/access/usuarios'),
        api.get('/admin/access/grants'),
      ])
      funcionalidades.value = await fRes.json()
      acessos.value         = await aRes.json()
      usuarios.value        = await uRes.json()
      activeGrants.value    = await gRes.json()
    } catch (e: any) {
      error.value = e.message
    } finally {
      loading.value = false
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

  async function setOneTimePassword(targetUserId: string): Promise<{ ok: boolean; temporaryPassword?: string; error?: string }> {
    try {
      const res = await api.post('/admin/access/set-one-time-password', { targetUserId })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) return { ok: false, error: body.error ?? 'Erro ao definir senha temporária' }
      return { ok: true, temporaryPassword: body.temporaryPassword }
    } catch (e: any) {
      return { ok: false, error: e.message }
    }
  }

  return {
    days,
    overview, riskUsers, loginTimeline, suspiciousTimeline,
    revokedSessions, activeLockouts, blacklistedDevices,
    deviceDetail, deviceDetailLoading, fetchDeviceDetail,
    twoFactorAttempts, suspiciousActivities,
    activityLogs, activityLogsFilter, fetchActivityLogs,
    userDetail, userDetailLoading, fetchUserDetail,
    tableRecord, tableRecordLoading, fetchTableRecord,
    funcionalidades, acessos, usuarios, activeGrants,
    loading, error,
    fetchAllSecurityData, fetchAccessData,
    fetchTwoFactorAttempts, fetchSuspiciousActivities,
    grantAccess, revokeAccess, setOneTimePassword,
  }
})
