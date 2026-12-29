/**
 * API utility for making authenticated requests with device info
 */

import { collectDeviceInfo, type DeviceInfo } from './deviceInfo';
import { getGrupoContextoId } from '../stores/GrupoContexto';
import ENDERECO_DE_REDE_DA_API, { AUTENTICA_POR_COOKIE } from '../environment/environment';
import { pedirConfirmacao } from './confirmacaoDuasEtapas';

interface RequestOptions extends RequestInit {
  includeDeviceInfo?: boolean;
  /** Não abrir a janela de confirmação em duas etapas (uso da própria janela e da repetição). */
  semConfirmacao?: boolean;
}

// Cache the device info after the first collection so every request sends
// exactly the same fingerprint that was used at login time.
// collectDeviceInfo() is now synchronous so no Promise indirection is needed.
let cachedDeviceInfo: DeviceInfo | null = null;

export function getDeviceInfo(): DeviceInfo {
  if (!cachedDeviceInfo) cachedDeviceInfo = collectDeviceInfo();
  return cachedDeviceInfo;
}

/**
 * Código do aparelho conhecido, só no desenvolvimento (ver apiRequest). Fica
 * no navegador mesmo depois de sair da conta: é ele que diz ao servidor "este
 * navegador já entrou certo nesta conta". O armazenamento pode falhar (aba
 * anônima, dados bloqueados); aí o navegador só segue "desconhecido".
 */
const CHAVE_APARELHO = 'feirinha.aparelho';
function lerAparelhoLocal(): string | null {
  try { return localStorage.getItem(CHAVE_APARELHO); } catch { return null; }
}
function guardarAparelhoLocal(token: string) {
  try { localStorage.setItem(CHAVE_APARELHO, token); } catch { /* segue desconhecido */ }
}

/** Call this at login time to bust the cache so the next collection is fresh. */
export function clearDeviceInfoCache() {
  cachedDeviceInfo = null;
}

/**
 * Makes an authenticated API request with device information headers
 */
