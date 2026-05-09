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
  posthog.init(KEY, {
    api_host: HOST,
    person_profiles: 'identified_only',
    capture_pageview: false,
    autocapture: true,
  })
  initialized = true
}

export function identifyUser(id: string | number, email: string, nome?: string | null): void {
  if (!initialized) return
  posthog.identify(String(id), { email, ...(nome ? { nome } : {}) })
}

export function resetUser(): void {
  if (!initialized) return
  posthog.reset()
}

export function capturePageview(path: string): void {
  if (!initialized) return
  posthog.capture('$pageview', { $current_url: window.location.origin + path })
}

export function captureEvent(name: string, props?: Record<string, unknown>): void {
  if (!initialized) return
  posthog.capture(name, props)
}
