import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../utils/api';
import { on as onRealtime } from '../utils/realtime';

/**
 * Notificações (Phase 11a/c). Holds the list + unread count and stays live via
 * the realtime singleton — handlers are wired once when the store is first used
 * (`init()`); the bell component calls this on mount.
 *
 * Each notification comes with `url` (the screen the click opens) and `lente`
 * (`'eu'` or a grupo id — the context that screen must be read in), both
 * resolved by the API. The bell opens `url` in `lente`; it deduces nothing.
 */

export interface Notificacao {
    id: string;
    tipo: string;
    titulo: string;
    corpo: string | null;
    ref_tipo: string | null;
    ref_id: string | null;
    dados: any;
    /** `'eu'` ou id do grupo: a lente em que o destino existe. */
    lente: string;
    /** Rota que o clique abre (sem a lente); `null` = sem destino. */
    url: string | null;
    lida: boolean;
    lida_at?: string | null;
    created_at: string;
    autor?: { id: string; username_slug?: string | null; nome?: string | null } | null;
}

export const useNotificacoesStore = defineStore('notificacoes', () => {
    const items = ref<Notificacao[]>([]);
    const unread = ref(0);
    const loading = ref(false);
    let realtimeWired = false;

    async function refreshCount() {
        try {
            const r = await api.get('/auth/notificacoes/count');
            if (r.ok) {
                const d = await r.json();
                unread.value = Number(d?.unread ?? 0);
            }
        } catch { /* offline / not logged in — silent */ }
    }

    async function refreshList() {
        loading.value = true;
        try {
            const r = await api.get('/auth/notificacoes?limit=50');
            if (r.ok) items.value = await r.json();
        } catch { /* idem */ }
        finally { loading.value = false; }
    }

    async function markRead(id: string) {
        const r = await api.post(`/auth/notificacoes/${id}/lida`, {});
        if (r.ok) {
            const n = items.value.find((x) => x.id === id);
            if (n && !n.lida) {
                n.lida = true;
                unread.value = Math.max(0, unread.value - 1);
            }
        }
    }

    async function markAllRead() {
        const r = await api.post('/auth/notificacoes/ler-todas', {});
        if (r.ok) {
            for (const n of items.value) n.lida = true;
            unread.value = 0;
        }
    }

    /** Wire the realtime handler exactly once per store lifetime. */
    function init() {
        if (realtimeWired) return;
        realtimeWired = true;
        onRealtime('notificacao', (payload) => {
            // Prepend the live notification + bump the badge.
            items.value = [payload, ...items.value].slice(0, 100);
            unread.value += 1;
        });
    }

    function reset() {
        items.value = [];
        unread.value = 0;
    }

    return { items, unread, loading, refreshCount, refreshList, markRead, markAllRead, init, reset };
});
