import posthog from 'posthog-js'

const KEY  = import.meta.env.VITE_POSTHOG_KEY  as string | undefined
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || 'https://us.i.posthog.com'

let initialized = false

export function initPostHog(): void {
  if (initialized) return
  if (!KEY || KEY === 'undefined') {
    console.info('[posthog] VITE_POSTHOG_KEY not set — analytics disabled.')
    return
  }
  // Postura de privacidade: nada de captura automática de cliques/textos nem
  // gravação de sessão — as telas mostram CPF, chave Pix, comprovantes e
  // documentos de identidade, e o DOM capturado iria para um terceiro. Só os
  // eventos que o código envia de propósito (pageview sem query, captureEvent).
  posthog.init(KEY, {
    api_host: HOST,
    person_profiles: 'identified_only',
    capture_pageview: false,
    autocapture: false,
    disable_session_recording: true,
    // Cinto e suspensório: qualquer URL que o SDK anexe sai sem query/hash
    // (as telas de reset, verificação e recuperação levam `?token=`).
    sanitize_properties: (props) => {
      for (const k of ['$current_url', '$referrer', '$initial_referrer', '$pathname']) {
        if (typeof props[k] === 'string') props[k] = semQuery(props[k])
      }
      return props
    },
  })
  initialized = true
}

/** URL/caminho sem query nem hash — é onde moram os tokens de uso único. */
function semQuery(url: string): string {
  return url.split('?')[0]!.split('#')[0]!
}

/**
 * Identifica só pelo id interno. E-mail e nome NÃO vão para o terceiro: o id
 * basta para contar pessoas, e dado pessoal fora do sistema é exposição sem
 * contrapartida. (Os parâmetros ficam na assinatura para não quebrar chamadas.)
 */
export function identifyUser(id: string | number, _email?: string, _nome?: string | null): void {
  if (!initialized) return
  posthog.identify(String(id))
}

export function resetUser(): void {
  if (!initialized) return
  posthog.reset()
}

export function capturePageview(path: string): void {
  if (!initialized) return
  posthog.capture('$pageview', { $current_url: window.location.origin + semQuery(path) })
}

export function captureEvent(name: string, props?: Record<string, unknown>): void {
  if (!initialized) return
  posthog.capture(name, props)
}
