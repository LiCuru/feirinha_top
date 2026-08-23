import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import AssinaturaSituacao, { type AssinaturaResumo } from '../AssinaturaSituacao.vue'

// A caixa da mensalidade (D35) nos 4 estados + cobrança desligada (piloto).

vi.mock('../../utils/clipboard', () => ({ copyText: vi.fn(async () => true) }))

const base: AssinaturaResumo = {
    situacao: 'nenhuma', plano: null, plano_rotulo: null, tipo: null, valido_ate: null, dias_restantes: null, valor_centavos: null,
    cobranca_ativa: true, pix: { chave: 'cnpj@feirinha.test', nome: 'Feirinha Top ME' }, plano_sugerido: 'individual', valor_sugerido_centavos: 2500,
}
function montar(dto: Partial<AssinaturaResumo>, alvoGrupo = false) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(AssinaturaSituacao, { dto: { ...base, ...dto }, alvoGrupo }) }) })
    return mount(Host, { global: { plugins: [naive] } })
}

describe('AssinaturaSituacao', () => {
    it('cobrança desligada: "grátis no piloto" e o plano que valerá depois', () => {
        const w = montar({ cobranca_ativa: false })
        expect(w.text()).toContain('grátis no piloto')
        expect(w.text()).toContain('gratuito')
        expect(w.text()).toContain('Vendedor sozinho')
        expect(w.text()).toMatch(/R\$\s?25,00/)
    })
    it('nenhuma: aviso + chave Pix para pagar', () => {
        const w = montar({})
        expect(w.text()).toContain('sem assinatura')
        expect(w.text()).toContain('ainda não tem assinatura')
        expect(w.text()).toContain('cnpj@feirinha.test')
    })
    it('ativa: plano e data', () => {
        const w = montar({ situacao: 'ativa', plano: 'individual', plano_rotulo: 'Vendedor sozinho (artesão, produtor)', tipo: 'paga', valido_ate: '2026-09-22T00:00:00.000Z', dias_restantes: 30 })
        expect(w.text()).toContain('pago até')
        expect(w.text()).toContain('30 dias')
    })
    it('cortesia: sem bloco de pagar', () => {
        const w = montar({ situacao: 'cortesia', tipo: 'cortesia', valido_ate: '2027-08-22T00:00:00.000Z', dias_restantes: 365 })
        expect(w.text()).toContain('Cortesia até')
        expect(w.text()).not.toContain('Pague no Pix')
    })
    it('vencida: diz que anúncios no ar continuam; grupo mostra membros', () => {
        const w = montar({ situacao: 'vencida', valido_ate: '2026-08-01T00:00:00.000Z', dias_restantes: -21, membros: 12, plano_sugerido: 'grupo_ate_25', valor_sugerido_centavos: 20000 }, true)
        expect(w.text()).toContain('venceu em')
        expect(w.text()).toContain('anúncios no ar')
        expect(w.text()).toContain('Grupo até 25 pessoas')
        expect(w.text()).toContain('12 membros')
        expect(w.text()).toContain('Assinatura do grupo')
    })
})
