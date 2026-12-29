import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import ContaBloqueadaModal from '../ContaBloqueadaModal.vue'

const VENDA = { venda_revogada: true, anuncios_pausados: 3, vendas_canceladas: 2, compradores_avisados: 1, compras_canceladas: 0 }
let w: VueWrapper | undefined
afterEach(() => { w?.unmount(); document.body.innerHTML = '' })
async function abrir(venda: typeof VENDA) {
    w = mount(ContaBloqueadaModal, { props: { show: true, nome: 'Fulana', venda }, attachTo: document.body })
    await flushPromises()
    return (document.body.querySelector('[data-test="conta-bloqueada-modal"]')?.textContent ?? '').replace(/\s+/g, ' ')
}

describe('ContaBloqueadaModal', () => {
    it('explica que a venda foi revogada, o que isso significa e como devolver; "Entendi" fecha', async () => {
        const t = await abrir(VENDA)
        expect(t).toContain('Fulana saiu de todos os aparelhos')
        expect(t).toContain('A autorização para vender também foi revogada')
        expect(t).toContain('saíram do ar (3)')
        expect(t).toContain('foram canceladas (2)')
        expect(t).toContain('comprovante do Pix (1)')
        expect(t).toContain('Desbloquear a conta não devolve a venda')
        ;(document.body.querySelector('[data-test="conta-bloqueada-entendi"]') as HTMLButtonElement).click()
        await flushPromises()
        expect(w!.emitted('update:show')?.[0]).toEqual([false])
    })

    it('quem não vendia: não afirma que algo foi revogado', async () => {
        const t = await abrir({ ...VENDA, venda_revogada: false, anuncios_pausados: 0, vendas_canceladas: 0, compradores_avisados: 0, compras_canceladas: 2 })
        expect(t).toContain('não tinha autorização para vender em vigor')
        expect(t).not.toContain('também foi revogada')
        expect(t).toContain('ainda não tinha pago foram canceladas (2)')
    })
})
