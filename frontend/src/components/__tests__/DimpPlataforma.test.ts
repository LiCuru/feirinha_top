import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import DimpPlataforma from '../DimpPlataforma.vue'

const apiMock = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

const ok = (body: unknown) => ({ ok: true, json: async () => body, blob: async () => new Blob(['x']) })
const PREVIA = {
  vendas: 2, valor: 160, vendedores: 1,
  fora_pelo_piso: { vendas: 1, valor: 80, vendedores: 1 }, piso: { valor: 3375, quantidade: 30 },
  estados_com_venda: [{ uf: 'PR', vendas: 2, valor: 160 }, { uf: 'SP', vendas: 1, valor: 80 }],
  faltas_do_declarante: ['CNPJ de quem declara (campo obrigatório; sem ele o arquivo é inválido)'],
  ambiente: 'homologacao', avisos: ['1 venda(s) sem endereço de quem comprou: o destino foi presumido como o município de quem vendeu.'],
}
function montar() {
  const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(DimpPlataforma) }) })
  return mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
}

describe('DimpPlataforma — a declaração das vendas na aba Mensalidades', () => {
  beforeEach(() => {
    apiMock.get.mockReset()
    document.body.innerHTML = ''
    ;(URL as any).createObjectURL = vi.fn(() => 'blob:x')
    ;(URL as any).revokeObjectURL = vi.fn()
  })

  it('avisa que é rascunho e só busca os dados quando a pessoa confere o mês', async () => {
    const w = montar()
    expect(w.find('[data-test="dimp-aviso"]').text()).toContain('nunca')
    expect(apiMock.get).not.toHaveBeenCalled()
    w.unmount()
  })

  it('o "?" abre o pequeno manual, com a regra de quem entra e o passo a passo', async () => {
    const w = montar()
    await w.find('[data-test="dimp-ajuda-abrir"]').trigger('click')
    await flushPromises()
    const texto = document.body.textContent ?? ''
    expect(texto).toContain('Quem entra na declaração')
    expect(texto).toMatch(/3\.375,00 ou mais/)
    expect(texto).toContain('30 vendas ou mais')
    expect(texto).toContain('TED-TEF')
    expect(apiMock.get).not.toHaveBeenCalled()
    w.unmount()
  })

  it('conferir mostra o que entra, o que ficou de fora pelo piso, o que falta e os estados com venda', async () => {
    apiMock.get.mockResolvedValue(ok(PREVIA))
    const w = montar()
    await w.find('[data-test="dimp-conferir"]').trigger('click')
    await flushPromises()
    expect(apiMock.get.mock.calls[0]![0]).toMatch(/^\/auth\/plataforma\/dimp\/previa\?mes=\d{4}-\d{2}$/)
    expect(w.find('[data-test="dimp-resumo"]').text()).toContain('2 venda(s)')
    expect(w.find('[data-test="dimp-piso"]').text()).toContain('30 vendas ou mais')
    expect(w.find('[data-test="dimp-faltas"]').text()).toContain('CNPJ de quem declara')
    expect(w.find('[data-test="dimp-avisos"]').text()).toContain('destino foi presumido')
    expect(w.find('[data-test="dimp-baixar-PR"]').exists()).toBe(true)
    expect(w.find('[data-test="dimp-baixar-SP"]').exists()).toBe(true)
    w.unmount()
  })

  it('baixar pede confirmação (o arquivo tem CPF e CNPJ) e só então chama o servidor, com o mês conferido e o estado', async () => {
    apiMock.get.mockResolvedValue(ok(PREVIA))
    const w = montar()
    await w.find('[data-test="dimp-conferir"]').trigger('click')
    await flushPromises()
    const mes = /mes=(\d{4}-\d{2})/.exec(apiMock.get.mock.calls[0]![0])![1]
    await w.find('[data-test="dimp-baixar-PR"]').trigger('click')
    await flushPromises()
    expect(apiMock.get).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain('CPF e CNPJ')
    const sim = document.body.querySelector('[data-test="dimp-confirmar-sim"]') as HTMLElement
    sim.click()
    await flushPromises()
    expect(apiMock.get.mock.calls[1]![0]).toBe(`/auth/plataforma/dimp/arquivo?mes=${mes}&uf=PR`)
    w.unmount()
  })
})
