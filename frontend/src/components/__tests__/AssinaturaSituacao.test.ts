import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import AssinaturaSituacao, { type AssinaturaResumo, type CobrancaAssinatura } from '../AssinaturaSituacao.vue'

// A caixa da mensalidade (D35) nos 4 estados + cobrança desligada (piloto) +
// o pagamento por cobrança Pix no banco da plataforma (2026-10-22): pedir o
// QR, ver o QR, e a confirmação chegar pelo "já caiu?".

vi.mock('../../utils/clipboard', () => ({ copyText: vi.fn(async () => true) }))
const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body })
const base: AssinaturaResumo = {
    situacao: 'nenhuma', plano: null, plano_rotulo: null, tipo: null, valido_ate: null, dias_restantes: null, valor_centavos: null,
    cobranca_ativa: true, pagamento: { disponivel: true, motivo: null }, plano_sugerido: 'individual', valor_sugerido_centavos: 2500,
}
const COB: CobrancaAssinatura = {
    id: 'c1', status: 'pendente', plano: 'individual', meses: 2, valor_centavos: 5000,
    copia_cola: '00020126BANCOFALSO', qr_code_base64: 'data:image/png;base64,AAAA', simulador_url: null,
    expira_em: '2026-10-23T12:00:00.000Z', pago_em: null, criada_em: '2026-10-22T12:00:00.000Z',
}
function montar(dto: Partial<AssinaturaResumo>, alvoGrupo = false, props: Record<string, unknown> = {}) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(AssinaturaSituacao, { dto: { ...base, ...dto }, alvoGrupo, ...props }) }) })
    return mount(Host, { global: { plugins: [naive] } })
}

beforeEach(() => {
    apiMock.get.mockReset(); apiMock.post.mockReset()
    apiMock.get.mockResolvedValue(ok([]))
})

