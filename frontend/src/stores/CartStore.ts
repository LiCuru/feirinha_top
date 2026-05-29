import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

/**
 * Shared cart state (Phase 6). Lifted out of `Mercado.vue` so the cart icon in
 * the global TopMenu can show the unread-style item-count badge and open the
 * cart modal from any route. Mercado still owns the modal markup itself — the
 * store only carries the data + a visibility flag for cross-component access.
 *
 * Single source of truth: the per-card stepper, the cart modal's per-line
 * stepper, and the count badge all bind to the same `items` array. Mutating
 * `item.quantidade` from inside the modal is reactive because `items.value`
 * is a `ref<CartItem[]>` and the stepper's `v-model:value` writes back through
 * Pinia's reactivity.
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

    const cartCount = computed(() => items.value.reduce((s, i) => s + i.quantidade, 0))
    const cartTotal = computed(() => items.value.reduce((s, i) => s + (i.produto.preco ?? 0) * i.quantidade, 0))

    /** Current cart-line quantity for a product id, 0 if not in the cart. */
    function quantityOf(produtoId: string): number {
        return items.value.find((i) => i.produto.id === produtoId)?.quantidade ?? 0
    }

    /**
     * Set the cart line for `produto` to an absolute quantity, clamped to
     * `[0, stock]`. 0 removes the line; any positive value creates or updates.
     */
    function setQuantity(produto: CartProduto, v: number | null) {
        const desired = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 0
        const clamped = Math.max(0, Math.min(desired, produto.quantidade_disponivel))
        const idx = items.value.findIndex((i) => i.produto.id === produto.id)
        if (clamped === 0) {
            if (idx !== -1) items.value.splice(idx, 1)
            return
        }
        if (idx === -1) items.value.push({ produto, quantidade: clamped })
        else items.value[idx].quantidade = clamped
    }

    function removeAt(i: number): void {
        if (i >= 0 && i < items.value.length) items.value.splice(i, 1)
    }

    /** Remove a cart line by its product id (used when the displayed order — */
    /** e.g. grouped-by-seller — differs from the cart array order). No-op if */
    /** the id isn't in the cart. */
    function removeByProductId(produtoId: string): void {
        const idx = items.value.findIndex((i) => i.produto.id === produtoId)
        if (idx !== -1) items.value.splice(idx, 1)
    }

    function clear(): void {
        items.value = []
    }

    return { items, showModal, cartCount, cartTotal, quantityOf, setQuantity, removeAt, removeByProductId, clear }
})
