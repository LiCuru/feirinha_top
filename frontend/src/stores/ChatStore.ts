import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../utils/api';
import { on as onRealtime } from '../utils/realtime';

/**
 * Chat (Phase 11b/c). The list of threads + the currently-open thread's
 * messages.
 *
 * ESCOPO (2026-10-05): o chat interno é o LIVRO DE OCORRÊNCIAS do pedido — a
 * conversa de Compras/Vendas feitas que a moderação lê em contestação,
 * devolução e denúncia. A pré-venda ("tem amanhã?") vai para o WhatsApp de
 * quem vende quando há número público (ProdutoCard.falarComVendedor); o chat
 * só a recebe como reserva, sem número. Não cresce como mensageiro: sem
 * "digitando", áudio, foto ou grupos. New messages arrive via the realtime singleton; when one targets
 * the open thread the message is appended in-place, otherwise the totals on
 * the threads list bump so the UI can surface a badge.
 *
 * `openCompra(compraId)` is the canonical entry point used by the "Conversar"
 * buttons in `Mercado.vue`: it `getOrCreate`s the thread, loads its history,
 * marks it read, and returns the thread so the caller can show the modal.
 */

export interface Conversa {
    id: string;
    compra_id: string | null;
    outro_participante: { id: string; nome?: string | null; username_slug?: string | null } | null;
    last_message_at: string | null;
    ultima_mensagem?: { id: string; corpo: string; do_outro: boolean; created_at: string } | null;
    nao_lidas?: number;
}

export interface Mensagem {
    id: string;
    conversa_id: string;
    remetente: { id: string; nome?: string | null; username_slug?: string | null } | null;
    corpo: string;
    lida: boolean;
    created_at: string;
    deleted?: boolean;
}