describe('AssinaturaSituacao', () => {
    it('cobrança desligada: "grátis no piloto" e o plano que valerá depois', () => {
        const w = montar({ cobranca_ativa: false })
        expect(w.text()).toContain('grátis no piloto')
        expect(w.text()).toContain('gratuito')
        expect(w.text()).toContain('Vendedor sozinho')
        expect(w.text()).toMatch(/R\$\s?25,00/)
    })
    it('nenhuma: aviso + botão de gerar a cobrança (sem chave Pix estática, sem anexar comprovante)', async () => {
        const w = montar({})
        await flushPromises()
        expect(w.text()).toContain('sem assinatura')
        expect(w.text()).toContain('ainda não tem assinatura')
        expect(w.find('[data-testid="ass-gerar"]').exists()).toBe(true)
        expect(w.text()).not.toContain('comprovante do Pix')
        expect(w.text()).not.toContain('Pague no Pix')
        expect(apiMock.get).toHaveBeenCalledWith('/auth/assinatura/cobrancas')
    })
    it('plataforma sem conta do banco: explica e não oferece gerar', async () => {
        const w = montar({ pagamento: { disponivel: false, motivo: 'A plataforma ainda não ligou a conta do banco que recebe a mensalidade. Fale com a coordenação.' } })
        await flushPromises()
        expect(w.find('[data-testid="ass-indisponivel"]').text()).toContain('ainda não ligou a conta')
        expect(w.find('[data-testid="ass-gerar"]').exists()).toBe(false)
    })
    it('gerar: POST com os meses (e o grupo), depois mostra o QR, o copia-e-cola e "confirmada sozinha"', async () => {
        apiMock.post.mockResolvedValue(ok(COB, 201))
        const w = montar({}, true, { grupoId: 'g1' })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/assinatura/cobrancas?grupo_id=g1')
        apiMock.get.mockResolvedValue(ok([COB]))
        await w.find('[data-testid="ass-gerar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/assinatura/cobranca', { meses: 1, grupo_id: 'g1' })
        const cb = w.find('[data-testid="ass-cobranca"]')
        expect(cb.exists()).toBe(true)
        expect(cb.find('img.ass-qr').attributes('src')).toBe(COB.qr_code_base64)
        expect(cb.text()).toContain('sozinha')
        expect(cb.text()).toMatch(/R\$\s?50,00/)
        expect((cb.find('textarea').element as HTMLTextAreaElement).value).toBe(COB.copia_cola)
        expect(w.find('[data-testid="ass-gerar"]').exists()).toBe(false)
    })
    it('"já caiu?": quando a situação volta paga, emite `pago` e a cobrança vai para o histórico', async () => {
        vi.useFakeTimers()
        try {
            apiMock.get.mockImplementation(async (url: string) => {
                if (url.endsWith('/situacao')) return ok({ ...COB, status: 'paga', copia_cola: null, qr_code_base64: null, pago_em: '2026-10-22T12:05:00.000Z' })
                return ok([COB])
            })
            const Host = defineComponent({
                emits: ['pago'],
                render() { return h(NMessageProvider, null, { default: () => h(AssinaturaSituacao, { dto: base, onPago: (c: CobrancaAssinatura) => this.$emit('pago', c) }) }) },
            })
            const w = mount(Host, { global: { plugins: [naive] } })
            await flushPromises()
            expect(w.find('[data-testid="ass-cobranca"]').exists()).toBe(true)
            apiMock.get.mockImplementation(async (url: string) => {
                if (url.endsWith('/situacao')) return ok({ ...COB, status: 'paga' })
                return ok([{ ...COB, status: 'paga', copia_cola: null, qr_code_base64: null }])
            })
            await vi.advanceTimersByTimeAsync(3100)
            await flushPromises()
            expect(apiMock.get).toHaveBeenCalledWith('/auth/assinatura/cobrancas/c1/situacao')
            expect(w.emitted('pago')).toHaveLength(1)
            expect(w.find('[data-testid="ass-cobranca"]').exists()).toBe(false)
            expect(w.find('[data-testid="ass-historico"]').text()).toContain('confirmada pelo banco')
        } finally { vi.useRealTimers() }
    })
    it('banco de mentira: oferece o botão de pagar lá', async () => {
        apiMock.get.mockResolvedValue(ok([{ ...COB, simulador_url: 'http://localhost:3000/pix-simulador/pagar/abc' }]))
        const w = montar({})
        await flushPromises()
        await nextTick()
        expect(w.find('[data-testid="ass-simulador"] a').attributes('href')).toContain('/pix-simulador/pagar/abc')
    })
    it('ativa: plano e data', () => {
        const w = montar({ situacao: 'ativa', plano: 'individual', plano_rotulo: 'Vendedor sozinho (artesão, produtor)', tipo: 'paga', valido_ate: '2026-09-22T00:00:00.000Z', dias_restantes: 30 })
        expect(w.text()).toContain('pago até')
        expect(w.text()).toContain('30 dias')
    })
    it('cortesia: sem bloco de pagar', async () => {
        const w = montar({ situacao: 'cortesia', tipo: 'cortesia', valido_ate: '2027-08-22T00:00:00.000Z', dias_restantes: 365 })
        await flushPromises()
        expect(w.text()).toContain('Cortesia até')
        expect(w.find('[data-testid="ass-gerar"]').exists()).toBe(false)
    })
    it('vencida: diz que anúncios no ar continuam; grupo mostra membros', () => {
        const w = montar({ situacao: 'vencida', valido_ate: '2026-08-01T00:00:00.000Z', dias_restantes: -21, membros: 12, plano_sugerido: 'grupo_ate_25', valor_sugerido_centavos: 20000 }, true)
        expect(w.text()).toContain('venceu em')
        expect(w.text()).toContain('anúncios no ar')
        expect(w.text()).toContain('Grupo até 25 pessoas')
        expect(w.text()).toContain('12 membros')
        expect(w.text()).toContain('Assinatura do grupo')
    })

    // D71 (2026-10-24): cupom de quem vende.
    it('cupom: aplica (pessoa ou grupo), avisa "para sempre" e pede ao host para recarregar', async () => {
        apiMock.post.mockResolvedValue(ok({ aplicado: true, codigo: 'maria' }))
        const w = montar({ valor_tabela_centavos: 9900, com_cupom: false }, true, { grupoId: 'g1' })
        await flushPromises()
        await w.find('[data-testid="ass-cupom-input"] input').setValue('MARIA')
        await w.find('[data-testid="ass-cupom-aplicar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/assinatura/cupom', { codigo: 'MARIA', grupo_id: 'g1' })
        expect(w.findComponent(AssinaturaSituacao).emitted('atualizar')).toHaveLength(1)
    })
    it('com cupom: mostra o preço com cupom e o de tabela; sem o campo de cupom', async () => {
        const w = montar({ valor_sugerido_centavos: 7500, valor_tabela_centavos: 9900, com_cupom: true })
        await flushPromises()
        expect(w.find('[data-testid="ass-com-cupom"]').text()).toMatch(/para sempre.*R\$\s?99,00/)
        expect(w.find('[data-testid="ass-cupom"]').exists()).toBe(false)
        expect(w.text()).toMatch(/R\$\s?75,00/)
    })
    it('cupom inexistente: mensagem clara, sem recarregar', async () => {
        apiMock.post.mockResolvedValue(ok({ error: 'Cupom não encontrado' }, 404))
        const w = montar({ com_cupom: false })
        await flushPromises()
        await w.find('[data-testid="ass-cupom-input"] input').setValue('xyz')
        await w.find('[data-testid="ass-cupom-aplicar"]').trigger('click')
        await flushPromises()
        expect(w.findComponent(AssinaturaSituacao).emitted('atualizar')).toBeUndefined()
    })
})
