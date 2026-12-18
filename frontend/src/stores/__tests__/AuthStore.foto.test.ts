import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '../AuthStore'

// A foto trocada no perfil aparece no topo e no "Quem está usando?" sem recarregar.
describe('AuthStore.atualizarFoto', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        localStorage.setItem('sessionToken', 't')
        vi.stubGlobal('fetch', vi.fn(async () => new Response(
            JSON.stringify({ user: { id: 1, nome: 'Maria', email: 'm@x.com', avatar_url: null } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
        )))
    })
    afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

    it('troca só a foto da pessoa logada', async () => {
        const store = useAuthStore()
        await store.checkAuth()
        store.atualizarFoto('https://x/nova.jpg')
        expect(store.user).toMatchObject({ nome: 'Maria', avatar_url: 'https://x/nova.jpg' })
    })

    it('sem ninguém logado, não faz nada', () => {
        const store = useAuthStore()
        store.atualizarFoto('https://x/nova.jpg')
        expect(store.user).toBeNull()
    })
})
