import { EventEmitter } from 'events';

/**
 * In-process pub/sub keyed by usuario_id (Phase 11c). The SSE controller
 * subscribes a user's response stream; marketplace services call `emit` after
 * persisting a notification or chat message to push the payload to whichever
 * sessions of that user happen to be connected to *this* Node instance.
 *
 * Scaling seam: single-instance deploys need nothing more. To go horizontal,
 * wrap `emit` to also `PUBLISH realtime:<userId>` to Redis, and have each
 * instance run a `SUBSCRIBE realtime:*` worker that calls the same `emitter.emit`
 * locally — every SSE stream then receives the event regardless of which node
 * persisted it.
 */
export type RealtimeEventName = 'notificacao' | 'mensagem' | 'mensagem_deletada';

export interface RealtimePayload {
    event: RealtimeEventName;
    data: unknown;
}

class Bus {
    private emitter = new EventEmitter();

    constructor() {
        // Many SSE clients per user are allowed (web tab + phone + …). Disable the
        // 10-listener warning instead of pretending we have a fixed cap.
        this.emitter.setMaxListeners(0);
    }

    /** Register a per-user listener; returns an unsubscribe function. */
    subscribe(usuarioId: string, listener: (payload: RealtimePayload) => void): () => void {
        this.emitter.on(usuarioId, listener);
        return () => this.emitter.off(usuarioId, listener);
    }

    /** Push an event to every stream currently subscribed for `usuarioId`. */
    emit(usuarioId: string, event: RealtimeEventName, data: unknown): void {
        if (!usuarioId) return;
        this.emitter.emit(usuarioId, { event, data });
    }

    /** Active stream count for a user (mostly useful for tests/observability). */
    listenerCount(usuarioId: string): number {
        return this.emitter.listenerCount(usuarioId);
    }
}

export const RealtimeBus = new Bus();
