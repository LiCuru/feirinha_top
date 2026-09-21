/**
 * Realtime client (Phase 11c). Owns the single authenticated `EventSource`
 * connection to `/auth/stream` for the lifetime of the session, and dispatches
 * incoming events (`notificacao`, `mensagem`) to whichever stores subscribed.
 *
 * Why not a Pinia store? — the connection is a *singleton shared resource*; the
 * stores (notifications, chat) consume it. Keeping it as a plain module avoids
 * the boilerplate of a Pinia store that holds a non-serializable EventSource.
 *
 * EventSource can't set custom headers, so the session token is appended as
 * `?token=` (matched by the backend `authenticateStream` middleware).
 *
 * Failure mode — if EventSource never connects (or repeatedly errors), the
 * stores still work via plain polling because they fetch `/count` and `/list`
 * on demand. Realtime is an upgrade, not a requirement.
 */

import ENDERECO_DE_REDE_DA_API, { AUTENTICA_POR_COOKIE } from '../environment/environment';

type EventName = 'notificacao' | 'mensagem' | 'mensagem_deletada';
type Handler = (data: any) => void;

let source: EventSource | null = null;
let connectedToken: string | null = null;
const handlers: Record<EventName, Set<Handler>> = {
    notificacao: new Set(),
    mensagem: new Set(),
    mensagem_deletada: new Set(),
};

/**
 * Open (or reuse) the SSE connection for the given session token. Safe to call
 * many times — only one EventSource is opened per token; switching tokens
 * (re-login) tears the old one down first.
 */
export function ensureConnection(token: string | null): void {
    if (!token) {
        disconnect();
        return;
    }
    if (source && connectedToken === token) return;
    disconnect();

    // Cookie-only (prod): `token` é só a sentinela ('cookie'), não um segredo —
    // conecta com o cookie httpOnly (withCredentials), sem ?token= na URL. O
    // authenticateStream do backend já lê o cookie. Dev: token real via ?token=.
    const url = AUTENTICA_POR_COOKIE
        ? `${ENDERECO_DE_REDE_DA_API}/auth/stream`
        : `${ENDERECO_DE_REDE_DA_API}/auth/stream?token=${encodeURIComponent(token)}`;
    try {
        source = new EventSource(url, AUTENTICA_POR_COOKIE ? { withCredentials: true } : undefined);
    } catch (e) {
        console.error('EventSource não pôde ser aberto:', e);
        source = null;
        return;
    }
    connectedToken = token;

    source.addEventListener('notificacao',       (e) => dispatch('notificacao',       (e as MessageEvent).data));
    source.addEventListener('mensagem',          (e) => dispatch('mensagem',          (e as MessageEvent).data));
    source.addEventListener('mensagem_deletada', (e) => dispatch('mensagem_deletada', (e as MessageEvent).data));
    // Native error handling is just for logs — EventSource auto-reconnects on
    // transport errors. A persistent 401 means the token went bad; clean up.
    source.addEventListener('error', () => {
        if (source && source.readyState === EventSource.CLOSED) {
            connectedToken = null;
            source = null;
        }
    });
}

/** Tear down the connection (call on logout). */
export function disconnect(): void {
    if (source) {
        try { source.close(); } catch { /* ignore */ }
    }
    source = null;
    connectedToken = null;
}

/** Subscribe to an event; returns an unsubscribe function. */
export function on(event: EventName, handler: Handler): () => void {
    handlers[event].add(handler);
    return () => handlers[event].delete(handler);
}

function dispatch(event: EventName, raw: string): void {
    let parsed: any = null;
    try { parsed = JSON.parse(raw); } catch { parsed = raw; }
    for (const h of handlers[event]) {
        try { h(parsed); } catch (e) { console.error(`Handler de ${event} falhou:`, e); }
    }
}
