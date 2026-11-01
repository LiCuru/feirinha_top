import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMock = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

import LinhaDoTempoModeracao from '../LinhaDoTempoModeracao.vue'

// D81 (2026-11-01): a linha do tempo de moderação lista o que foi feito, quando
// e por quem; quem denunciou nunca aparece.
describe('LinhaDoTempoModeracao', () => {
    beforeEach(() => apiMock.get.mockReset())

    it('busca a linha do tempo do alvo e mostra rótulo, data, autor e motivo', async () => {
        apiMock.get.mockResolvedValue({ ok: true, json: async () => [
            { id: '1', em: '2026-11-01T14:00:00Z', origem: 'moderacao', acao: 'produto_removido', rotulo: 'Anúncio retirado pela moderação', motivo: 'Sem inspeção', por: { id: 'm1', nome: 'Moderadora', username_slug: 'mod' }, denuncia_id: 'd1', produto_id: 'p1' },
            { id: 'den-d1', em: '2026-11-01T13:00:00Z', origem: 'denuncia', acao: 'denuncia_recebida', rotulo: 'Denúncia recebida', motivo: 'produto_irregular — queijo sem selo', por: null, denuncia_id: 'd1', produto_id: 'p1' },
        ] })
        const w = mount(LinhaDoTempoModeracao, { props: { tipo: 'produto', id: 'p1' } })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/moderacao/linha-do-tempo/produto/p1')
        const itens = w.findAll('[data-test="ltm-item"]')
        expect(itens).toHaveLength(2)
        expect(itens[0]!.text()).toContain('Anúncio retirado pela moderação')
        expect(itens[0]!.text()).toContain('Moderadora')
        expect(itens[0]!.text()).toContain('— Sem inspeção')
        expect(itens[1]!.text()).toContain('denunciante protegido')
    })

    it('sem eventos mostra o vazio; erro do servidor mostra aviso', async () => {
        apiMock.get.mockResolvedValueOnce({ ok: true, json: async () => [] })
        const w = mount(LinhaDoTempoModeracao, { props: { tipo: 'usuario', id: 'u1' } })
        await flushPromises()
        expect(w.text()).toContain('Nenhum evento de moderação registrado.')
        apiMock.get.mockResolvedValueOnce({ ok: false, json: async () => ({}) })
        await w.setProps({ id: 'u2' })
        await flushPromises()
        expect(w.text()).toContain('Não foi possível carregar a linha do tempo')
    })
})
