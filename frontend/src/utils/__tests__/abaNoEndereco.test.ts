import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, ref, type Ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory, type Router } from 'vue-router'
import { useAbaNoEndereco } from '../abaNoEndereco'

// 2026-12-19 (pedido dela): nas telas de Moderação e de Segurança, o Voltar do
// celular reabre a sub-aba anterior em vez de sair da tela.

const ABAS = ['vendedores', 'identidades', 'grupos'] as const
type Aba = typeof ABAS[number]

async function montar(entrada: string, aoMudar?: (a: Aba) => void) {
    const vazio = { render: () => h('div') }
    const router: Router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/mercado', name: 'mercado', component: vazio },
            { path: '/moderacao', name: 'moderacao', component: vazio },
        ],
    })
    await router.push('/mercado')
    await router.push(entrada)
    let aba!: Ref<Aba>
    const w = mount(defineComponent({
        setup() {
            aba = ref<Aba>('vendedores')
            useAbaNoEndereco(aba, { rota: 'moderacao', chave: 'aba', validas: ABAS, padrao: 'vendedores', aoMudarPeloEndereco: aoMudar })
            return () => h('div')
        },
    }), { global: { plugins: [router] } })
    await flushPromises()
    const voltar = async () => { router.back(); await flushPromises() }
    return { router, aba, w, voltar }
}

describe('abaNoEndereco — o Voltar reabre a sub-aba anterior', () => {
    it('cada troca de sub-aba vira um passo do Voltar, e o último Voltar sai da tela', async () => {
        const { router, aba, voltar } = await montar('/moderacao')
        aba.value = 'identidades'; await flushPromises()
        aba.value = 'grupos'; await flushPromises()
        expect(router.currentRoute.value.query.aba).toBe('grupos')

        await voltar()
        expect(aba.value).toBe('identidades')
        await voltar()
        expect(aba.value).toBe('vendedores')
        expect(router.currentRoute.value.name).toBe('moderacao')
        await voltar()
        expect(router.currentRoute.value.name).toBe('mercado')
    })

    it('abrir a tela sem tocar em nada não empilha: um Voltar já sai', async () => {
        const { router, voltar } = await montar('/moderacao')
        expect(router.currentRoute.value.query.aba).toBeUndefined()
        await voltar()
        expect(router.currentRoute.value.name).toBe('mercado')
    })

    it('abre na sub-aba que o endereço diz (aviso do sino) e avisa para carregar os dados', async () => {
        const aoMudar = vi.fn()
        const { aba } = await montar('/moderacao?aba=grupos', aoMudar)
        expect(aba.value).toBe('grupos')
        expect(aoMudar).toHaveBeenCalledWith('grupos')
    })

    it('ao voltar para uma sub-aba, avisa para carregar os dados dela; ao trocar pelo toque, não', async () => {
        const aoMudar = vi.fn()
        const { aba, voltar } = await montar('/moderacao', aoMudar)
        aba.value = 'identidades'; await flushPromises()
        aba.value = 'grupos'; await flushPromises()
        expect(aoMudar).not.toHaveBeenCalled()
        await voltar()
        expect(aoMudar).toHaveBeenCalledTimes(1)
        expect(aoMudar).toHaveBeenCalledWith('identidades')
    })

    it('valor desconhecido no endereço cai na sub-aba padrão', async () => {
        const { aba } = await montar('/moderacao?aba=inventada')
        expect(aba.value).toBe('vendedores')
    })

    it('guarda os outros parâmetros do endereço ao trocar de sub-aba', async () => {
        const { router, aba } = await montar('/moderacao?aviso=42')
        aba.value = 'grupos'; await flushPromises()
        expect(router.currentRoute.value.query).toEqual({ aviso: '42', aba: 'grupos' })
    })

    it('saindo para outra tela que também usa ?aba=, a sub-aba daqui não é mexida nem empilha nada', async () => {
        const { router, aba } = await montar('/moderacao?aba=grupos')
        await router.push('/mercado?aba=identidades'); await flushPromises()
        expect(aba.value).toBe('grupos')
        expect(router.currentRoute.value.fullPath).toBe('/mercado?aba=identidades')
    })

    it('duas chaves na mesma tela (aba e sub-aba de dentro) voltam uma de cada vez', async () => {
        const vazio = { render: () => h('div') }
        const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/seguranca', name: 'seguranca', component: vazio }] })
        await router.push('/seguranca')
        let fora!: Ref<string>; let dentro!: Ref<'atuais' | 'historico'>
        mount(defineComponent({
            setup() {
                fora = ref('alerts'); dentro = ref<'atuais' | 'historico'>('atuais')
                useAbaNoEndereco(fora, { rota: 'seguranca', chave: 'aba', validas: ['alerts', 'activity'], padrao: 'alerts' })
                useAbaNoEndereco(dentro, { rota: 'seguranca', chave: 'alertas', validas: ['atuais', 'historico'] as const, padrao: 'atuais' })
                return () => h('div')
            },
        }), { global: { plugins: [router] } })
        await flushPromises()
        dentro.value = 'historico'; await flushPromises()
        fora.value = 'activity'; await flushPromises()
        router.back(); await flushPromises()
        expect([fora.value, dentro.value]).toEqual(['alerts', 'historico'])
        router.back(); await flushPromises()
        expect([fora.value, dentro.value]).toEqual(['alerts', 'atuais'])
    })
})
