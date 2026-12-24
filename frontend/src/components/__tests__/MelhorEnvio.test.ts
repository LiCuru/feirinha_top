import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import AvisoSeguroEnvio from '../AvisoSeguroEnvio.vue'
import MelhorEnvioConta from '../MelhorEnvioConta.vue'
import EtiquetaFrete from '../EtiquetaFrete.vue'

// Melhor Envio (2026-11-29): a caixa de conexão da conta em Configurações e o
// botão de etiqueta no card da fila de Entregas.

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })
const recusa = (error: string) => ({ ok: false, status: 400, json: async () => ({ error }) })

function montar(comp: any, props: Record<string, unknown>) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(comp, props) }) })
    // O modal de confirmação é teleportado para o body.
    return mount(Host, { global: { plugins: [naive] }, attachTo: document.body })
}
const noBody = (sel: string) => document.body.querySelector(sel) as HTMLElement | null

beforeEach(() => { Object.values(apiMock).forEach((m) => m.mockReset()); document.body.innerHTML = '' })

describe('MelhorEnvioConta — Configurações', () => {
    it('servidor sem a integração: a caixa não aparece', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: false, conectada: false, desde: null }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        expect(w.find('[data-test="melhor-envio-conta"]').exists()).toBe(false)
    })

    // D117 (2026-12-05): o despacho só liga com a conta conectada — a caixa
    // avisa a tela de fora do estado, e a tela trava a chave por ele.
    it('avisa a tela de fora se a integração existe e se a conta está conectada', async () => {
        const visto: unknown[] = []
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: true, desde: '2026-11-29T12:00:00.000Z' }))
        montar(MelhorEnvioConta, { onEstado: (v: unknown) => visto.push(v) })
        await flushPromises()
        expect(visto).toEqual([{ disponivel: true, conectada: true }])

        apiMock.get.mockResolvedValue(ok({ disponivel: false, conectada: false, desde: null }))
        montar(MelhorEnvioConta, { onEstado: (v: unknown) => visto.push(v) })
        await flushPromises()
        expect(visto[1]).toEqual({ disponivel: false, conectada: false })

        // Falha ao consultar conta como "não conectada": a chave fica travada.
        apiMock.get.mockRejectedValue(new Error('rede'))
        montar(MelhorEnvioConta, { onEstado: (v: unknown) => visto.push(v) })
        await flushPromises()
        expect(visto[2]).toEqual({ disponivel: false, conectada: false })
    })

    it('sem conta: distingue o frete pago no Pix da etiqueta paga com o saldo da carteira', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: false, desde: null }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        expect(w.text()).toContain('paga o frete junto com o pedido, no Pix')
        expect(w.text()).toContain('Você paga a etiqueta com o saldo da carteira')
        expect(w.get('[data-test="melhor-envio-conectar"]').text()).toBe('Conectar minha conta')
        expect(w.text()).not.toMatch(/estimad|balcão/)
    })

    it('sem conta: explica o que vai para o Melhor Envio e pede a URL de autorização (com o grupo, na conta do grupo)', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: false, desde: null }))
        apiMock.post.mockResolvedValue(recusa('sem permissão'))
        const w = montar(MelhorEnvioConta, { grupoId: 'g-1' })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/melhor-envio?grupo_id=g-1')
        expect(w.text()).toContain('o nome, o CPF ou CNPJ')
        expect(w.text()).toContain('O grupo paga a etiqueta com o saldo da carteira')
        await w.find('[data-test="melhor-envio-conectar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/melhor-envio/conectar', { grupo_id: 'g-1' })
    })

    it('quem não gerencia o grupo vê o estado, mas não o botão', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: false, desde: null }))
        const w = montar(MelhorEnvioConta, { grupoId: 'g-1', podeEditar: false })
        await flushPromises()
        expect(w.find('[data-test="melhor-envio-conta"]').exists()).toBe(true)
        expect(w.find('[data-test="melhor-envio-conectar"]').exists()).toBe(false)
    })

    it('conectada: mostra desde quando e desconecta só depois de confirmar', async () => {
        apiMock.get.mockResolvedValue(ok({ disponivel: true, conectada: true, desde: '2026-11-29T12:00:00.000Z' }))
        apiMock.delete.mockResolvedValue(ok({ conectada: false }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        expect(w.find('[data-test="melhor-envio-conectada"]').text()).toContain('29/11/2026')
        await w.find('[data-test="melhor-envio-desconectar"]').trigger('click')
        await flushPromises()
        expect(apiMock.delete).not.toHaveBeenCalled()
        expect(document.body.textContent).toContain('etiquetas já compradas continuam válidas')
        noBody('[data-test="melhor-envio-desconectar-confirmar"]')!.click()
        await flushPromises()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/melhor-envio')
    })
})

