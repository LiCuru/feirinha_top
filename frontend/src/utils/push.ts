import { api } from './api'

/**
 * Web Push do lado do navegador: assinar, renovar e desligar.
 *
 * O caso de uso que motivou tudo: o vendedor está na roça e o comprador anexa
 * um comprovante — sem push, o pedido fica parado até alguém abrir o site; a
 * latência da baixa é o gargalo do Pix manual. Com push, vira minutos.
 *
 * Só funciona com o app servido em HTTPS (ou localhost) e, no iPhone, com o
 * PWA instalado — as mesmas condições do service worker.
 */

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

export function pushSuportado(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function pushPermissao(): NotificationPermission | 'unsupported' {
  return pushSuportado() ? Notification.permission : 'unsupported'
}

/**
 * Os avisos estão LIGADOS neste navegador? Permissão concedida E assinatura
 * de push existente — é o que a seção Notificações das Configurações mostra.
 * Quem desligou por lá continua com a permissão do navegador concedida, só
 * sem assinatura. Sem service worker pronto em 3s (ambiente sem SW), responde
 * "desligado" em vez de ficar esperando para sempre.
 */
export async function pushAtivoNesteAparelho(): Promise<boolean> {
  if (!pushSuportado() || Notification.permission !== 'granted') return false
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ])
    return !!reg && !!(await reg.pushManager.getSubscription())
  } catch { return false }
}

async function registrarNoServidor(sub: PushSubscription): Promise<boolean> {
  const resp = await api.post('/auth/push/subscribe', { subscription: sub.toJSON() })
  return resp.ok
}

/**
 * Pede permissão (se preciso) e assina o push deste navegador.
 * Retorna 'ok' | 'negado' | 'erro'. Chamar SEMPRE a partir de um gesto do
 * usuário (toque no botão) — pedido de permissão fora de gesto é o caminho
 * mais curto para um bloqueio permanente.
 */
export async function ativarPush(): Promise<'ok' | 'negado' | 'erro'> {
  if (!pushSuportado()) return 'erro'
  try {
    const perm = await Notification.requestPermission()
    if (perm !== 'granted') return 'negado'
    const reg = await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    if (!sub) {
      const resp = await api.get('/auth/push/vapid-key')
      if (!resp.ok) return 'erro'
      const { public_key } = await resp.json()
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(public_key) as BufferSource,
      })
    }
    return (await registrarNoServidor(sub)) ? 'ok' : 'erro'
  } catch {
    return 'erro'
  }
}

/**
 * Renovação silenciosa no boot do app: se a permissão JÁ está concedida,
 * garante que a assinatura atual deste navegador está registrada para o
 * usuário logado (browsers rotacionam endpoints; login pode ter trocado de
 * dono). Nunca pede permissão — só re-registra o que já existe.
 */
export async function renovarPushSeAtivo(): Promise<void> {
  if (!pushSuportado() || Notification.permission !== 'granted') return
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) await registrarNoServidor(sub)
  } catch { /* melhor esforço — sem push até a próxima visita */ }
}

/** Desliga os avisos deste navegador (remove a assinatura local e no servidor). */
export async function desativarPush(): Promise<void> {
  if (!pushSuportado()) return
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    const endpoint = sub.endpoint
    await sub.unsubscribe()
    await api.delete('/auth/push/subscribe', { body: JSON.stringify({ endpoint }) })
  } catch { /* melhor esforço */ }
}
