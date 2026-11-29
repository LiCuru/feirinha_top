import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { api } from '../utils/api'
import { useAuthStore } from './AuthStore'
import { grupoContexto } from './GrupoContexto'
import { compraPorGrupo, carregarRecursos } from '../utils/recursos'
import { lerCarrinhoVisitante, salvarCarrinhoVisitante, limparCarrinhoVisitante } from '../utils/carrinhoVisitante'

/**
 * Shared cart state (Phase 6 + multi-variant Phase A).
 *
 * Persisted to the backend `carrinho_item` table — survives reloads and
 * re-logins. Cart lines are keyed by `produto_unidade_tipo_id` (the variant
 * the buyer chose, e.g. "1 kg pack" vs "200 g pack" of the same listing).
 * One listing can appear up to N times in the cart, once per variant.
 *
 * Routes (backend):
 *   GET    /auth/carrinho                  → hydrate
 *   PUT    /auth/carrinho/itens/:tipoId    → upsert with absolute quantity
 *   DELETE /auth/carrinho/itens/:tipoId    → remove single line
 *   DELETE /auth/carrinho                  → clear
 *
 * Visitante (sem sessão, 2026-11-26): as mesmas operações leem e gravam no
 * aparelho (utils/carrinhoVisitante.ts) em vez de no servidor — é a prévia do
 * carrinho. Depois do login, CarrinhoVisitante.vue passa as linhas ao
 * carrinho de verdade.
 */
export interface CartProduto {
    id: string                       // listing id (produto_venda)
    titulo: string | null
    vendedor: { id: string; username_slug: string | null; nome: string | null; avatar_url?: string | null } | null
    // Grupo dono do anúncio (grupo-branded) — o checkout agrupa por ele:
    // itens de produtores diferentes do mesmo grupo fecham num Pix só.
    grupo_vendedor?: { id: string; username_slug: string | null; nome: string | null; logo_url?: string | null } | null
    // Perecível (CDC art. 49): sem janela de arrependimento. Marcado no checkout.
    perecivel?: boolean | null
    // Perfil fiscal do dono da venda — compra em nome de grupo recusa informal.
    vendedor_perfil_fiscal?: string | null
}

export interface CartVariante {
    id: string                       // produto_unidade_tipo id
    unidade: string | null
    quantidade_por_unidade: number | null
    rotulo: string | null
    preco: number | null             // per pack
    disponivel: number               // stock count for clamping
}

export interface CartItem {
    produto: CartProduto
    variante: CartVariante
    quantidade: number               // pack count
}

/** Aviso de quem tenta pôr no carrinho atuando como grupo (2026-11-28). */
export const SO_PESSOA_FISICA_COMPRA = 'Só a pessoa física pode comprar. Saia do grupo para pôr no carrinho.'

