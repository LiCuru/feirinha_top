import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import NotaFiscalBloco from '../NotaFiscalBloco.vue'
import { parseChaveNfe, erroChaveNfe } from '../../utils/chaveNfe'

// Bloco da nota no card do pedido — 3 estados (não exigida / pendente /
// anexada) × 2 papéis (vendedor / comprador), mais o DV local da chave.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../stores/AuthStore', () => ({ useAuthStore: () => ({ sessionToken: 't' }) }))
vi.mock('../../utils/clipboard', () => ({ copyText: vi.fn(async () => true) }))

// Chave válida (DV calculado): UF 41, 2608, emitente 11222333000181, modelo 55.
function chaveValida(modelo = '55') {
    const base = '41' + '2608' + '11222333000181' + modelo + '001' + '000000001' + '1' + '12345678'
    let peso = 2, sum = 0
    for (let i = 42; i >= 0; i--) { sum += Number(base[i]) * peso; peso = peso === 9 ? 2 : peso + 1 }
    const rest = sum % 11
    return base + String(rest < 2 ? 0 : 11 - rest)
}

const base = {
    exigida: false, motivo: null, mensagem: null, vendedor_perfil_fiscal: 'nao_contribuinte', modelo_exigido: null,
    chave: null, modelo: null, tem_arquivo: false, arquivo_url: null, anexada: false, anexada_em: null, solicitada_em: null, pode_solicitar: false,
}
const NAO_EXIGIDA = { ...base }
const PENDENTE = { ...base, exigida: true, motivo: 'perfil', mensagem: 'A lei exige nota fiscal nesta venda — anexe a chave ou o arquivo', vendedor_perfil_fiscal: 'obrigado_sempre' }
const ANEXADA = { ...base, vendedor_perfil_fiscal: 'obrigado_sempre', exigida: true, anexada: true, chave: chaveValida(), modelo: '55', anexada_em: '2026-08-22T12:00:00Z' }
const MEI_PODE_PEDIR = { ...base, vendedor_perfil_fiscal: 'mei_dispensado_pf', pode_solicitar: true }