export async function apiRequest(
  endpoint: string,
  options: RequestOptions = {}
): Promise<Response> {
  // Cookie-only (produção): o token NÃO fica no localStorage nem vai como
  // Bearer — a sessão viaja no cookie httpOnly (credentials:'include' abaixo).
  // Dev: continua o token do localStorage (túneis cross-site não enviam cookie).
  const token = AUTENTICA_POR_COOKIE ? null : localStorage.getItem('sessionToken');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  // Multipart: o browser precisa montar o boundary sozinho — Content-Type
  // manual quebraria o parse no servidor.
  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Lens: when the user is acting as a grupo, every request carries the
  // context header. Endpoints that support the lens serve/write the grupo's
  // data (authorized server-side); everything else ignores it.
  const grupoCtx = getGrupoContextoId();
  if (grupoCtx && !headers['x-grupo-contexto']) {
    headers['x-grupo-contexto'] = grupoCtx;
  }

  // Aparelho conhecido (D109). Em produção o código viaja num cookie httpOnly
  // e este trecho não faz nada. No desenvolvimento por túnel o cookie não
  // atravessa: o código fica no armazenamento local e vai neste cabeçalho.
  if (!AUTENTICA_POR_COOKIE && !headers['x-aparelho']) {
    const aparelho = lerAparelhoLocal();
    if (aparelho) headers['x-aparelho'] = aparelho;
  }

  // Send the cached device fingerprint as the x-device-info JSON header that
  // sessionAuth uses for fingerprint verification.
  if (options.includeDeviceInfo !== false) {
    const deviceInfo = getDeviceInfo();
    headers['x-device-info'] = JSON.stringify({
      user_agent:         deviceInfo.user_agent,
      device_type:        deviceInfo.device_type,
      screen_resolution:  deviceInfo.screen_resolution,
      screen_color_depth: deviceInfo.screen_color_depth,
      pixel_ratio:        deviceInfo.pixel_ratio,
    });
  }

  const url = endpoint.startsWith('http')
    ? endpoint
    : `${ENDERECO_DE_REDE_DA_API}${endpoint}`;

  const { semConfirmacao, ...opcoesDoFetch } = options;
  const response = await fetch(url, {
    ...opcoesDoFetch,
    headers,
    // Cookie-only manda o cookie httpOnly da sessão junto (same-site em prod).
    // Em dev fica no default ('same-origin') — a auth é o Bearer, não o cookie.
    credentials: AUTENTICA_POR_COOKIE ? 'include' : (options.credentials ?? 'same-origin'),
  });

  // Depois de um login certo (ou da troca da própria senha) o servidor de
  // desenvolvimento devolve o código do aparelho conhecido neste cabeçalho.
  if (!AUTENTICA_POR_COOKIE) {
    const novo = response.headers?.get?.('x-aparelho');
    if (novo) guardarAparelhoLocal(novo);
  }

  // D166: o pedido para vender ou a criação do grupo ligou o 2FA da conta.
  const ligado = response.headers?.get?.('x-dois-fatores-ligado');
  if (ligado) window.dispatchEvent(new CustomEvent('app:dois-fatores-ligado', { detail: ligado }));

  // When the server signals that the user must accept the latest Termos /
  // Política, dispatch a global event so the app can route to the consent gate.
  if (response.status === 403) {
    try {
      const cloned = response.clone();
      const body = await cloned.json();
      if (body?.code === 'CONSENT_REQUIRED') {
        window.dispatchEvent(new CustomEvent('app:consent-required'));
      }
      // Conta com exclusão pedida (carência de 30 dias): só a tela de cancelar.
      if (body?.code === 'ACCOUNT_DELETION_PENDING') {
        window.dispatchEvent(new CustomEvent('app:exclusao-pendente', { detail: body?.details ?? null }));
      }
      // D166: a ação pede um código da verificação em duas etapas. A janela
      // abre, a pessoa confirma, e o MESMO pedido é repetido uma vez — quem
      // chamou recebe a resposta da repetição e nem fica sabendo.
      if (body?.code === 'CONFIRMACAO_EXIGIDA' && !semConfirmacao) {
        if (await pedirConfirmacao(body?.confirmacao)) {
          return apiRequest(endpoint, { ...options, semConfirmacao: true });
        }
      }
      // D166: a ação exige senha e a conta (entrou pelo Google) não tem.
      if (body?.code === 'SENHA_NAO_CADASTRADA') {
        window.dispatchEvent(new CustomEvent('app:senha-nao-cadastrada', { detail: body?.error ?? null }));
      }
      // D165: alterar o que já está preenchido pede 2FA cadastrado. Um aviso
      // só, igual em todas as telas de configuração (ver main.ts).
      if (body?.code === 'DOIS_FATORES_EXIGIDO') {
        window.dispatchEvent(new CustomEvent('app:dois-fatores-exigido', { detail: body?.error ?? null }));
      }
    } catch { /* not JSON or no body — ignore */ }
  }

  return response;
}

/**
 * Convenience methods for common HTTP verbs
 */
export const api = {
  get: (endpoint: string, options?: RequestOptions) =>
    apiRequest(endpoint, { ...options, method: 'GET' }),
  
  post: (endpoint: string, body?: any, options?: RequestOptions) =>
    apiRequest(endpoint, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    }),
  
  /** POST multipart (FormData) — uploads autenticados (documentos, comprovantes). */
  postForm: async (endpoint: string, form: FormData, options?: RequestOptions) => {
    try {
      return await apiRequest(endpoint, { ...options, method: 'POST', body: form });
    } catch (e) {
      const { reportarFalhaDeUpload } = await import('./diagnosticoUpload');
      const f = form.get('file');
      reportarFalhaDeUpload(`postForm ${endpoint}`, e, f instanceof Blob ? f : null);
      throw e;
    }
  },

  /** PUT multipart (FormData) — credenciais da conta bancária com certificado (2026-10-21). */
  putForm: (endpoint: string, form: FormData, options?: RequestOptions) =>
    apiRequest(endpoint, { ...options, method: 'PUT', body: form }),

  put: (endpoint: string, body?: any, options?: RequestOptions) =>
    apiRequest(endpoint, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    }),
  
  patch: (endpoint: string, body?: any, options?: RequestOptions) =>
    apiRequest(endpoint, {
      ...options,
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    }),
  
  delete: (endpoint: string, options?: RequestOptions) =>
    apiRequest(endpoint, { ...options, method: 'DELETE' }),
};
