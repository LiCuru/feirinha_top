import { describe, it, expect, beforeEach, vi } from 'vitest'

const post = vi.fn(async () => ({ ok: true }))
vi.mock('../api', () => ({ api: { post: (...a: unknown[]) => post(...(a as [])) } }))

import { registrarAppAberto, registrarAppInstalado } from '../pwaUso'

function modo(standalone: boolean) {
    window.matchMedia = ((q: string) => ({ matches: standalone && q.includes('standalone') })) as unknown as typeof window.matchMedia
}

describe('pwaUso', () => {
    beforeEach(() => { post.mockClear(); localStorage.clear() })

    it('no navegador comum não avisa nada', async () => {
        modo(false)
        await registrarAppAberto('u1')
        expect(post).not.toHaveBeenCalled()
    })

    it('no app instalado avisa uma vez por dia por conta', async () => {
        modo(true)
        await registrarAppAberto('u1')
        await registrarAppAberto('u1')
        expect(post).toHaveBeenCalledTimes(1)
        expect(post).toHaveBeenCalledWith('/auth/pwa/aberto')
        // Outra conta no mesmo aparelho é outra pessoa.
        await registrarAppAberto('u2')
        expect(post).toHaveBeenCalledTimes(2)
    })

    it('aviso recusado não marca o dia: tenta de novo na próxima', async () => {
        modo(true)
        post.mockResolvedValueOnce({ ok: false })
        await registrarAppAberto('u1')
        await registrarAppAberto('u1')
        expect(post).toHaveBeenCalledTimes(2)
    })

    it('instalação avisa no endereço próprio e nunca lança', async () => {
        post.mockRejectedValueOnce(new Error('sem rede'))
        await expect(registrarAppInstalado()).resolves.toBeUndefined()
        expect(post).toHaveBeenCalledWith('/auth/pwa/instalado')
    })
})