export const useChatStore = defineStore('chat', () => {
    const conversas = ref<Conversa[]>([]);
    const unreadTotal = ref(0);
    const loadingConversas = ref(false);

    const currentConversa = ref<Conversa | null>(null);
    const currentMensagens = ref<Mensagem[]>([]); // newest first (matches API)
    const loadingMensagens = ref(false);
    const sending = ref(false);

    let realtimeWired = false;

    async function refreshUnread() {
        try {
            const r = await api.get('/auth/conversas/mensagens/count');
            if (r.ok) {
                const d = await r.json();
                unreadTotal.value = Number(d?.unread ?? 0);
            }
        } catch { /* silent */ }
    }

    async function refreshConversas() {
        loadingConversas.value = true;
        try {
            const r = await api.get('/auth/conversas');
            if (r.ok) conversas.value = await r.json();
        } catch { /* silent */ }
        finally { loadingConversas.value = false; }
    }

    /** Open the chat for an order: get-or-create the thread + load messages. */
    async function openCompra(compraId: string): Promise<Conversa | null> {
        const r = await api.get(`/auth/compras/${compraId}/conversa`);
        if (!r.ok) return null;
        const conv: Conversa = await r.json();
        currentConversa.value = conv;
        await loadMensagens(conv.id);
        return conv;
    }

    /**
     * Open a direct (orderless) thread with a seller — "Falar com o vendedor" on
     * a product card. Get-or-create the thread + load messages.
     */
    async function openComVendedor(vendedorId: string): Promise<Conversa | null> {
        const r = await api.get(`/auth/vendedores/${vendedorId}/conversa`);
        if (!r.ok) return null;
        const conv: Conversa = await r.json();
        currentConversa.value = conv;
        await loadMensagens(conv.id);
        if (!conversas.value.find((x) => x.id === conv.id)) refreshConversas().catch(() => null);
        return conv;
    }

    /**
     * Open an existing thread by its conversa id. Works for BOTH order-bound and
     * orderless conversations (the chat list's rows), which `openCompra` can't do
     * because it keys on compra_id (null for direct chats). Looks the row up in
     * the already-loaded list, falling back to a refresh if needed.
     */
    async function openConversaById(conversaId: string): Promise<Conversa | null> {
        let conv = conversas.value.find((x) => x.id === conversaId) ?? null;
        if (!conv) {
            await refreshConversas();
            conv = conversas.value.find((x) => x.id === conversaId) ?? null;
        }
        if (!conv) return null;
        currentConversa.value = conv;
        await loadMensagens(conv.id);
        return conv;
    }

    /** Soft-delete one of my own messages (server enforces sender + 15 min). */
    async function deleteMensagem(mensagemId: string): Promise<boolean> {
        const conv = currentConversa.value;
        if (!conv) return false;
        const r = await api.delete(`/auth/conversas/${conv.id}/mensagens/${mensagemId}`);
        if (!r.ok) return false;
        currentMensagens.value = currentMensagens.value.map((x) =>
            x.id === mensagemId ? { ...x, deleted: true, corpo: '' } : x,
        );
        const c = conversas.value.find((x) => x.id === conv.id);
        if (c?.ultima_mensagem?.id === mensagemId) c.ultima_mensagem.corpo = '🚫 mensagem removida';
        return true;
    }

    async function loadMensagens(conversaId: string) {
        loadingMensagens.value = true;
        try {
            const r = await api.get(`/auth/conversas/${conversaId}/mensagens?limit=50`);
            if (r.ok) {
                currentMensagens.value = await r.json();
                // The list endpoint already marks counterpart messages read; sync
                // the thread badge so this thread drops from the unread total.
                const c = conversas.value.find((x) => x.id === conversaId);
                if (c?.nao_lidas) {
                    unreadTotal.value = Math.max(0, unreadTotal.value - c.nao_lidas);
                    c.nao_lidas = 0;
                }
            }
        } catch { /* silent */ }
        finally { loadingMensagens.value = false; }
    }

    async function send(corpo: string): Promise<boolean> {
        if (!currentConversa.value) return false;
        const trimmed = corpo.trim();
        if (!trimmed) return false;
        sending.value = true;
        try {
            const r = await api.post(`/auth/conversas/${currentConversa.value.id}/mensagens`, { corpo: trimmed });
            if (!r.ok) return false;
            const m: Mensagem = await r.json();
            // API gives us newest-first; new sends prepend.
            currentMensagens.value = [m, ...currentMensagens.value];
            const c = conversas.value.find((x) => x.id === currentConversa.value!.id);
            if (c) {
                c.last_message_at = m.created_at;
                c.ultima_mensagem = { id: m.id, corpo: m.corpo, do_outro: false, created_at: m.created_at };
            }
            return true;
        } catch { return false; }
        finally { sending.value = false; }
    }

    function closeCurrent() {
        currentConversa.value = null;
        currentMensagens.value = [];
    }

    function init() {
        if (realtimeWired) return;
        realtimeWired = true;
        onRealtime('mensagem', (payload: { conversa_id: string; mensagem: Mensagem }) => {
            // If the recipient has the thread open, append live; otherwise nudge
            // the list-side counters so the chat icon shows the new unread.
            if (currentConversa.value?.id === payload.conversa_id) {
                currentMensagens.value = [payload.mensagem, ...currentMensagens.value];
                // Mark it read on the server side because the user is looking at it.
                api.post(`/auth/conversas/${payload.conversa_id}/ler`, {}).catch(() => null);
            } else {
                unreadTotal.value += 1;
                const c = conversas.value.find((x) => x.id === payload.conversa_id);
                if (c) {
                    c.last_message_at = payload.mensagem.created_at;
                    c.ultima_mensagem = {
                        id: payload.mensagem.id,
                        corpo: payload.mensagem.corpo,
                        do_outro: true,
                        created_at: payload.mensagem.created_at,
                    };
                    c.nao_lidas = (c.nao_lidas ?? 0) + 1;
                } else {
                    // Thread we hadn't loaded yet — refresh in the background.
                    refreshConversas().catch(() => null);
                }
            }
        });
        // The other side deleted a message → reflect it live if the thread is open.
        onRealtime('mensagem_deletada', (payload: { conversa_id: string; mensagem_id: string }) => {
            if (currentConversa.value?.id === payload.conversa_id) {
                currentMensagens.value = currentMensagens.value.map((x) =>
                    x.id === payload.mensagem_id ? { ...x, deleted: true, corpo: '' } : x,
                );
            }
        });
    }

    function reset() {
        conversas.value = [];
        unreadTotal.value = 0;
        currentConversa.value = null;
        currentMensagens.value = [];
    }

    return {
        conversas, unreadTotal, loadingConversas,
        currentConversa, currentMensagens, loadingMensagens, sending,
        refreshUnread, refreshConversas, openCompra, openComVendedor, openConversaById, loadMensagens, send, deleteMensagem, closeCurrent,
        init, reset,
    };
});
