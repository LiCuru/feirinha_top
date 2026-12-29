import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import VendasEmAberto from '../VendasEmAberto.vue'
import CompraDaModeracaoModal from '../CompraDaModeracaoModal.vue'

const { apiMock } = vi.hoisted(() => ({ apiMock: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

const ANA = { tipo: 'usuario' as const, id: 'u-1', nome: 'Ana' }
const PAINEL = {
    ligado: true, pago_nao_entregue: 850,
    pedidos_grandes: [{ id: 'l-1', valor: 2000, pedido_em: '2026-12-27T10:00:00Z', vendedor: ANA, comprador: 'Bia' }],
    queixas: [{ compra_id: 'c-1', valor: 90, status: 'pago', em: '2026-12-27T10:00:00Z', motivo: 'nao_recebi', vendedor: ANA, comprador: 'Bia' }],
    vendedores: [
        { ...ANA, em_aberto: 450, teto: 600, pessoas: 1, tirado_pela_moderacao: false },
        { tipo: 'grupo' as const, id: 'g-1', nome: 'Ateliê', em_aberto: 400, teto: null, pessoas: 0, tirado_pela_moderacao: true },
        { tipo: 'usuario' as const, id: 'u-2', nome: 'Caio', em_aberto: 0, teto: null, pessoas: 30, tirado_pela_moderacao: false },
    ],
}
let w: VueWrapper | undefined
afterEach(() => { w?.unmount(); document.body.innerHTML = ''; vi.clearAllMocks() })
const limpo = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ')

describe('VendasEmAberto', () => {
    it('mostra o risco de hoje e pede a confirmação certa em cada botão', async () => {
        w = mount(VendasEmAberto, { props: { painel: PAINEL } })
        expect(limpo(w.find('[data-test="abertas-total"]').text())).toContain('R$ 850,00')
        await w.find('[data-test="liberar-pedido"]').trigger('click')
        await w.find('[data-test="resolver-queixa"]').trigger('click')
        await w.find('[data-test="tirar-teto"]').trigger('click')
        await w.find('[data-test="voltar-teto"]').trigger('click')
        const acoes = w.emitted('agir')!.map((e) => e[0] as any)
        expect(acoes.map((a) => a.url)).toEqual([
            '/auth/moderacao/vendas-em-aberto/pedidos/l-1/liberar', '/auth/moderacao/compras/c-1/nao-recebi/resolver',
            '/auth/moderacao/vendas-em-aberto/teto', '/auth/moderacao/vendas-em-aberto/teto',
        ])
        expect(acoes[2].corpo).toEqual({ tipo: 'usuario', id: 'u-1', sem_teto: true })
        expect(acoes[3].corpo).toEqual({ tipo: 'grupo', id: 'g-1', sem_teto: false })
        // Quem já ficou sem teto pelas entregas não tem botão.
        expect(w.findAll('[data-test="teto-linha"]')[2]!.findAll('button')).toHaveLength(0)
        await w.find('[data-test="ver-compra-queixa"]').trigger('click')
        expect(w.emitted('ver-compra')![0]).toEqual(['c-1'])
    })
})

describe('CompraDaModeracaoModal', () => {
    it('abre a compra; a recusa do servidor aparece escrita', async () => {
        apiMock.get.mockResolvedValueOnce({ ok: true, json: async () => ({
            id: 'c-1aaaaaaa', status: 'pago', criado_em: '2026-12-01T10:00:00Z', pago_em: null, total: 90, devolvido: null, comprador: 'Bia', vendedor: 'Ana', pago: true,
            itens: [{ titulo: 'Colcha', quantidade: 1, preco: 90, nao_entregue: false }], entrega: { metodo: 'retirada', valor: 0, prazo_dias: null, rastreio: null },
            reembolso: { comprovante_em: null, confirmado_em: null, contestado_em: null }, eventos: [{ acao: 'nao_recebi', para_status: 'pago', em: '2026-12-20T10:00:00Z' }], comprovantes: [],
        }) })
        w = mount(CompraDaModeracaoModal, { props: { compraId: 'c-1' }, attachTo: document.body })
        await flushPromises()
        const t = limpo(document.querySelector('[data-test="ver-compra"]')?.textContent)
        expect(t).toContain('Bia comprou de Ana')
        expect(t).toContain('Quem comprou avisou que não recebeu')
        apiMock.get.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'Só com reclamação' }) })
        await w.setProps({ compraId: 'c-2' }); await flushPromises()
        expect(document.querySelector('[data-test="ver-compra-erro"]')?.textContent).toBe('Só com reclamação')
    })
})
