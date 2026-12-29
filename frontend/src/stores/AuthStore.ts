import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from '../utils/sessaoNoPedido'
import { defineStore } from 'pinia'
import { ref, computed, readonly } from 'vue'
import ENDERECO_DE_REDE_DA_API, { AUTENTICA_POR_COOKIE } from '../environment/environment'
import { getDeviceInfo, clearDeviceInfoCache, api } from '../utils/api'
import { esquecerLeituras } from '../utils/leituraGuardada'
import { setGrupoContexto } from './GrupoContexto'
import { recarregarPermissoes } from './GrupoPermissoes'
import { identifyUser, resetUser } from '../posthog'
import { renovarPushSeAtivo } from '../utils/push'

export interface User {
  id: number;
  nome: string;
  email: string;
  // Public-profile slug (from /auth/me). Lets the app tell when a viewer is
  // looking at their own /u/:slug profile.
  username_slug?: string | null;
  /** Foto atual (on display) — o seletor de lente mostra a pessoa. */
  avatar_url?: string | null;
}

export interface ConsentDocStatus {
  required: boolean;
  latestId: string | null;
  signedActiveVersionId: string | null;
}

/** Pedido de exclusão da conta pendente (carência de 30 dias, D57). */
export interface ExclusaoPendente {
  solicitada_em: string;
  executa_em: string;
  dias_restantes: number;
}

export interface ConsentStatus {
  termos: ConsentDocStatus;
  politica: ConsentDocStatus;
  consentRequired: boolean;
}

export interface LoginResponse {
  success: boolean;
  sessionToken?: string;
  user?: User;
  error?: string;
  requiresPasswordChange?: boolean;
  requiresTwoFactor?: boolean;
  requiresTwoFactorSetup?: boolean;
  deviceAlreadyTrusted?: boolean;
}

export interface RegisterResponse {
  success: boolean;
  user?: User;
  error?: string;
}

