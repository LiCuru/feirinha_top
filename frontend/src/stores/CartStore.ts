import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { api } from '../utils/api'

/**
 * Shared cart state (Phase 6). Persisted to the backend `carrinho_item`
 * table so it survives reloads and re-logins. The store hydrates from
 * `GET /auth/carrinho` on init (called by TopMenu after the auth token is
 * present), write-throughs to `PUT /auth/carrinho/itens/:produtoId` on
 * every `setQuantity`, and uses `DELETE` for explicit removal + clear.
 *
 * Single source of truth: the per-card stepper, the cart modal's per-line
 * stepper, and the count badge all bind to the same `items` array, but the
 * server response after each mutation is the canonical state — we replace
 * `items.value` with whatever the server returned so the local view never
 * drifts (stock clamping, self-buy refusal, concurrent removals, etc. all
 * settle the same way the server saw them).
 */
export interface CartProduto {
    id: string
    titulo: string | null
    preco: number | null
    unidade: string | null
    quantidade_disponivel: number
    vendedor: { id: string; username_slug: string | null; nome: string | null } | null
}

export interface CartItem {
    produto: CartProduto
    quantidade: number
}

export const useCartStore = defineStore('cart', () => {
    const items = ref<CartItem[]>([])
    const showModal = ref(false)
    const hydrated = ref(false)
    const syncing = ref(false)

    const cartCount = computed(() => items.value.reduce((s, i) => s + i.quantidade, 0))
    const cartTotal = computed(() => items.value.reduce((s, i) => s + (i.produto.preco ?? 0) * i.quantidade, 0))

    /** Current cart-line quantity for a product id, 0 if not in the cart. */
    function quantityOf(produtoId: string): number {
        return items.value.find((i) => i.produto.id === produtoId)?.quantidade ?? 0
    }

    /**
     * Pull the canonical cart from the backend. Idempotent (`hydrated`
     * guards against double-fetch on remount), called by TopMenu once an
     * auth token is available. The optional `force` arg re-fetches even if
     * already hydrated — useful after a login switch where the same store
     * instance survives but the user (and therefore the cart) changed.
     */
    async function hydrate(force = false): Promise<void> {
        if (hydrated.value && !force) return
        try {
            const r = await api.get('/auth/carrinho')
            if (r.ok) {
                items.value = (await r.json()) as CartItem[]
                hydrated.value = true
            }
        } catch { /* keep whatever's local — next mutation will retry */ }
    }

    /** Drop local state (no server call). Used by logout, where the auth
     * watcher in TopMenu already triggers this; the server-side cart is
     * still there for the next login of the same user. */
    function reset(): void {
        items.value = []
        hydrated.value = false
        showModal.value = false
    }

    /**
     * Set the cart line for `produto` to an absolute quantity, clamped to
     * `[0, stock]`. 0 removes the line; any positive value upserts. The
     * server response is the new canonical cart so we replace `items` with
     * it — that's how we pick up server-side clamping (e.g. user asked for
     * 99 but only 5 are in stock). Errors leave the local state untouched
     * so the UI doesn't visibly jump on a transient network failure.
     */
    async function setQuantity(produto: CartProduto, v: number | null): Promise<void> {
        const desired = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 0
        const clamped = Math.max(0, Math.min(desired, produto.quantidade_disponivel))
        syncing.value = true
        try {
            if (clamped === 0) {
                const r = await api.delete(`/auth/carrinho/itens/${produto.id}`)
                if (r.ok) items.value = (await r.json()) as CartItem[]
                return
            }
            const r = await api.put(`/auth/carrinho/itens/${produto.id}`, { quantidade: clamped })
            if (r.ok) {
                items.value = (await r.json()) as CartItem[]
                return
            }
            // Best-effort fallback so the local state still reflects the
            // attempted change if the server briefly fails — next successful
            // mutation will resync.
            const idx = items.value.findIndex((i) => i.produto.id === produto.id)
            if (idx === -1) items.value.push({ produto, quantidade: clamped })
            else items.value[idx].quantidade = clamped
        } finally {
            syncing.value = false
        }
    }

    async function removeAt(i: number): Promise<void> {
        const item = items.value[i]
        if (!item) return
        await removeByProductId(item.produto.id)
    }

    /** Remove a cart line by its product id (used when the displayed order — */
    /** e.g. grouped-by-seller — differs from the cart array order). No-op if */
    /** the id isn't in the cart. */
    async function removeByProductId(produtoId: string): Promise<void> {
        syncing.value = true
        try {
            const r = await api.delete(`/auth/carrinho/itens/${produtoId}`)
            if (r.ok) {
                items.value = (await r.json()) as CartItem[]
                return
            }
            const idx = items.value.findIndex((i) => i.produto.id === produtoId)
            if (idx !== -1) items.value.splice(idx, 1)
        } finally {
            syncing.value = false
        }
    }

    async function clear(): Promise<void> {
        syncing.value = true
        try {
            const r = await api.delete('/auth/carrinho')
            if (r.ok) items.value = []
            else items.value = []
        } finally {
            syncing.value = false
        }
    }

    return {
        items, showModal, hydrated, syncing,
        cartCount, cartTotal,
        quantityOf, hydrate, reset, setQuantity, removeAt, removeByProductId, clear,
    }
})
