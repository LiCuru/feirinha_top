"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RealtimeBus = void 0;
const events_1 = require("events");
class Bus {
    constructor() {
        this.emitter = new events_1.EventEmitter();
        // Many SSE clients per user are allowed (web tab + phone + …). Disable the
        // 10-listener warning instead of pretending we have a fixed cap.
        this.emitter.setMaxListeners(0);
    }
    /** Register a per-user listener; returns an unsubscribe function. */
    subscribe(usuarioId, listener) {
        this.emitter.on(usuarioId, listener);
        return () => this.emitter.off(usuarioId, listener);
    }
    /** Push an event to every stream currently subscribed for `usuarioId`. */
    emit(usuarioId, event, data) {
        if (!usuarioId)
            return;
        this.emitter.emit(usuarioId, { event, data });
    }
    /** Active stream count for a user (mostly useful for tests/observability). */
    listenerCount(usuarioId) {
        return this.emitter.listenerCount(usuarioId);
    }
}
exports.RealtimeBus = new Bus();
//# sourceMappingURL=realtimeBus.js.map