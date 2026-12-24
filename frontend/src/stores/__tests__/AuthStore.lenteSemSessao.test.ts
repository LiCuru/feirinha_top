import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '../AuthStore'
import { grupoContexto, setGrupoContexto } from '../GrupoContexto'

// 2026-12-19: a vitrine deslogada abria na lente do último grupo usado. A lente
// fica guardada no aparelho e só o "Sair" a apagava; quando a sessão acabava
// por outro caminho (expirou, foi revogada, a conta foi apagada), ela sobrava.
describe('AuthStore.checkAuth — sem sessão não há lente', () => {
    const responder = (status: number, corpo: unknown = {}) =>
        vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })))

    beforeEach(() => {
        setActivePinia(createPinia())
        setGrupoContexto({ id: 'g1', nome: 'Feirinha Top' })
    })
    afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); setGrupoContexto(null) })

    it('o servidor recusou a sessão (401): a lente cai', async () => {
        localStorage.setItem('sessionToken', 't')
        responder(401)
        await useAuthStore().checkAuth()
        expect(grupoContexto.value).toBeNull()
        expect(localStorage.getItem('grupoContexto')).toBeNull()
    })

    it('não há sessão guardada no aparelho: a lente cai', async () => {
        responder(200)
        await useAuthStore().checkAuth()
        expect(grupoContexto.value).toBeNull()
    })

    it('sessão válida: a lente continua (sobrevive a recarregar a página)', async () => {
        localStorage.setItem('sessionToken', 't')
        responder(200, { user: { id: 1, nome: 'Maria', email: 'm@x.com' } })
        await useAuthStore().checkAuth()
        expect(grupoContexto.value?.id).toBe('g1')
    })

    it('servidor fora do ar (500): não se sabe da sessão, a lente continua', async () => {
        localStorage.setItem('sessionToken', 't')
        responder(500)
        await useAuthStore().checkAuth()
        expect(grupoContexto.value?.id).toBe('g1')
    })
})