export const useAuthStore = defineStore('auth', () => {
  // State
  // Cookie-only (prod): nada no localStorage — a sessão é o cookie httpOnly, e
  // `sessionToken` guarda um sinal em memória ('cookie') só para dizer "logada".
  // Dev: o token real do localStorage, como antes.
  const SENTINELA_COOKIE = 'cookie'
  const sessionToken = ref<string | null>(AUTENTICA_POR_COOKIE ? null : localStorage.getItem('sessionToken'))
  const user = ref<User | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  /** Último login falhou por e-mail não verificado — a tela oferece reenviar o link. */
  const emailNaoVerificado = ref<string | null>(null)

  /** POST /auth/resend-verification — resposta sempre neutra (não revela cadastro). */
  const reenviarVerificacao = async (email: string, destino: string | null = null): Promise<string> => {
    try {
      const r = await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/resend-verification`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(destino ? { email, destino } : { email }),
      })
      const d = await r.json().catch(() => ({}))
      return d.message || 'Se esse e-mail tiver um cadastro aguardando verificação, enviamos um link novo.'
    } catch {
      return 'Sem conexão — tente de novo.'
    }
  }
  const apiBase = ENDERECO_DE_REDE_DA_API

  const isAdmin = ref(false)
  const hasLegalAccess = ref(false)
  // Moderacao grant — controls visibility of the /moderacao tab in TopMenu
  // and access to the moderation API endpoints. Granted via the `moderacao /
  // gerenciar` funcionalidade-acesso pair, same shape the security dashboard
  // uses for `seguranca / gerenciar`.
  const hasModerationAccess = ref(false)
  // Mensalidades grant (2026-11-23) — aba de administração /mensalidades: a
  // operadora confere comprovantes, define preços e concede cortesias
  // (`mensalidades / gerenciar`).
  const hasMensalidadesAccess = ref(false)
  const requiresPasswordChange = ref(false)
  const consentStatus = ref<ConsentStatus | null>(null)
  const exclusaoPendente = ref<ExclusaoPendente | null>(null)
  // Holds the session token when a password change is required before full login
  const pendingSessionToken = ref<string | null>(null)
  const pendingUser = ref<User | null>(null)
  const pendingIsAdmin = ref(false)
  const pendingHasLegalAccess = ref(false)
  const pendingHasModerationAccess = ref(false)
  const pendingHasMensalidadesAccess = ref(false)
  // Holds the email while 2FA verification is pending
  const pendingTwoFactorEmail = ref<string | null>(null)
  // Prova de que a senha (ou o Google) conferiu: o servidor a emite na 1ª etapa
  // do login e só aceita o código do 2FA de quem a devolve. Só em memória.
  const pendingTwoFactorToken = ref<string | null>(null)
  // Available 2FA methods returned by the login endpoint
  const pendingTwoFactorMethods = ref<('mobile' | 'email')[]>([])

  // Computed
  const isAuthenticated = computed(() => !!sessionToken.value && !!user.value)

  // Actions
  /** Login por senha (POST /auth/login). */
  const login = (email: string, senha: string, captchaToken?: string): Promise<LoginResponse> =>
    autenticar('/auth/login', { email, senha, captchaToken }, email);

  /** Entrar com Google (POST /auth/google) — o ID token vem do botão do Google. */
  const loginComGoogle = (credential: string): Promise<LoginResponse> =>
    autenticar('/auth/google', { credential }, null);

  /**
   * Caminho comum dos dois logins: a resposta tem o mesmo formato (sessão,
   * flags, 2FA pendente, troca de senha, consentimento). `emailParaReenvio`
   * alimenta o "reenviar verificação" do login por senha.
   */
  const autenticar = async (endpoint: string, requestBody: Record<string, unknown>, emailParaReenvio: string | null): Promise<LoginResponse> => {
    isLoading.value = true;
    error.value = null;

    try {
      // Pre-warm the cache so login and all subsequent requests share the same fingerprint.
      clearDeviceInfoCache();
      const deviceInfo = getDeviceInfo();
      console.log('🟢 [AuthStore.autenticar] Sending to:', `${ENDERECO_DE_REDE_DA_API}${endpoint}`);

      const response = await fetch(`${ENDERECO_DE_REDE_DA_API}${endpoint}`, {
        method: 'POST',
        // Produção: a sessão chega como cookie nesta resposta; com a API em
        // outro subdomínio o navegador só o guarda com 'include' (A07-1/A07-2).
        credentials: CREDENCIAIS_DA_SESSAO,
        headers: {
          'Content-Type': 'application/json',
          'x-device-info': JSON.stringify({
            user_agent:         deviceInfo.user_agent,
            device_type:        deviceInfo.device_type,
            screen_resolution:  deviceInfo.screen_resolution,
            screen_color_depth: deviceInfo.screen_color_depth,
            pixel_ratio:        deviceInfo.pixel_ratio,
          }),
        },
        body: JSON.stringify(requestBody),
      });
      
      console.log('🟢 [AuthStore.autenticar] Response status:', response.status);

  // Use a typed structure with optional known fields to avoid 'any'
  let data: { sessionToken?: string; user?: User; error?: string; raw?: string; isAdmin?: boolean; hasLegalAccess?: boolean; hasModerationAccess?: boolean; hasMensalidadesAccess?: boolean; code?: string; requiresPasswordChange?: boolean; requiresTwoFactor?: boolean; requiresTwoFactorSetup?: boolean; email?: string; twoFactorMethods?: ('mobile' | 'email')[]; twoFactorToken?: string; consentStatus?: ConsentStatus; exclusaoPendente?: ExclusaoPendente | null } = {};
      const contentType = response.headers.get('content-type');
      try {
        if (contentType && contentType.includes('application/json')) {
          data = await response.json();
        } else {
          const textFallback = await response.text();
          // Provide a synthetic structure when server responded non-JSON
          data = { error: `Resposta não JSON do servidor (${contentType || 'sem content-type'})`, raw: textFallback };
        }
      } catch (parseErr) {
        console.error('Erro ao interpretar JSON de login:', parseErr);
        data = { error: 'Falha ao interpretar resposta do servidor' };
      }

      if (response.ok && data.requiresTwoFactor) {
        pendingTwoFactorEmail.value = data.email ?? null;
        pendingTwoFactorToken.value = data.twoFactorToken ?? null;
        pendingTwoFactorMethods.value = data.twoFactorMethods ?? ['mobile'];
        return { success: true, requiresTwoFactor: true };
      }

      // Produção (cookie): o servidor não devolve mais o token no corpo
      // (A02-2) — a sessão já veio no cookie httpOnly, e aqui fica só a marca
      // "logada". Desenvolvimento: o token vem no corpo, como sempre.
      const tokenDoLogin: string | null = AUTENTICA_POR_COOKIE
        ? (data.user ? SENTINELA_COOKIE : null)
        : (data.sessionToken ?? null);
      if (response.ok && tokenDoLogin) {
        if (data.requiresPasswordChange === true) {
          // Hold token without authenticating — App.vue must stay on the login screen
          pendingSessionToken.value = tokenDoLogin;
          pendingUser.value = (data.user as User) ?? null;
          pendingIsAdmin.value = data.isAdmin === true;
          pendingHasLegalAccess.value = data.hasLegalAccess === true;
          pendingHasModerationAccess.value = data.hasModerationAccess === true;
          pendingHasMensalidadesAccess.value = data.hasMensalidadesAccess === true;
          requiresPasswordChange.value = true;
          return { success: true, requiresPasswordChange: true };
        }
        if (data.requiresTwoFactorSetup === true) {
          // User must set up 2FA before gaining full access — hold the session
          // as pending so the setup modal can make authenticated API calls.
          pendingSessionToken.value = tokenDoLogin;
          pendingUser.value = (data.user as User) ?? null;
          pendingIsAdmin.value = data.isAdmin === true;
          pendingHasLegalAccess.value = data.hasLegalAccess === true;
          pendingHasModerationAccess.value = data.hasModerationAccess === true;
          pendingHasMensalidadesAccess.value = data.hasMensalidadesAccess === true;
          return { success: true, requiresTwoFactorSetup: true };
        }
        sessionToken.value = tokenDoLogin;
        if (data.user) {
          user.value = data.user as User;
        }
        isAdmin.value = data.isAdmin === true;
        hasLegalAccess.value = data.hasLegalAccess === true;
        hasModerationAccess.value = data.hasModerationAccess === true;
        hasMensalidadesAccess.value = data.hasMensalidadesAccess === true;
        consentStatus.value = data.consentStatus ?? null;
        exclusaoPendente.value = data.exclusaoPendente ?? null;
        requiresPasswordChange.value = false;
        // Cookie-only (prod): não persiste o token; a sessão vive no cookie
        // httpOnly. Dev: mantém no localStorage (auth cross-site por Bearer).
        if (!AUTENTICA_POR_COOKIE) localStorage.setItem('sessionToken', tokenDoLogin);
        if (user.value) identifyUser(user.value.id, user.value.email, user.value.nome);
        // Push já autorizado neste aparelho: a assinatura passa a seguir a
        // conta que acabou de entrar. Sem isto, num celular compartilhado
        // (ou ao trocar de conta) o endpoint ficava com o dono anterior e o
        // push do usuário atual ia para um endpoint velho — o App só
        // renova no boot, não no login. Melhor esforço, sem pedir permissão.
        void renovarPushSeAtivo();
        // A lente do grupo persiste no localStorage e as permissões dela foram
        // lidas no boot com a sessão antiga (ou com nenhuma): relê com a nova.
        recarregarPermissoes();
        return { success: true, requiresPasswordChange: false };
      }

      // Differentiate common failure categories
      if (!response.ok) {
        if (response.status === 0) {
          error.value = 'Sem resposta do servidor';
        } else if (response.status === 404) {
          error.value = 'Endpoint de login não encontrado (404)';
        } else if (response.status === 403) {
          error.value = data.error || 'Email não verificado. Verifique seu email.';
          if (data.code === 'EMAIL_NOT_VERIFIED' && emailParaReenvio) emailNaoVerificado.value = emailParaReenvio;
        } else if (response.status >= 500) {
          error.value = 'Erro no servidor (tente novamente)';
        } else if (response.status === 401) {
          error.value = data.error || 'Credenciais inválidas';
        } else {
          error.value = data.error || 'Erro ao fazer login';
        }
  return { success: false, error: (error.value as string) || 'Erro ao fazer login' };
      }

      // response.ok mas sem sessionToken
      error.value = data?.error || 'Resposta inesperada do servidor';
  return { success: false, error: error.value as string };
    } catch (err) {
      console.error('Login error:', err);
      error.value = 'Falha de rede ou CORS bloqueado';
      return { success: false, error: 'Falha de rede ou CORS bloqueado' };
    } finally {
      isLoading.value = false;
    }
  };

  // `destino`: para onde a pessoa ia quando resolveu criar a conta (cadastro
  // de entregador, link de corrida). O servidor só aceita esses dois caminhos
  // e os põe no link do e-mail de verificação.
  const register = async (email: string, senha: string, destino: string | null = null): Promise<RegisterResponse> => {
    isLoading.value = true;
    error.value = null;

    try {
      const response = await fetch(`${ENDERECO_DE_REDE_DA_API}/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        // O cadastro deixa um cookie httpOnly que marca ESTE navegador: abrir
        // aqui o link de verificação não pede a senha de novo (VerifyEmail.vue).
        credentials: 'include',
        body: JSON.stringify(destino ? { email, senha, destino } : { email, senha }),
      });

      const data = await response.json();

      if (response.ok) {
        return { success: true, user: data.user };
      } else {
        error.value = data.error || 'Erro ao registrar usuário';
        return { success: false, error: data.error };
      }
    } catch (err) {
      console.error('Register error:', err);
      error.value = 'Erro de conexão com o servidor';
      return { success: false, error: 'Erro de conexão com o servidor' };
    } finally {
      isLoading.value = false;
    }
  };

  const requestPasswordReset = async (email: string): Promise<boolean> => {
    isLoading.value = true;
    error.value = null;
    try {
      const resp = await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/reset-password-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      // Do not reveal existence of email; consider any 200 as success, and other codes as handled
      if (resp.ok) return true;
      const data = await resp.json().catch(() => ({}));
      error.value = data?.error || 'Não foi possível enviar o email de recuperação';
      return false;
    } catch {
      error.value = 'Erro de conexão com o servidor';
      return false;
    } finally {
      isLoading.value = false;
    }
  };

  /**
   * Logs out locally no matter what; the return value says whether the SERVER
   * also revoked the session. `false` means the API call failed (offline,
   * tunnel down, expired token) and the remote session may still show up as
   * active in /seguranca until it expires — callers should tell the user so
   * they can revoke it from another device instead of silently believing
   * they're fully signed out.
   */
  const logout = async (): Promise<boolean> => {
    if (!sessionToken.value) return true;

    isLoading.value = true;
    let serverRevoked = false;

    try {
      // Call logout endpoint if we have a session token
      if (sessionToken.value) {
        const deviceInfo = getDeviceInfo();

        const resp = await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/logout`, {
          method: 'POST',
          credentials: CREDENCIAIS_DA_SESSAO,
          headers: {
            'Content-Type': 'application/json',
            ...cabecalhoDeSessao(),
            'x-device-info': JSON.stringify({
              user_agent:         deviceInfo.user_agent,
              device_type:        deviceInfo.device_type,
              screen_resolution:  deviceInfo.screen_resolution,
              screen_color_depth: deviceInfo.screen_color_depth,
              pixel_ratio:        deviceInfo.pixel_ratio,
            }),
          },
        });
        serverRevoked = resp.ok;
      }
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      sessionToken.value = null;
      user.value = null;
      isAdmin.value = false;
      hasLegalAccess.value = false;
      hasModerationAccess.value = false;
      hasMensalidadesAccess.value = false;
      consentStatus.value = null;
      exclusaoPendente.value = null;
      localStorage.removeItem('sessionToken');
      clearDeviceInfoCache();
      // Listas de administração guardadas na memória (leituraGuardada.ts) são de quem saiu.
      esquecerLeituras();
      // Drop the lens: the next login (possibly another person on a shared
      // device) must start in their own personal context.
      setGrupoContexto(null);
      // Estado de tela persistido por aba (última aba do Mercado, rascunhos de
      // formulário…) é da PESSOA que saiu — outro login no mesmo navegador não
      // pode abrir nas "Entregas pendentes" de quem deslogou.
      try { sessionStorage.clear(); } catch { /* storage indisponível */ }
      // Comprovante de Pix compartilhado para o app e ainda não anexado fica
      // no Cache API (public/sw.js). É documento bancário de quem saiu: num
      // celular compartilhado, o próximo login o veria em
      // /comprovante-compartilhado.
      try { if ('caches' in window) void caches.delete('comprovante-compartilhado'); } catch { /* sem Cache API */ }
      resetUser();
      isLoading.value = false;
    }
    return serverRevoked;
  };

  /**
   * Resolve a sessão guardada contra /auth/me. Devolve `true` quando o servidor
   * RESPONDEU (ok ou recusou) e `false` quando só a rede falhou — nesse caso o
   * token fica e quem chamou deve tentar de novo na próxima navegação, em vez
   * de tratar "não sei" como "deslogado" (reinício da API, sinal fraco).
   */
  const checkAuth = async (): Promise<boolean> => {
    const token = AUTENTICA_POR_COOKIE ? null : localStorage.getItem('sessionToken');
    // Dev sem token = deslogada. Cookie-only (prod): não há token no JS —
    // segue e deixa o /auth/me decidir pelo cookie httpOnly.
    if (!AUTENTICA_POR_COOKIE && !token) {
      sessionToken.value = null;
      user.value = null;
      // Sem sessão não há lente (2026-12-19): ela fica guardada no aparelho e,
      // sem isto, a vitrine deslogada abria "como" o último grupo usado.
      setGrupoContexto(null);
      return true;
    }

    isLoading.value = true;
    
    try {
      const deviceInfo = getDeviceInfo();

      const fetchMe = () => fetch(`${ENDERECO_DE_REDE_DA_API}/auth/me`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          // Dev: Bearer do localStorage. Prod: sem Bearer — o cookie autentica.
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          'x-device-info': JSON.stringify({
            user_agent:         deviceInfo.user_agent,
            device_type:        deviceInfo.device_type,
            screen_resolution:  deviceInfo.screen_resolution,
            screen_color_depth: deviceInfo.screen_color_depth,
            pixel_ratio:        deviceInfo.pixel_ratio,
          }),
        },
        credentials: AUTENTICA_POR_COOKIE ? 'include' : 'same-origin',
      });
      // One retry on a pure network failure (stale keep-alive socket, a blink
      // of signal): the router guard runs this exactly once per boot, and a
      // single failed round-trip must not decide the whole session.
      // Reinício da API no dev leva ~8 s: tentativas em 0 / 0,4 / 2 / 5 s.
      let response: Response | null = null;
      for (const espera of [0, 400, 2000, 5000]) {
        if (espera) await new Promise((r) => setTimeout(r, espera));
        try { response = await fetchMe(); break; } catch { response = null; }
      }
      if (!response) throw new Error('sem resposta de /auth/me');

      if (response.ok) {
        const data = await response.json();
        // Prod (cookie-only): guarda a sentinela como sinal de "logada"; dev: o token.
        sessionToken.value = token ?? SENTINELA_COOKIE;
        user.value = data.user;
        isAdmin.value = data.isAdmin === true;
        hasLegalAccess.value = data.hasLegalAccess === true;
        hasModerationAccess.value = data.hasModerationAccess === true;
        hasMensalidadesAccess.value = data.hasMensalidadesAccess === true;
        consentStatus.value = data.consentStatus ?? null;
        exclusaoPendente.value = data.exclusaoPendente ?? null;
        if (user.value) identifyUser(user.value.id, user.value.email, user.value.nome);
      } else if (response.status === 401 || response.status === 403) {
        // The server rejected the session: it is gone, forget it.
        sessionToken.value = null;
        user.value = null;
        isAdmin.value = false;
        hasLegalAccess.value = false;
        hasModerationAccess.value = false;
        hasMensalidadesAccess.value = false;
        consentStatus.value = null;
      exclusaoPendente.value = null;
        localStorage.removeItem('sessionToken');
        // A sessão acabou sem passar pelo "Sair" (expirou, foi revogada, a
        // conta foi apagada): a lente do grupo cai junto, como no logout.
        setGrupoContexto(null);
      } else {
        // 5xx / 429: the server is unwell, not the session. Keep the token —
        // the next request re-validates it — and just report we know nothing
        // new. Dropping it here would log people out on every hiccup.
        // Prod (cookie-only): preserva o sinal anterior em vez do token nulo.
        sessionToken.value = token ?? sessionToken.value;
      }
    } catch (err) {
      // Network error (offline, connection reset, roça sem sinal): the session
      // may be perfectly valid — do NOT throw it away. Keep the token and let
      // the router/pages retry; a real 401 on the next call clears it.
      console.error('Auth check error (rede) — sessão mantida:', err);
      sessionToken.value = token ?? sessionToken.value;
      isLoading.value = false;
      return false;
    } finally {
      isLoading.value = false;
    }
    return true;
  };

  /** Foto trocada na tela do perfil: o topo e o "Quem está usando?" acompanham na hora. */
  const atualizarFoto = (avatar_url: string | null): void => {
    if (user.value) user.value = { ...user.value, avatar_url };
  };

  const clearError = (): void => {
    error.value = null;
    emailNaoVerificado.value = null;
  };

  const clearRequiresPasswordChange = (): void => {
    requiresPasswordChange.value = false;
  };

  // ── 2FA management (authenticated) ──────────────────────────────────────

  const get2FAStatus = async (): Promise<{
    enabled: boolean; required: boolean;
    mobile_enabled: boolean; mobile_required: boolean;
    email_enabled: boolean; email_required: boolean;
    backupCodesRemaining: number;
    /** D166: false para quem entrou pelo Google e ainda não cadastrou senha. */
    tem_senha?: boolean;
  } | null> => {
    try {
      const res = await api.get('/auth/2fa/status');
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
  };

  const enableEmail2FA = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.post('/auth/2fa/email/enable', {});
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Erro ao ativar 2FA por email' };
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  // 2026-10-13: desativar o 2FA pede senha E o código do método (app/backup
  // ou o código que chegou ao e-mail) — a senha sozinha não basta mais.
  const disableEmail2FA = async (senha: string, codigo: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.post('/auth/2fa/email/disable', { senha, codigo });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Erro ao desativar 2FA por email' };
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  const setup2FA = async (senha: string, overrideToken?: string): Promise<{
    ok: boolean; secret?: string; qrCodeUrl?: string; backupCodes?: string[]; error?: string
  }> => {
    try {
      const headers: Record<string, string> = overrideToken && !AUTENTICA_POR_COOKIE
        ? { 'Authorization': `Bearer ${overrideToken}` }
        : {};
      const res = await api.post('/auth/2fa/setup', { senha }, { headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Erro ao configurar 2FA' };
      return { ok: true, secret: data.secret, qrCodeUrl: data.qrCodeUrl, backupCodes: data.backupCodes };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  const verifySetup2FA = async (token: string, overrideToken?: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const headers: Record<string, string> = overrideToken && !AUTENTICA_POR_COOKIE
        ? { 'Authorization': `Bearer ${overrideToken}` }
        : {};
      const res = await api.post('/auth/2fa/verify-setup', { token }, { headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Código inválido' };
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  /** Código por e-mail para quem está logado e vai desativar o 2FA por e-mail. */
  const requestEmailOtpAutenticado = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.post('/auth/2fa/email/request-otp', {});
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Erro ao enviar o código por e-mail' };
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  const disable2FA = async (senha: string, codigo: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.post('/auth/2fa/disable', { senha, codigo });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Erro ao desativar 2FA' };
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  const regenerateBackupCodes = async (senha: string, codigo: string): Promise<{ ok: boolean; backupCodes?: string[]; error?: string }> => {
    try {
      const res = await api.post('/auth/2fa/regenerate-backup-codes', { senha, codigo });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Erro ao gerar códigos' };
      return { ok: true, backupCodes: data.backupCodes };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  const request2FARecovery = async (email: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      await fetch(`${apiBase}/auth/2fa/request-recovery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      // Always treat as success to prevent user enumeration
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  const verify2FARecovery = async (token: string, senha: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(`${apiBase}/auth/2fa/verify-recovery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, senha }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Erro ao verificar recuperação' };
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  const requestEmailOtp = async (): Promise<{ ok: boolean; error?: string }> => {
    const twoFactorToken = pendingTwoFactorToken.value;
    if (!twoFactorToken) return { ok: false, error: 'Sessão expirada' };
    try {
      const res = await fetch(`${apiBase}/auth/2fa/request-email-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ twoFactorToken }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: false, error: data?.error ?? 'Não foi possível enviar o código' };
      }
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  const verify2FA = async (token: string, method: 'mobile' | 'email' = 'mobile'): Promise<LoginResponse> => {
    const twoFactorToken = pendingTwoFactorToken.value;
    if (!twoFactorToken) return { success: false, error: 'Sessão de 2FA expirada, faça login novamente' };
    isLoading.value = true;
    error.value = null;
    try {
      const deviceInfo = getDeviceInfo();
      const res = await fetch(`${apiBase}/auth/2fa/verify-login`, {
        method: 'POST',
        // O cookie da sessão é gravado nesta resposta (A07-2): sem 'include' o
        // navegador o descartaria quando a API está em outro subdomínio.
        credentials: CREDENCIAIS_DA_SESSAO,
        headers: {
          'Content-Type': 'application/json',
          'x-device-info': JSON.stringify({
            user_agent:         deviceInfo.user_agent,
            device_type:        deviceInfo.device_type,
            screen_resolution:  deviceInfo.screen_resolution,
            screen_color_depth: deviceInfo.screen_color_depth,
            pixel_ratio:        deviceInfo.pixel_ratio,
            fingerprint_hash:   deviceInfo.fingerprint_hash,
          }),
        },
        body: JSON.stringify({ twoFactorToken, token, method }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        error.value = data?.error ?? 'Código 2FA inválido';
        return { success: false, error: error.value as string };
      }
      pendingTwoFactorEmail.value = null;
      pendingTwoFactorToken.value = null;
      // Hold in pending state — Login.vue will commit after the trust prompt
      pendingSessionToken.value = AUTENTICA_POR_COOKIE ? SENTINELA_COOKIE : data.sessionToken;
      pendingUser.value  = (data.user as User) ?? null;
      pendingIsAdmin.value = data.isAdmin === true;
      pendingHasLegalAccess.value = data.hasLegalAccess === true;
      pendingHasModerationAccess.value = data.hasModerationAccess === true;
      pendingHasMensalidadesAccess.value = data.hasMensalidadesAccess === true;
      return { success: true, deviceAlreadyTrusted: data.deviceAlreadyTrusted === true };
    } catch {
      error.value = 'Erro de conexão';
      return { success: false, error: 'Erro de conexão' };
    } finally {
      isLoading.value = false;
    }
  };

  const trustDevice = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.post('/auth/trust-device');
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: false, error: data?.error ?? 'Erro ao confiar no dispositivo' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão' };
    }
  };

  const commitPendingSession = (): void => {
    if (!pendingSessionToken.value) return;
    sessionToken.value = pendingSessionToken.value;
    user.value = pendingUser.value;
    isAdmin.value = pendingIsAdmin.value;
    hasLegalAccess.value = pendingHasLegalAccess.value;
    hasModerationAccess.value = pendingHasModerationAccess.value;
    hasMensalidadesAccess.value = pendingHasMensalidadesAccess.value;
    // Cookie-only (prod): não persiste o token (sessão no cookie httpOnly).
    if (!AUTENTICA_POR_COOKIE) localStorage.setItem('sessionToken', pendingSessionToken.value);
    // Mesmo motivo do login direto: a assinatura de push segue a conta atual.
    void renovarPushSeAtivo();
    recarregarPermissoes();
    pendingSessionToken.value = null;
    pendingUser.value = null;
    pendingIsAdmin.value = false;
    pendingHasLegalAccess.value = false;
    pendingHasModerationAccess.value = false;
    pendingHasMensalidadesAccess.value = false;
    requiresPasswordChange.value = false;
    if (user.value) identifyUser(user.value.id, user.value.email, user.value.nome);
  };

  // ── Consent management ────────────────────────────────────────────────────

  const refreshConsentStatus = async (): Promise<void> => {
    try {
      const res = await api.get('/terms/consent-status');
      if (res.ok) consentStatus.value = await res.json();
    } catch { /* non-fatal */ }
  };

  /** Desfaz o pedido de exclusão dentro da carência (D57). */
  const cancelarExclusao = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.post('/auth/me/exclusao/cancelar', {});
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Não foi possível cancelar a exclusão' };
      exclusaoPendente.value = null;
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  /**
   * Um clique aceita Termos de Uso e Política de Privacidade. Manda só os ids
   * pendentes (ou os dois); no servidor cada documento vira a sua própria
   * linha de aceite, com IP, navegador e hash do texto.
   */
  const aceitarDocumentos = async (ids: { termosId?: string | null; politicaId?: string | null }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await api.post('/terms/sign', ids);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data?.error ?? 'Erro ao aceitar os documentos' };
      await refreshConsentStatus();
      return { ok: true };
    } catch { return { ok: false, error: 'Erro de conexão' }; }
  };

  // Return reactive state and actions
  return {
    // Readonly state
    sessionToken: readonly(sessionToken),
    user: readonly(user),
    isLoading: readonly(isLoading),
    error: readonly(error),
    isAuthenticated,
    isAdmin: readonly(isAdmin),
    hasLegalAccess: readonly(hasLegalAccess),
    hasModerationAccess: readonly(hasModerationAccess),
    hasMensalidadesAccess: readonly(hasMensalidadesAccess),
    requiresPasswordChange: readonly(requiresPasswordChange),
    
    // Actions
    login,
    loginComGoogle,
    register,
    logout,
    checkAuth,
    requestPasswordReset,
    clearError,
    atualizarFoto,
    emailNaoVerificado,
    reenviarVerificacao,
    clearRequiresPasswordChange,
    commitPendingSession,
    verify2FA,
    trustDevice,
    get2FAStatus,
    setup2FA,
    verifySetup2FA,
    disable2FA,
    regenerateBackupCodes,
    request2FARecovery,
    verify2FARecovery,
    enableEmail2FA,
    disableEmail2FA,
    requestEmailOtpAutenticado,
    pendingSessionToken: readonly(pendingSessionToken),
    pendingTwoFactorEmail: readonly(pendingTwoFactorEmail),
    pendingTwoFactorMethods: readonly(pendingTwoFactorMethods),
    requestEmailOtp,
    apiBase,
    consentStatus: readonly(consentStatus),
    refreshConsentStatus,
    aceitarDocumentos,
    exclusaoPendente,
    cancelarExclusao,
  };
});
