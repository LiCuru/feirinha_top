import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import ArrependimentoAcao from '../ArrependimentoAcao.vue'

// Card do pedido (comprador) — CDC art. 49 nos 4 estados: elegível (antes e
// depois da entrega), perecível, janela encerrada, compra de grupo.

const mk = (status: string, arr: any, solicitada = false) =>
    mount(ArrependimentoAcao, { props: { status, arrependimento: arr, solicitada }, global: { plugins: [naive] } })

describe('ArrependimentoAcao', () => {
    it('elegível em pago → "Desistir da compra"; em entregue → "Quero devolver"; emite desistir', async () => {
        const w = mk('pago', { elegivel: true, ate: null, motivo_inelegivel: null, texto: '' })
        expect(w.text()).toContain('Desistir da compra')
        await w.find('button').trigger('click')
        expect(w.emitted('desistir')).toHaveLength(1)
        const w2 = mk('entregue', { elegivel: true, ate: '2026-09-01', motivo_inelegivel: null, texto: '' })
        expect(w2.text()).toContain('Quero devolver')
    })
    it('perecível → sem botão, com o motivo', () => {
        const w = mk('pago', { elegivel: false, ate: null, motivo_inelegivel: 'perecivel', texto: 'Itens perecíveis não têm a janela de 7 dias.' })
        expect(w.find('button').exists()).toBe(false)
        expect(w.text()).toContain('perecíveis')
    })
    it('janela encerrada → motivo', () => {
        const w = mk('entregue', { elegivel: false, ate: '2026-08-01', motivo_inelegivel: 'janela_encerrada', texto: 'Janela de arrependimento encerrada.' })
        expect(w.find('button').exists()).toBe(false)
        expect(w.text()).toContain('encerrada')
    })
    it('compra de grupo (empresa) → nada', () => {
        const w = mk('pago', { elegivel: false, ate: null, motivo_inelegivel: 'empresa', texto: 'Compra em nome de empresa não tem direito de arrependimento.' })
        expect(w.find('button').exists()).toBe(false)
        expect(w.text().trim()).toBe('')
    })
    it('solicitada → tag em análise', () => {
        const w = mk('devolucao_solicitada', { elegivel: false, ate: null, motivo_inelegivel: null, texto: '' }, true)
        expect(w.text()).toContain('devolução em análise')
    })
})