export const useCartStore = defineStore('cart', () => {
    const authStore = useAuthStore()
    const visitante = () => !authStore.isAuthenticated
    const items = ref<CartItem[]>(visitante() ? lerCarrinhoVisitante() : [])
    const showModal = ref(false)
    /** Modal "Só a pessoa física pode comprar" aberto (SoPessoaFisicaModal.vue). */
    const avisoSoPessoaFisica = ref(false)
    /** Prévia do carrinho de visitante aberta (modal em CarrinhoVisitante.vue). */
    const showPrevia = ref(false)
    const hydrated = ref(false)
    const syncing = ref(false)

    // Variantes que já viraram pedido nesta sessão (checkout do carrinho). O
    // "Pagar com PIX" recusa gerar um segundo Pix para elas enquanto a
    // pessoa não as recolocar de propósito no carrinho (setQuantity limpa a
    // marca) — barreira contra pagamento em duplicidade por linha velha.
    const compradasNestaSessao = ref<Set<string>>(new Set())

    const cartCount = computed(() => items.value.reduce((s, i) => s + i.quantidade, 0))
    const cartTotal = computed(() => items.value.reduce(
        (s, i) => s + (i.variante.preco ?? 0) * i.quantidade, 0,
    ))

    /** Current cart-line pack-count for a variant id, 0 if not in the cart. */
    function quantityOf(tipoId: string): number {
        return items.value.find((i) => i.variante.id === tipoId)?.quantidade ?? 0
    }

    async function hydrate(force = false): Promise<void> {
        if (visitante()) { items.value = lerCarrinhoVisitante(); return }
        if (hydrated.value && !force) return
        try {
            const r = await api.get('/auth/carrinho')
            if (r.ok) {
                items.value = (await r.json()) as CartItem[]
                hydrated.value = true
            }
        } catch { /* keep local — next mutation retries */ }
    }

    function reset(): void {
        items.value = []
        hydrated.value = false
        showModal.value = false
        showPrevia.value = false
        compradasNestaSessao.value = new Set()
    }

    /**
     * Pedido fechado a partir destas variantes: somem do carrinho na hora
     * (sem esperar rede — o servidor já as apagou na transação do checkout)
     * e ficam marcadas como compradas. Em seguida sincroniza com o servidor
     * e, se alguma linha teimar em voltar (API antiga, corrida), apaga uma a
     * uma — em série, para a resposta de uma não sobrescrever a da outra.
     */
    async function concluirCheckout(tipoIds: string[]): Promise<void> {
        const ids = new Set(tipoIds.filter(Boolean))
        if (ids.size === 0) return
        items.value = items.value.filter((i) => !ids.has(i.variante.id))
        for (const id of ids) compradasNestaSessao.value.add(id)
        compradasNestaSessao.value = new Set(compradasNestaSessao.value)
        await hydrate(true)
        for (const id of ids) {
            if (items.value.some((i) => i.variante.id === id)) await removeByVariantId(id)
        }
    }

    /** A variante já virou pedido nesta sessão e não foi recolocada no carrinho de propósito. */
    function foiCompradaNestaSessao(tipoId: string): boolean {
        return compradasNestaSessao.value.has(tipoId)
    }

    /**
     * Set the cart line for `variante` to an absolute pack-count, clamped
     * to `[0, disponivel]`. 0 deletes; positive upserts. Server response is
     * the new canonical cart.
     */
    async function setQuantity(produto: CartProduto, variante: CartVariante, v: number | null): Promise<{ ok: boolean; error?: string; avisado?: boolean }> {
        const desired = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : 0
        const clamped = Math.max(0, Math.min(desired, variante.disponivel))
        // Atuando como grupo, com a compra em nome do grupo desligada
        // (utils/recursos.ts): nada entra no carrinho nem aumenta — só a
        // pessoa física compra. Diminuir e tirar continuam valendo, para
        // ninguém ficar com item preso. O aviso é o modal do App.vue
        // (SoPessoaFisicaModal); `avisado` diz a quem chama para não
        // repetir a mensagem num toast.
        if (grupoContexto.value && clamped > quantityOf(variante.id)) {
            await carregarRecursos()
            if (!compraPorGrupo.value) {
                avisoSoPessoaFisica.value = true
                return { ok: false, error: SO_PESSOA_FISICA_COMPRA, avisado: true }
            }
        }
        if (visitante()) {
            const resto = items.value.filter((i) => i.variante.id !== variante.id)
            const idx = items.value.findIndex((i) => i.variante.id === variante.id)
            if (clamped > 0) resto.splice(idx === -1 ? resto.length : idx, 0, { produto, variante, quantidade: clamped })
            items.value = resto
            salvarCarrinhoVisitante(resto)
            return { ok: true }
        }
        // Recolocar de propósito uma variante já comprada é uma compra nova.
        if (clamped > 0 && compradasNestaSessao.value.has(variante.id)) {
            compradasNestaSessao.value.delete(variante.id)
            compradasNestaSessao.value = new Set(compradasNestaSessao.value)
        }
        syncing.value = true
        try {
            if (clamped === 0) {
                const r = await api.delete(`/auth/carrinho/itens/${variante.id}`)
                if (r.ok) { items.value = (await r.json()) as CartItem[]; return { ok: true } }
                const err = await r.json().catch(() => null)
                return { ok: false, error: err?.error }
            }
            const r = await api.put(`/auth/carrinho/itens/${variante.id}`, { quantidade: clamped })
            if (r.ok) {
                items.value = (await r.json()) as CartItem[]
                return { ok: true }
            }
            // The server authoritatively rejected the change (e.g. you can't add
            // your own product, or it's out of stock). Do NOT optimistically add
            // it locally — that creates a phantom cart line that exists only in
            // the browser and silently disappears on the next server sync (and
            // made a single delete look like it wiped the whole cart). Surface
            // the error to the caller instead so it never enters local state.
            const err = await r.json().catch(() => null)
            return { ok: false, error: err?.error }
        } finally {
            syncing.value = false
        }
    }

    async function removeAt(i: number): Promise<void> {
        const item = items.value[i]
        if (!item) return
        await removeByVariantId(item.variante.id)
    }

    /** Remove a cart line by its variant id. */
    async function removeByVariantId(tipoId: string): Promise<void> {
        // Never call DELETE with an empty id — the backend would otherwise be
        // asked to delete by an unfiltered column and could wipe the cart.
        if (!tipoId) return
        if (visitante()) {
            items.value = items.value.filter((i) => i.variante.id !== tipoId)
            salvarCarrinhoVisitante(items.value)
            return
        }
        syncing.value = true
        try {
            const r = await api.delete(`/auth/carrinho/itens/${tipoId}`)
            if (r.ok) {
                items.value = (await r.json()) as CartItem[]
                return
            }
            const idx = items.value.findIndex((i) => i.variante.id === tipoId)
            if (idx !== -1) items.value.splice(idx, 1)
        } finally {
            syncing.value = false
        }
    }

    async function clear(): Promise<void> {
        if (visitante()) { items.value = []; limparCarrinhoVisitante(); return }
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
        items, showModal, avisoSoPessoaFisica, showPrevia, hydrated, syncing,
        cartCount, cartTotal,
        quantityOf, hydrate, reset, setQuantity, removeAt, removeByVariantId, clear,
        concluirCheckout, foiCompradaNestaSessao,
    }
})
