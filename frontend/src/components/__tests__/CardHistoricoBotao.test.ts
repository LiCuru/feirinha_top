import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import { createRouter, createMemoryHistory } from 'vue-router'

const apiMock = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

import CardHistoricoBotao from '../CardHistoricoBotao.vue'
import { horasDoHorario } from '../InputHorarioTrabalho.vue'

// 2026-10-24: o "i" do card lista o histórico (produção e finanças); eventos
// do histórico próprio do anúncio chegam com tipo/detalhe e ganham o rótulo do Mercado.
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
const Host = defineComponent({
    components: { NMessageProvider, CardHistoricoBotao },
    template: '<n-message-provider><card-historico-botao tipo="anuncio" id="pv1" titulo="Cesta" /></n-message-provider>',
})

describe('CardHistoricoBotao', () => {
    beforeEach(() => apiMock.get.mockReset())

    it('abre, busca o histórico do card e mostra cada linha com área, autora e data', async () => {
        apiMock.get.mockResolvedValue({ ok: true, json: async () => [
            { id: 'h1', area: 'financeiro', acao: 'lancamento_editado', descricao: 'Gasto “Fita” editado: valor R$ 8,00 → R$ 9,00', em: '2026-10-24T13:00:00.000Z', usuario: { nome: 'Ligia' } },
            { id: 'anuncio:0', area: 'producao', acao: 'anuncio_preco_alterado', descricao: null, tipo: 'preco_alterado', detalhe: '12.5', em: '2026-10-23T13:00:00.000Z', usuario: null },
        ] })
        const w = mount(Host, { global: { plugins: [naive, router] }, attachTo: document.body })
        await w.find('[data-test="card-historico"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/cards/anuncio/pv1/historico')
        const linhas = document.body.querySelectorAll('[data-test="card-historico-linha"]')
        expect(linhas).toHaveLength(2)
        expect(linhas[0]!.textContent).toContain('finanças')
        expect(linhas[0]!.textContent).toContain('valor R$ 8,00 → R$ 9,00')
        expect(linhas[0]!.textContent).toContain('Ligia')
        expect(linhas[1]!.textContent).toContain('Preço alterado para R$ 12,50')
        expect(linhas[1]!.textContent).toContain('sistema')
        w.unmount()
    })
})

describe('horasDoHorario', () => {
    it('duração em horas entre início e fim; meia-noite fecha o dia; inválido = null', () => {
        expect(horasDoHorario('08:00', '10:30')).toBe(2.5)
        expect(horasDoHorario('22:00', '00:00')).toBe(2)
        expect(horasDoHorario('10:00', '09:00')).toBeNull()
        expect(horasDoHorario('10:00', null)).toBeNull()
    })
})
