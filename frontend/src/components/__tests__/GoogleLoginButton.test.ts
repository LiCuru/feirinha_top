import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'

// Botão "Entrar com Google": só existe com VITE_GOOGLE_CLIENT_ID; inicializa
// o GIS com o client id e devolve a credential ao componente pai.

async function montar() {
    const { default: GoogleLoginButton } = await import('../GoogleLoginButton.vue')
    return mount(GoogleLoginButton, { global: { plugins: [naive] } })
}

describe('GoogleLoginButton', () => {
    afterEach(() => {
        vi.unstubAllEnvs()
        delete (window as any).google
        vi.resetModules()
    })

    it('sem VITE_GOOGLE_CLIENT_ID não carrega script; em dev mostra o stub desativado dizendo o que falta', async () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
        const w = await montar()
        await flushPromises()
        expect(w.find('[data-test="google-login"]').exists()).toBe(false)
        expect(document.querySelector('script[src*="accounts.google.com/gsi"]')).toBeNull()
        // Vitest roda com DEV=true: o stub aparece, desativado, apontando a config.
        const stub = w.find('[data-test="google-login-stub"]')
        expect(stub.exists()).toBe(true)
        expect(stub.text()).toContain('VITE_GOOGLE_CLIENT_ID')
        expect(stub.find('button').attributes('disabled')).toBeDefined()
    })

    it('com client id inicializa o GIS, renderiza o botão e emite a credential do callback', async () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'abc.apps.googleusercontent.com')
        const initialize = vi.fn()
        const renderButton = vi.fn()
        ;(window as any).google = { accounts: { id: { initialize, renderButton } } }
        const w = await montar()
        await flushPromises()
        expect(w.find('[data-test="google-login"]').exists()).toBe(true)
        expect(initialize).toHaveBeenCalledTimes(1)
        const opts = initialize.mock.calls[0]![0] as { client_id: string; callback: (r: { credential?: string }) => void }
        expect(opts.client_id).toBe('abc.apps.googleusercontent.com')
        expect(renderButton).toHaveBeenCalledTimes(1)
        opts.callback({ credential: 'tok-123' })
        opts.callback({})
        expect(w.emitted('credential')).toEqual([['tok-123']])
    })
})