function mk(dto: any, papel: 'vendedor' | 'comprador', formAberto = false) {
    const Host = defineComponent({
        components: { NMessageProvider, NotaFiscalBloco },
        template: '<n-message-provider><nota-fiscal-bloco compra-id="c1" :dto="dto" :papel="papel" :form-aberto="formAberto" /></n-message-provider>',
        data: () => ({ dto, papel, formAberto }),
    })
    return mount(Host, { global: { plugins: [naive], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
}

beforeEach(() => vi.clearAllMocks())

describe('chaveNfe (DV local)', () => {
    it('parse + DV', () => {
        const k = chaveValida()
        expect(parseChaveNfe(k)).toMatchObject({ uf: 'PR', modelo: '55', emitente: '11222333000181', dvValido: true })
        expect(erroChaveNfe(k)).toBeNull()
        expect(erroChaveNfe(k.slice(0, 43) + String((Number(k[43]) + 1) % 10))).toMatch(/verificador/)
        expect(erroChaveNfe('123')).toMatch(/Faltam/)
        expect(erroChaveNfe(chaveValida('57'))).toMatch(/55/)
    })
})

describe('NotaFiscalBloco — vendedor', () => {
    it('form atrás da prop formAberto (checkbox "Nota fiscal" mora na fileira do workflow do card)', () => {
        // Fechado por padrão — inclusive quando exigida: o estado fica à vista,
        // o form espera o checkbox do chamador.
        expect(mk(NAO_EXIGIDA, 'vendedor').text()).not.toContain('Anexar chave')
        const w2 = mk(PENDENTE, 'vendedor')
        expect(w2.text()).toContain('pendente')
        expect(w2.text()).not.toContain('Anexar chave')
        // Aberto pela prop.
        expect(mk(NAO_EXIGIDA, 'vendedor', true).text()).toContain('Anexar chave')
        expect(mk(PENDENTE, 'vendedor', true).text()).toContain('Anexar chave')
    })
    it('pendente: aviso com a mensagem; chave inválida bloqueia; chave válida faz POST', async () => {
        apiMock.post.mockResolvedValue({ ok: true, json: async () => ({ id: 'c1', nota_fiscal: ANEXADA }) })
        const w = mk(PENDENTE, 'vendedor', true)
        expect(w.text()).toContain('pendente')
        expect(w.text()).toContain('A lei exige nota fiscal nesta venda')
        const input = w.find('input.n-input__input-el')
        await input.setValue('123')
        expect(w.text()).toMatch(/Faltam/)
        const botao = w.findAll('button').find((b) => b.text().includes('Anexar chave'))!
        expect((botao.element as HTMLButtonElement).disabled).toBe(true)
        await input.setValue(chaveValida())
        expect((botao.element as HTMLButtonElement).disabled).toBe(false)
        await botao.trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/c1/nota-fiscal', { chave: chaveValida() })
        expect(w.emitted()).toBeTruthy()
    })
    it('anexada: chave formatada em grupos, copiar; trocar só com o form aberto', () => {
        const w = mk(ANEXADA, 'vendedor')
        expect(w.text()).toContain('anexada')
        expect(w.text()).toContain(chaveValida().slice(0, 4) + ' ' + chaveValida().slice(4, 8))
        expect(w.text()).toContain('copiar')
        expect(w.text()).not.toContain('Trocar chave')
        expect(mk(ANEXADA, 'vendedor', true).text()).toContain('Trocar chave')
    })
})

describe('NotaFiscalBloco — comprador', () => {
    it('não exigida (informal): texto explicativo, sem botão', () => {
        const w = mk(NAO_EXIGIDA, 'comprador')
        expect(w.text()).toContain('Venda informal')
        expect(w.find('button').exists()).toBe(false)
    })
    it('MEI: "Quero nota fiscal" → POST solicitar-nota', async () => {
        apiMock.post.mockResolvedValue({ ok: true, json: async () => ({ id: 'c1', nota_fiscal: { ...PENDENTE, motivo: 'solicitada' } }) })
        const w = mk(MEI_PODE_PEDIR, 'comprador')
        const botao = w.findAll('button').find((b) => b.text().includes('Quero nota fiscal'))!
        await botao.trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/c1/solicitar-nota', {})
    })
    it('pendente: aviso; anexada: chave e arquivo sem form de anexar', () => {
        const p = mk(PENDENTE, 'comprador')
        expect(p.text()).toContain('pendente')
        expect(p.text()).not.toContain('Anexar chave')
        const a = mk({ ...ANEXADA, arquivo_url: '/auth/compras/c1/nota-fiscal/arquivo', tem_arquivo: true }, 'comprador')
        expect(a.text()).toContain('baixar nota')
        expect(a.text()).not.toContain('Anexar chave')
    })
    it('baixar nota: fetch autenticado do arquivo → download via blob', async () => {
        const criados: string[] = []
        const origCreate = URL.createObjectURL
        const origRevoke = URL.revokeObjectURL
        URL.createObjectURL = ((b: Blob) => { criados.push(b.type); return 'blob:teste' }) as any
        URL.revokeObjectURL = (() => undefined) as any
        try {
            apiMock.get.mockResolvedValue({ ok: true, blob: async () => new Blob(['%PDF'], { type: 'application/pdf' }) })
            const w = mk({ ...ANEXADA, arquivo_url: '/auth/compras/c1/nota-fiscal/arquivo', tem_arquivo: true }, 'vendedor')
            await w.find('[data-test="baixar-nota"]').trigger('click')
            await flushPromises()
            expect(apiMock.get).toHaveBeenCalledWith('/auth/compras/c1/nota-fiscal/arquivo')
            expect(criados).toEqual(['application/pdf'])
        } finally {
            URL.createObjectURL = origCreate
            URL.revokeObjectURL = origRevoke
        }
    })
})
