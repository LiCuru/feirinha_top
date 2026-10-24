import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))
const copyMock = vi.hoisted(() => vi.fn(async () => true))
vi.mock('../../utils/clipboard', () => ({ copyText: copyMock }))

import Indicacoes from '../Indicacoes.vue'

// D71 (2026-10-24): a aba de quem vende a Feirinha — cupom para copiar,
// preços com a parte da vendedora, clientes sem contato e o registro das vendas.
const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b })
const PRECOS = [{ plano: 'individual', rotulo: 'Vendedor sozinho', tabela_centavos: 9900, cupom_centavos: 7500 }]
const PAINEL = {
    disponivel: true, membro: true, versao: '2026-10-24', texto: 'Contrato de afiliação…', aceito: true, aceito_versao_anterior: null,
    slug: 'maria', cupom: { id: 'c1', codigo: 'maria', ativo: true }, grupo_id: 'gp', percent_grupo_atual: 66.67,
    clientes: [{ tipo: 'pessoa', nome: 'Rosa', desde: '2026-10-01T00:00:00.000Z', com_cupom: true, situacao: 'ativa', plano: 'individual' }],
    vendas: [{ assinatura_id: 'a1', cliente: 'Rosa', plano: 'individual', pago_em: '2026-10-02T12:00:00.000Z', valor_pago_centavos: 7500, comissao_centavos: 2500, repasse: 'a_receber' }],
    precos: PRECOS,
    totais: { clientes_pagando: 1, comissao_total_centavos: 2500, a_receber_centavos: 2500, recebido_centavos: 0 },
}
const Host = defineComponent({ components: { NMessageProvider, Indicacoes }, template: '<n-message-provider><indicacoes /></n-message-provider>' })
const montar = () => mount(Host, { global: { plugins: [naive], stubs: { TituloSticky: true } } })

beforeEach(() => { apiMock.get.mockReset(); apiMock.post.mockReset(); copyMock.mockClear() })

describe('Indicacoes', () => {
    it('mostra o cupom, copia cupom e link, os preços com a parte dela, os clientes e as vendas', async () => {
        apiMock.get.mockResolvedValue(ok(PAINEL))
        const w = montar()
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/afiliacao/painel')
        expect(w.find('[data-test="ind-cupom-codigo"]').text()).toBe('MARIA')
        await w.find('[data-test="ind-copiar-cupom"]').trigger('click')
        expect(copyMock).toHaveBeenCalledWith('MARIA')
        await w.find('[data-test="ind-copiar-link"]').trigger('click')
        expect(copyMock).toHaveBeenLastCalledWith(`${window.location.origin}/?v=@maria`)
        expect(w.find('[data-test="ind-whatsapp"]').attributes('href')).toContain('wa.me')
        const precos = w.find('[data-test="ind-precos"]').text()
        expect(precos).toMatch(/R\$\s?99,00/)
        expect(precos).toMatch(/R\$\s?75,00/)
        expect(precos).toMatch(/R\$\s?25,00/)
        expect(w.find('[data-test="ind-cliente"]').text()).toContain('pagando')
        const venda = w.find('[data-test="ind-venda"]').text()
        expect(venda).toContain('Rosa')
        expect(venda).toMatch(/R\$\s?25,00/)
        expect(venda).toContain('a receber')
        expect(w.find('[data-test="ind-contrato"]').exists()).toBe(false)
    })

    it('contrato de versão anterior: avisa que a comissão continua e oferece aceitar a nova', async () => {
        apiMock.get.mockResolvedValue(ok({ ...PAINEL, aceito: false, aceito_versao_anterior: '2026-10-23', cupom: { id: 'c1', codigo: 'maria', ativo: true } }))
        apiMock.post.mockResolvedValue(ok({}))
        const w = montar()
        await flushPromises()
        expect(w.find('[data-test="ind-contrato"]').text()).toContain('comissão continua')
        expect(w.find('[data-test="ind-cupom"]').exists()).toBe(false)
        await w.find('[data-test="ind-aceitar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/grupos/gp/afiliacao/aceite')
    })

    it('quem não é do grupo da Feirinha vê um aviso', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, membro: false, precos: PRECOS }))
        const w = montar()
        await flushPromises()
        expect(w.text()).toContain('grupo da Feirinha')
    })
})