// 2026-12-13: a caixa diz de quem é a conta do Melhor Envio e avisa quando a
// mesma conta está conectada em outro lugar. Mostra e avisa; não proíbe.
describe('MelhorEnvioConta — de quem é a conta', () => {
    const base = { disponivel: true, conectada: true, desde: '2026-12-13T12:00:00.000Z' }

    it('mostra o nome e o e-mail da conta do Melhor Envio; sem outra conexão, sem aviso', async () => {
        apiMock.get.mockResolvedValue(ok({ ...base, conta: { email: 'maria@exemplo.test', nome: 'Maria das Dores' }, tambem_em: [] }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        const linha = w.find('[data-test="melhor-envio-de-quem"]').text()
        expect(linha).toContain('Maria das Dores')
        expect(linha).toContain('maria@exemplo.test')
        expect(w.find('[data-test="melhor-envio-tambem-em"]').exists()).toBe(false)
        expect(w.find('[data-test="melhor-envio-sem-identificacao"]').exists()).toBe(false)
    })

    it('a mesma conta em outra pessoa e num grupo: avisa com os nomes, e o botão de desconectar continua', async () => {
        apiMock.get.mockResolvedValue(ok({ ...base, conta: { email: 'maria@exemplo.test', nome: 'Maria' }, tambem_em: [{ tipo: 'pessoa', nome: 'Outra Conta' }, { tipo: 'grupo', nome: 'Ateliê' }] }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        const aviso = w.find('[data-test="melhor-envio-tambem-em"]').text()
        expect(aviso).toContain('Outra Conta (pessoa), Ateliê (grupo)')
        expect(aviso).toContain('mesma carteira')
        expect(w.find('[data-test="melhor-envio-desconectar"]').exists()).toBe(true)
    })

    it('conexão antiga, sem identificação: explica e sugere conectar de novo', async () => {
        apiMock.get.mockResolvedValue(ok({ ...base, conta: null, tambem_em: [] }))
        const w = montar(MelhorEnvioConta, {})
        await flushPromises()
        expect(w.find('[data-test="melhor-envio-sem-identificacao"]').text()).toContain('conecte de novo')
        expect(w.find('[data-test="melhor-envio-de-quem"]').exists()).toBe(false)
    })
})

describe('Seguro do envio por transportadora', () => {
    it('explica a exigência da nota mesmo com a preferência de seguro desmarcada', () => {
        const w = mount(AvisoSeguroEnvio, { props: { obrigatorio: true, ativo: false } })
        expect(w.text()).toContain('seguro no valor da nota')
        expect(w.text()).not.toContain('Sem seguro')
    })

    it('distingue cobertura, risco do grupo e custo de anexar nota depois da venda', async () => {
        const w = mount(AvisoSeguroEnvio, { props: { obrigatorio: false, ativo: true, grupo: true } })
        expect(w.text()).toContain('cobre o valor dos produtos')
        await w.setProps({ ativo: false })
        expect(w.text()).toContain('O grupo assume')
        expect(w.text()).toContain('A etiqueta pode custar mais')
    })
})

describe('EtiquetaFrete — card da fila de Entregas', () => {
    // 2026-12-13: com a etiqueta comprada, o código de rastreio aparece com o link para acompanhar.
    it('etiqueta comprada: mostra o código de rastreio e o link é sempre o Melhor Rastreio (2026-12-20)', () => {
        const jad = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: true, servico: 'Jadlog .Com', coleta: false, rastreioInicial: '604802117' })
        expect(jad.find('[data-test="etiqueta-rastreio"]').text()).toContain('604802117')
        expect(jad.find('[data-test="etiqueta-rastreio-link"]').attributes('href')).toBe('https://www.melhorrastreio.com.br/rastreio/604802117')
        jad.unmount()
        const cor = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: true, servico: 'Correios PAC', coleta: false, rastreioInicial: 'AA123456789BR' })
        // Mesmo um código com cara de Correios: o da etiqueta é o do Melhor Envio.
        expect(cor.find('[data-test="etiqueta-rastreio-link"]').attributes('href')).toBe('https://www.melhorrastreio.com.br/rastreio/AA123456789BR')
        cor.unmount()
        const sem = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: true, servico: 'Jadlog .Com', coleta: false })
        expect(sem.find('[data-test="etiqueta-rastreio"]').exists()).toBe(false)
        sem.unmount()
    })

    // 2026-12-13: a cotação diz sempre se o serviço tem coleta ou não.
    it('antes de gerar a etiqueta: diz "sem coleta" quando o serviço não busca; pedido antigo, sem a informação, não diz nada', () => {
        const sem = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: false, servico: 'Correios PAC', coleta: false })
        expect(sem.find('[data-test="etiqueta-coleta"]').text()).toBe('Sem coleta: você leva o pacote a um ponto de postagem.')
        // 2026-12-13: "ponto de postagem" é link para o mapa de pontos parceiros.
        const link = sem.find('[data-test="etiqueta-pontos"]')
        expect(link.text()).toBe('ponto de postagem')
        expect(link.attributes('href')).toBe('https://lp.melhorenvio.com.br/ponto-parceiro/')
        expect(link.attributes('target')).toBe('_blank')
        const comprada = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: true, servico: 'Jadlog .Com', coleta: false })
        expect(comprada.find('[data-test="etiqueta-pontos"]').text()).toBe('ponto de postagem da transportadora')
        expect(comprada.find('[data-test="etiqueta-pontos"]').attributes('href')).toBe('https://lp.melhorenvio.com.br/ponto-parceiro/')
        comprada.unmount()
        sem.unmount()
        const antigo = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: false, servico: 'Correios PAC', coleta: null })
        expect(antigo.find('[data-test="etiqueta-coleta"]').exists()).toBe(false)
        antigo.unmount()
    })

    // D158 (2026-12-20): a etiqueta só é gerada com a chave da nota no pedido.
    it('sem a nota fiscal no pedido: o botão de gerar fica travado e a tela diz o que falta', () => {
        const sem = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: false, servico: 'Correios PAC', coleta: false, temNota: false })
        expect(sem.find('[data-test="etiqueta-gerar"]').attributes('disabled')).toBeDefined()
        expect(sem.find('[data-test="etiqueta-sem-nota"]').text()).toContain('Falta a nota fiscal')
        sem.unmount()
        const com = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: false, servico: 'Correios PAC', coleta: false, temNota: true })
        expect(com.find('[data-test="etiqueta-gerar"]').attributes('disabled')).toBeUndefined()
        expect(com.find('[data-test="etiqueta-sem-nota"]').exists()).toBe(false)
        com.unmount()
    })

    it('sem etiqueta: gerar pede confirmação (sai dinheiro da carteira) e avisa o card', async () => {
        apiMock.post.mockResolvedValue(ok({ id: 'c-1' }))
        const w = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: false, servico: 'Jadlog .Package', coleta: true })
        expect(w.text()).toContain('Jadlog .Package')
        expect(w.find('[data-test="etiqueta-coleta"]').text()).toContain('Com coleta')
        await w.find('[data-test="etiqueta-gerar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).not.toHaveBeenCalled()
        noBody('[data-test="etiqueta-confirmar"]')!.click()
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/c-1/frete-etiqueta', {})
        expect(w.findComponent(EtiquetaFrete).emitted('mudou')).toEqual([[true]])
    })

    it('recusa do servidor (saldo insuficiente) não marca o card como tendo etiqueta', async () => {
        apiMock.post.mockResolvedValue(recusa('Confira o saldo da sua carteira no Melhor Envio'))
        const w = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: false })
        await w.find('[data-test="etiqueta-gerar"]').trigger('click')
        await flushPromises()
        noBody('[data-test="etiqueta-confirmar"]')!.click()
        await flushPromises()
        expect(w.findComponent(EtiquetaFrete).emitted('mudou')).toBeUndefined()
        expect(document.body.textContent).toContain('Confira o saldo')
    })

    it('com etiqueta: imprimir vira um link para tocar; sem coleta, orienta a postar', async () => {
        apiMock.get.mockResolvedValue(ok({ url: 'https://melhorenvio.com.br/imprimir/abc', status: 'generated', rastreio: null }))
        const w = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: true, servico: 'Correios PAC', coleta: false })
        expect(w.find('[data-test="etiqueta-ok"]').text()).toContain('Correios PAC')
        expect(w.text()).toContain('ponto de postagem')
        await w.find('[data-test="etiqueta-imprimir"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/compras/c-1/frete-etiqueta')
        expect(w.find('[data-test="etiqueta-link"]').attributes('href')).toBe('https://melhorenvio.com.br/imprimir/abc')
    })

    it('com etiqueta e coleta: diz que a transportadora busca; cancelar confirma antes', async () => {
        apiMock.delete.mockResolvedValue(ok({ id: 'c-1' }))
        const w = montar(EtiquetaFrete, { compraId: 'c-1', temEtiqueta: true, coleta: true })
        expect(w.text()).toContain('busca o pacote')
        await w.find('[data-test="etiqueta-cancelar"]').trigger('click')
        await flushPromises()
        expect(apiMock.delete).not.toHaveBeenCalled()
        noBody('[data-test="etiqueta-confirmar"]')!.click()
        await flushPromises()
        expect(apiMock.delete).toHaveBeenCalledWith('/auth/compras/c-1/frete-etiqueta')
        expect(w.findComponent(EtiquetaFrete).emitted('mudou')).toEqual([[false]])
    })
})
