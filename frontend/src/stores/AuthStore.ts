import { defineStore } from 'pinia'
import { ref, computed, readonly } from 'vue'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { getDeviceInfo, clearDeviceInfoCache } from '../utils/api'

export interface User {
  id: number;
  nome: string;
  email: string;
}

export interface LoginResponse {
  success: boolean;
  sessionToken?: string;
  user?: User;
  error?: string;
  requiresPasswordChange?: boolean;
}

export interface RegisterResponse {
  success: boolean;
  user?: User;
  error?: string;
}

export const useAuthStore = defineStore('auth', () => {
  // State
  const sessionToken = ref<string | null>(localStorage.getItem('sessionToken'))
  const user = ref<User | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const apiBase = ENDERECO_DE_REDE_DA_API

  const isAdmin = ref(false)
  const requiresPasswordChange = ref(false)
  // Holds the session token when a password change is required before full login
  const pendingSessionToken = ref<string | null>(null)
  const pendingUser = ref<User | null>(null)
  const pendingIsAdmin = ref(false)

  // Computed
  const isAuthenticated = computed(() => !!sessionToken.value && !!user.value)

  // Actions
  const login = async (email: string, senha: string): Promise<LoginResponse> => {
    isLoading.value = true;
    error.value = null;
    
    try {
      // Pre-warm the cache so login and all subsequent requests share the same fingerprint.
      clearDeviceInfoCache();
      const deviceInfo = await getDeviceInfo();

      const response = await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/login`, {
        method: 'POST',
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
        body: JSON.stringify({ email, senha }),
      });

  // Use a typed structure with optional known fields to avoid 'any'
  let data: { sessionToken?: string; user?: User; error?: string; raw?: string; isAdmin?: boolean; requiresPasswordChange?: boolean } = {};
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

      if (response.ok && data.sessionToken) {
        if (data.requiresPasswordChange === true) {
          // Hold token without authenticating — App.vue must stay on the login screen
          pendingSessionToken.value = data.sessionToken;
          pendingUser.value = (data.user as User) ?? null;
          pendingIsAdmin.value = data.isAdmin === true;
          requiresPasswordChange.value = true;
          return { success: true, requiresPasswordChange: true };
        }
        sessionToken.value = data.sessionToken;
        if (data.user) {
          user.value = data.user as User;
        }
        isAdmin.value = data.isAdmin === true;
        requiresPasswordChange.value = false;
        localStorage.setItem('sessionToken', data.sessionToken);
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

  const register = async (nome: string, email: string, senha: string): Promise<RegisterResponse> => {
    isLoading.value = true;
    error.value = null;
    
    try {
      const response = await fetch(`${ENDERECO_DE_REDE_DA_API}/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ nome, email, senha }),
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

  const logout = async (): Promise<void> => {
    if (!sessionToken.value) return;

    isLoading.value = true;
    
    try {
      // Call logout endpoint if we have a session token
      if (sessionToken.value) {
        await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${sessionToken.value}`,
          },
        });
      }
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      sessionToken.value = null;
      user.value = null;
      isAdmin.value = false;
      localStorage.removeItem('sessionToken');
      clearDeviceInfoCache();
      isLoading.value = false;
    }
  };

  const checkAuth = async (): Promise<void> => {
    const token = localStorage.getItem('sessionToken');
    if (!token) {
      sessionToken.value = null;
      user.value = null;
      return;
    }

    isLoading.value = true;
    
    try {
      const deviceInfo = await getDeviceInfo();

      const response = await fetch(`${ENDERECO_DE_REDE_DA_API}/auth/me`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-device-info': JSON.stringify({
            user_agent:         deviceInfo.user_agent,
            device_type:        deviceInfo.device_type,
            screen_resolution:  deviceInfo.screen_resolution,
            screen_color_depth: deviceInfo.screen_color_depth,
            pixel_ratio:        deviceInfo.pixel_ratio,
          }),
        },
      });

      if (response.ok) {
        const data = await response.json();
        sessionToken.value = token;
        user.value = data.user;
        isAdmin.value = data.isAdmin === true;
      } else {
        sessionToken.value = null;
        user.value = null;
        isAdmin.value = false;
        localStorage.removeItem('sessionToken');
      }
    } catch (err) {
      console.error('Auth check error:', err);
      sessionToken.value = null;
      user.value = null;
      isAdmin.value = false;
      localStorage.removeItem('sessionToken');
    } finally {
      isLoading.value = false;
    }
  };

  const clearError = (): void => {
    error.value = null;
  };

  const clearRequiresPasswordChange = (): void => {
    requiresPasswordChange.value = false;
  };

  const commitPendingSession = (): void => {
    if (!pendingSessionToken.value) return;
    sessionToken.value = pendingSessionToken.value;
    user.value = pendingUser.value;
    isAdmin.value = pendingIsAdmin.value;
    localStorage.setItem('sessionToken', pendingSessionToken.value);
    pendingSessionToken.value = null;
    pendingUser.value = null;
    pendingIsAdmin.value = false;
    requiresPasswordChange.value = false;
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
    requiresPasswordChange: readonly(requiresPasswordChange),
    
    // Actions
    login,
    register,
    logout,
    checkAuth,
    requestPasswordReset,
    clearError,
    clearRequiresPasswordChange,
    commitPendingSession,
    pendingSessionToken: readonly(pendingSessionToken),
    apiBase
  };
});
