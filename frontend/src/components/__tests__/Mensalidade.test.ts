import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import MensalidadeCaixa from '../MensalidadeCaixa.vue'
import MensalidadesPlataforma from '../MensalidadesPlataforma.vue'
import MensalidadeAvisoVendas from '../MensalidadeAvisoVendas.vue'

// Mensalidade de quem vende (D93, 2026-11-18): a caixa do cliente nas
// Configurações e o painel da operadora — desde 2026-11-23 na aba de
// administração Mensalidades (/mensalidades), fora das Finanças do grupo.

const { apiMock, confirmarMock, pushMock, rota } = vi.hoisted(() => ({
    rota: { query: {} as Record<string, string> },
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), postForm: vi.fn() },
    confirmarMock: vi.fn(),
    pushMock: vi.fn(),
}))
// A prévia "é este arquivo?" tem modal próprio (App); aqui o teste decide a resposta.
vi.mock('../../utils/confirmarArquivo', () => ({ confirmarArquivo: confirmarMock }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: pushMock }), useRoute: () => rota }))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/imageCompression', () => ({ prepararArquivoParaEnvio: async (f: File) => f }))

const ok = (body: unknown = {}, status = 200) => ({ ok: true, status, json: async () => body })
const negado = (status = 403) => ({ ok: false, status, json: async () => ({ error: 'não' }) })

function montar(comp: any, props: Record<string, unknown>) {
    const Host = defineComponent({ render: () => h(NMessageProvider, null, { default: () => h(comp, props) }) })
    return mount(Host, { global: { plugins: [naive], stubs: { ComprovantesPix: true } } })
}

const PAGAMENTO = { disponivel: true, motivo: null, valor_centavos: 5000, copia_cola: '000201pix', qr_code_base64: null, recebedor: 'Feirinha Top' }
const resumo = (extra: object) => ({
    situacao: 'teste', valido_ate: '2026-12-18T12:00:00.000Z', tolerancia_ate: '2026-12-25T12:00:00.000Z', dias_restantes: 30,
    comprovante_pendente: false, pagamento: PAGAMENTO, comprovantes: [], periodos: [], ...extra,
})

describe('MensalidadeCaixa — o que o cliente vê', () => {
    beforeEach(() => { Object.values(apiMock).forEach((m) => m.mockReset()); confirmarMock.mockReset(); pushMock.mockReset() })

    it('em dia e longe do vencimento: mostra o valor, mas nem QR nem botão de anexar', async () => {
        apiMock.get.mockResolvedValue(ok(resumo({ situacao: 'ativa', pagamento: {
            ...PAGAMENTO, disponivel: false, em_dia: true, copia_cola: null,
            motivo: 'Não há o que pagar agora. O Pix do próximo mês aparece aqui a partir de 11/12/2026, 7 dias antes do vencimento.',
        } })))
        const w = montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(w.find('[data-test="mensalidade-valor"]').text()).toContain('50,00')
        expect(w.find('[data-test="mensalidade-indisponivel"]').text()).toContain('a partir de 11/12/2026')
        expect(w.find('[data-test="mensalidade-copiar"]').exists()).toBe(false)
        expect(w.find('[data-test="mensalidade-anexar"]').exists()).toBe(false)
        expect(w.find('[data-test="mensalidade-arquivo"]').exists()).toBe(false)
    })

    it('fase de teste: diz que não há mensalidade, sem valor, Pix nem a frase de que vender é pago', async () => {
        apiMock.get.mockResolvedValue(ok(resumo({ situacao: 'fase_teste', valido_ate: null, tolerancia_ate: null, dias_restantes: null, pagamento: null })))
        const w = montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(w.find('[data-test="mensalidade-situacao"]').text()).toContain('sem cobrança na fase de teste')
        const texto = w.find('[data-test="mensalidade-texto"]').text()
        expect(texto).toContain('Durante a fase de teste da Feirinha Top não há mensalidade')
        expect(texto).toContain('avisamos antes')
        expect(texto).not.toContain('tem que pagar uma mensalidade')
        expect(w.find('[data-test="mensalidade-valor"]').exists()).toBe(false)
        expect(w.find('[data-test="mensalidade-copiar"]').exists()).toBe(false)
        expect(w.find('[data-test="mensalidade-anexar"]').exists()).toBe(false)
    })

    it('fora da fase de teste, antes do primeiro anúncio: começa dizendo que vender é pago (só na caixa da pessoa)', async () => {
        const semUso = resumo({ situacao: 'sem_uso', valido_ate: null, tolerancia_ate: null, dias_restantes: null })
        apiMock.get.mockResolvedValue(ok(semUso))
        const pessoa = montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(pessoa.find('[data-test="mensalidade-texto"]').text())
            .toMatch(/^Caso você queira vender pela Feirinha Top, tem que pagar uma mensalidade\.\s*O primeiro mês é de teste/)
        const grupo = montar(MensalidadeCaixa, { grupoId: 'g-1' })
        await flushPromises()
        expect(grupo.find('[data-test="mensalidade-texto"]').text()).not.toContain('Caso você queira vender')
    })

    it('mês de teste na última semana: diz até quando vale, mostra o valor e o Pix', async () => {
        apiMock.get.mockResolvedValue(ok(resumo({})))
        const w = montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/mensalidade')
        expect(w.find('[data-test="mensalidade-situacao"]').text()).toBe('mês de teste')
        expect(w.find('[data-test="mensalidade-texto"]').text()).toContain('Mês de teste até')
        expect(w.find('[data-test="mensalidade-valor"]').text()).toContain('50,00')
        expect(w.find('[data-test="mensalidade-copiar"]').exists()).toBe(true)
    })

    it('grupo: pergunta pela mensalidade do grupo e envia o comprovante em nome dele', async () => {
        apiMock.get.mockResolvedValue(ok(resumo({ situacao: 'vencida', dias_restantes: -2 })))
        apiMock.postForm.mockResolvedValue(ok({}, 201))
        const w = montar(MensalidadeCaixa, { grupoId: 'g-1' })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/mensalidade?grupo_id=g-1')
        expect(w.text()).toContain('Mensalidade do grupo')
        expect(w.find('[data-test="mensalidade-texto"]').text()).toContain('Nada muda até')
        const input = w.find('[data-test="mensalidade-arquivo"]')
        const arquivo = new File(['x'], 'pix.png', { type: 'image/png' })
        Object.defineProperty(input.element, 'files', { value: [arquivo], configurable: true })
        // Prévia recusada ("não é este"): nada é enviado.
        confirmarMock.mockResolvedValueOnce(false)
        await input.trigger('change')
        await flushPromises()
        expect(confirmarMock).toHaveBeenCalledWith(arquivo, expect.objectContaining({ confirmar: 'Enviar comprovante' }))
        expect(apiMock.postForm).not.toHaveBeenCalled()
        // Prévia confirmada: envia.
        confirmarMock.mockResolvedValueOnce(true)
        await input.trigger('change')
        await flushPromises()
        const [rota, form] = apiMock.postForm.mock.calls[0]!
        expect(rota).toBe('/auth/mensalidade/comprovante/arquivo')
        expect((form as FormData).get('grupo_id')).toBe('g-1')
        expect(((form as FormData).get('file') as File).name).toBe('pix.png')
        expect(apiMock.get).toHaveBeenCalledTimes(2) // recarrega a situação
    })

    it('chegando com ?mensalidade=1 a tela rola até a caixa; sem o parâmetro, não', async () => {
        const rolar = vi.fn()
        Element.prototype.scrollIntoView = rolar
        apiMock.get.mockResolvedValue(ok(resumo({ situacao: 'vencida' })))
        montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(rolar).not.toHaveBeenCalled()
        rota.query = { mensalidade: '1' }
        montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(rolar).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
        rota.query = {}
    })

    it('cada período é um dropdown: abrindo, aparece o comprovante que o pagou; teste e cortesia dizem que não houve pagamento', async () => {
        apiMock.get.mockResolvedValue(ok(resumo({
            situacao: 'ativa',
            periodos: [
                { id: 'p2', tipo: 'paga', meses: 1, valor_centavos: 5000, valido_de: '2026-11-18T12:00:00.000Z', valido_ate: '2026-12-18T12:00:00.000Z', motivo: null, created_at: '2026-11-18T12:00:00.000Z' },
                { id: 'p1', tipo: 'teste', meses: 1, valor_centavos: 0, valido_de: '2026-10-18T12:00:00.000Z', valido_ate: '2026-11-18T12:00:00.000Z', motivo: null, created_at: '2026-10-18T12:00:00.000Z' },
            ],
            comprovantes: [
                { id: 'c2', status: 'confirmado', valor_centavos: 5000, enviado_em: '2026-11-17T12:00:00.000Z', decidido_em: '2026-11-18T12:00:00.000Z', motivo_recusa: null, arquivo_url: 'x', mensalidade_id: 'p2' },
                { id: 'c1', status: 'recusado', valor_centavos: 5000, enviado_em: '2026-11-16T12:00:00.000Z', decidido_em: '2026-11-16T15:00:00.000Z', motivo_recusa: 'ilegível', arquivo_url: 'y', mensalidade_id: null },
                // Recusado DEPOIS do último pagamento: ainda não há período para ele.
                { id: 'c3', status: 'recusado', valor_centavos: 5000, enviado_em: '2026-11-20T12:00:00.000Z', decidido_em: '2026-11-20T15:00:00.000Z', motivo_recusa: 'valor errado', arquivo_url: 'z', mensalidade_id: null },
            ],
        })))
        const w = montar(MensalidadeCaixa, {})
        await flushPromises()
        const periodos = w.findAll('[data-test="mensalidade-periodo"]')
        expect(periodos).toHaveLength(2)
        // Fechado, o comprovante não aparece; abrindo o período pago, aparece.
        expect(w.find('[data-test="mensalidade-periodo-comprovante"]').exists()).toBe(false)
        await periodos[0]!.find('.n-collapse-item__header-main').trigger('click')
        await flushPromises()
        // Dentro do período pago: o confirmado e o recusado que veio antes dele, com o motivo.
        const doPeriodo = w.findAll('[data-test="mensalidade-periodo-comprovante"]')
        expect(doPeriodo).toHaveLength(2)
        expect(doPeriodo[0]!.text()).toContain('confirmado em 18/11/2026')
        expect(doPeriodo[1]!.text()).toContain('recusado em 16/11/2026')
        expect(doPeriodo[1]!.text()).toContain('Motivo da recusa: ilegível')
        await periodos[1]!.find('.n-collapse-item__header-main').trigger('click')
        await flushPromises()
        expect(w.find('[data-test="mensalidade-periodo-sem-comprovante"]').text()).toContain('Mês de teste: não houve pagamento')
        // O recusado sem pagamento depois ganha um dropdown próprio, o do mês seguinte, "não pago".
        const naoPago = w.find('[data-test="mensalidade-periodo-nao-pago"]')
        expect(naoPago.text()).toContain('18/12/2026 a 18/01/2027')
        expect(naoPago.text()).toContain('não pago')
        expect(naoPago.find('[data-test="mensalidade-comprovante"]').exists()).toBe(false)
        await naoPago.find('.n-collapse-item__header-main').trigger('click')
        await flushPromises()
        const soltos = naoPago.findAll('[data-test="mensalidade-comprovante"]')
        expect(soltos).toHaveLength(1)
        expect(soltos[0]!.text()).toContain('Motivo da recusa: valor errado')
    })

    it('comprovante aguardando conferência: some o Pix, fica o aviso de espera', async () => {
        apiMock.get.mockResolvedValue(ok(resumo({
            situacao: 'vencida', comprovante_pendente: true,
            comprovantes: [{ id: 'c1', status: 'pendente', valor_centavos: 5000, enviado_em: '2026-12-20T12:00:00.000Z', motivo_recusa: null, arquivo_url: '/auth/mensalidade/comprovantes/c1/arquivo' }],
        })))
        const w = montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(w.find('[data-test="mensalidade-pendente"]').text()).toContain('aguardando conferência')
        expect(w.find('[data-test="mensalidade-copiar"]').exists()).toBe(false)
        expect(w.find('[data-test="mensalidade-texto"]').text()).toContain('nada muda enquanto isso')
    })

    it('suspensa: diz o que parou e o que segue normal; recusa mostra o motivo', async () => {
        apiMock.get.mockResolvedValue(ok(resumo({
            situacao: 'suspensa', dias_restantes: -10,
            comprovantes: [{ id: 'c1', status: 'recusado', valor_centavos: 5000, enviado_em: '2026-12-20T12:00:00.000Z', motivo_recusa: 'valor diferente', arquivo_url: 'x' }],
        })))
        const w = montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(w.find('[data-test="mensalidade-situacao"]').text()).toBe('suspensa')
        expect(w.find('[data-test="mensalidade-texto"]').text()).toContain('pedidos já feitos')
        expect(w.find('[data-test="mensalidade-recusado"]').text()).toContain('valor diferente')
        // O recusado fica no dropdown do mês não pago, com a decisão e o motivo.
        await w.find('[data-test="mensalidade-periodo-nao-pago"] .n-collapse-item__header-main').trigger('click')
        await flushPromises()
        const historico = w.findAll('[data-test="mensalidade-comprovante"]')
        expect(historico).toHaveLength(1)
        expect(historico[0]!.text()).toContain('recusado')
        expect(historico[0]!.text()).toContain('Motivo da recusa: valor diferente')
        expect(w.find('[data-test="mensalidade-copiar"]').exists()).toBe(true)
    })

    it('sem preço definido: explica, sem QR nem envio; isenta ou sem permissão: a caixa não aparece', async () => {
        apiMock.get.mockResolvedValue(ok(resumo({ pagamento: { ...PAGAMENTO, disponivel: false, motivo: 'O valor da mensalidade ainda não foi definido.', valor_centavos: null, copia_cola: null } })))
        const w = montar(MensalidadeCaixa, {})
        await flushPromises()
        expect(w.find('[data-test="mensalidade-indisponivel"]').text()).toContain('ainda não foi definido')
        expect(w.find('[data-test="mensalidade-arquivo"]').exists()).toBe(false)

        apiMock.get.mockResolvedValue(ok({ situacao: 'isenta', pagamento: null, comprovantes: [], periodos: [] }))
        const isenta = montar(MensalidadeCaixa, { grupoId: 'plataforma' })
        await flushPromises()
        expect(isenta.find('[data-test="mensalidade-caixa"]').exists()).toBe(false)

        apiMock.get.mockResolvedValue(negado())
        const semPermissao = montar(MensalidadeCaixa, { grupoId: 'g-2' })
        await flushPromises()
        expect(semPermissao.find('[data-test="mensalidade-caixa"]').exists()).toBe(false)
    })
})

const PAINEL = {
    precos: { usuario_centavos: 5000, grupo_centavos: 20000 },
    resumo: {
        clientes: 2, pessoas: 1, grupos: 1, por_situacao: { teste: 0, ativa: 1, cortesia: 1, vencida: 0, suspensa: 0 },
        potencial_mensal_centavos: 25000, pagantes_mensal_centavos: 5000, recebido_total_centavos: 10000,
    },
    meses: [{ mes: '2026-11', recebido_centavos: 10000, pagamentos: 2, cortesia_centavos: 60000, cortesias: 1, teste_centavos: 5000, testes: 1 }],
    comprovantes_pendentes: 1, comprovantes_conferidos: 7,
    clientes: [
        { alvo: { tipo: 'usuario', id: 'u-ana', nome: 'Ana', slug: 'ana' }, situacao: 'ativa', valido_ate: '2026-12-18T12:00:00.000Z', tolerancia_ate: null, dias_restantes: 30, comprovante_pendente: true, preco_centavos: 5000 },
        { alvo: { tipo: 'grupo', id: 'g-hortas', nome: 'Grupo das Hortas', slug: null }, situacao: 'cortesia', valido_ate: '2027-02-18T12:00:00.000Z', tolerancia_ate: null, dias_restantes: 92, comprovante_pendente: false, preco_centavos: 20000 },
    ],
}
const [CP_PENDENTE, CP_CONFIRMADO] = [{
        id: 'cp-1', status: 'pendente', valor_centavos: 5000, observacao: null, enviado_em: '2026-11-18T12:00:00.000Z',
        arquivo_url: '/auth/plataforma/mensalidades/comprovantes/cp-1/arquivo', motivo_recusa: null, decidido_em: null, mensalidade_id: null, alvo: { tipo: 'usuario', id: 'u-ana', nome: 'Ana', slug: 'ana' }, enviado_por: 'Ana', is_pdf: false,
    }, {
        id: 'cp-0', status: 'confirmado', valor_centavos: 5000, observacao: null, enviado_em: '2026-10-18T12:00:00.000Z',
        arquivo_url: '/auth/plataforma/mensalidades/comprovantes/cp-0/arquivo', motivo_recusa: null, decidido_em: '2026-10-19T12:00:00.000Z', mensalidade_id: 'p2', alvo: { tipo: 'usuario', id: 'u-ana', nome: 'Ana', slug: 'ana' }, enviado_por: 'Ana', is_pdf: true,
    }]
const pagina = (itens: unknown[], total: number, n = 1) => ok({ itens, total, pagina: n, por_pagina: 5, paginas: Math.max(Math.ceil(total / 5), 1) })
/** Respostas padrão da operadora; `extra` trata primeiro as rotas que o teste quer mudar. */
const comoOperadora = (extra?: (rota: string) => unknown) => apiMock.get.mockImplementation(async (rota: string) => {
    const r = extra?.(rota)
    if (r) return r
    if (rota.includes('/comprovantes?status=pendente')) return pagina([CP_PENDENTE], 1)
    if (rota.includes('/comprovantes?status=conferidos')) return pagina([CP_CONFIRMADO], 7, Number(new URL(rota, 'http://x').searchParams.get('pagina')))
    if (rota.includes('/historico')) return ok({ periodos: [], comprovantes: [] })
    return ok(PAINEL)
})

describe('MensalidadesPlataforma — a aba da operadora', () => {
    beforeEach(() => { Object.values(apiMock).forEach((m) => m.mockReset()); confirmarMock.mockReset(); pushMock.mockReset() })

    it('servidor recusou ou caiu: nada do painel aparece, e "Tentar de novo" carrega', async () => {
        apiMock.get.mockResolvedValue(negado())
        const w = montar(MensalidadesPlataforma, {})
        await flushPromises()
        // Quem decide quem vê é a rota e o servidor; o painel não pergunta mais "sou operadora?".
        expect(apiMock.get).toHaveBeenCalledWith('/auth/plataforma/mensalidades')
        expect(apiMock.get).not.toHaveBeenCalledWith('/auth/plataforma/mensalidades/operadora')
        expect(w.find('[data-test="mensalidades-plataforma"]').exists()).toBe(false)
        expect(w.find('[data-test="mp-falhou"]').text()).toContain('Não foi possível carregar')

        comoOperadora()
        await w.find('[data-test="mp-tentar"]').trigger('click')
        await flushPromises()
        expect(w.find('[data-test="mensalidades-plataforma"]').exists()).toBe(true)
        expect(w.find('[data-test="mp-falhou"]').exists()).toBe(false)
    })

    it('fase de teste: avisa que a cobrança está desligada; fora dela o aviso não aparece', async () => {
        comoOperadora()
        const fora = montar(MensalidadesPlataforma, {})
        await flushPromises()
        expect(fora.find('[data-test="mp-cobranca-desligada"]').exists()).toBe(false)

        comoOperadora((rota) => (rota === '/auth/plataforma/mensalidades' ? ok({ ...PAINEL, cobranca_desligada: true }) : null))
        const w = montar(MensalidadesPlataforma, {})
        await flushPromises()
        const aviso = w.find('[data-test="mp-cobranca-desligada"]').text()
        expect(aviso).toContain('Cobrança desligada: fase de teste')
        expect(aviso).toContain('ninguém vence nem é suspenso')
    })

    it('mostra as contas, a fila e os clientes', async () => {
        comoOperadora()
        const w = montar(MensalidadesPlataforma, {})
        await flushPromises()
        const contas = w.find('[data-test="mp-contas"]').text()
        expect(contas).toContain('250,00')
        expect(contas).toContain('1 pessoa e 1 grupo')
        expect(contas).toContain('100,00')
        expect(w.find('[data-test="mp-meses"]').text()).toContain('11/2026')
        expect(w.find('[data-test="mp-meses"]').text()).toContain('600,00')
        expect(w.findAll('[data-test="mp-comprovante"]')).toHaveLength(1)
        // Histórico dos recebidos: o já conferido, com a decisão e a data.
        const recebidos = w.findAll('[data-test="mp-recebido"]')
        expect(recebidos).toHaveLength(1)
        expect(recebidos[0]!.text()).toContain('confirmado')
        expect(recebidos[0]!.text()).toContain('conferido em 19/10/2026')
        // As duas listas vêm do servidor, 5 por página; os títulos mostram o total, não o que está na tela.
        expect(apiMock.get).toHaveBeenCalledWith('/auth/plataforma/mensalidades/comprovantes?status=pendente&pagina=1&por_pagina=5')
        expect(apiMock.get).toHaveBeenCalledWith('/auth/plataforma/mensalidades/comprovantes?status=conferidos&pagina=1&por_pagina=5')
        expect(w.find('[data-test="mp-recebidos"]').text()).toContain('Comprovantes já conferidos (7)')
        expect(w.find('[data-test="mp-fila"]').text()).toContain('Comprovantes para conferir (1)')
        // 7 conferidos = 2 páginas: há paginação neles, e não na fila (1 só).
        expect(w.find('[data-test="mp-conferidos-paginas"]').exists()).toBe(true)
        expect(w.find('[data-test="mp-fila-paginas"]').exists()).toBe(false)
        // Ir para a página 2 pede só essa página ao servidor.
        await w.findAll('[data-test="mp-conferidos-paginas"] .n-pagination-item--clickable').find((b) => b.text() === '2')!.trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenLastCalledWith('/auth/plataforma/mensalidades/comprovantes?status=conferidos&pagina=2&por_pagina=5')
        expect(w.findAll('[data-test="mp-cliente"]').map((c) => c.text())).toEqual([
            expect.stringContaining('Ana'), expect.stringContaining('Grupo das Hortas'),
        ])
    })

    it('clientes em ordem alfabética; a busca filtra pelo nome sem ligar para acento ou maiúscula', async () => {
        const cliente = (id: string, nome: string | null, valido_ate: string) =>
            ({ alvo: { tipo: 'usuario', id, nome, slug: null }, situacao: 'ativa', valido_ate, tolerancia_ate: null, dias_restantes: 10, comprovante_pendente: false, preco_centavos: 5000 })
        // O servidor manda por vencimento; a tela reordena pelo nome.
        const clientes = [cliente('1', 'Zélia', '2026-12-01T12:00:00.000Z'), cliente('2', null, '2026-12-02T12:00:00.000Z'), cliente('3', 'ana', '2026-12-03T12:00:00.000Z'), cliente('4', 'José', '2026-12-04T12:00:00.000Z'), cliente('5', 'Álvaro', '2026-12-05T12:00:00.000Z')]
        comoOperadora((rota) => (rota === '/auth/plataforma/mensalidades' ? ok({ ...PAINEL, clientes }) : null))
        const w = montar(MensalidadesPlataforma, {})
        await flushPromises()
        const nomes = () => w.findAll('[data-test="mp-cliente"] .mp-item-topo strong').map((n) => n.text())
        expect(nomes()).toEqual(['Álvaro', 'ana', 'José', 'Zélia', 'Sem nome'])
        await w.find('[data-test="mp-busca"] input').setValue('JOSE')
        expect(nomes()).toEqual(['José'])
        await w.find('[data-test="mp-busca"] input').setValue('al')
        expect(nomes()).toEqual(['Álvaro'])
        await w.find('[data-test="mp-busca"] input').setValue('xyz')
        expect(nomes()).toEqual([])
        expect(w.find('[data-test="mp-busca-vazia"]').text()).toContain('Nenhum cliente com esse nome')
        // O título continua mostrando o total, não o que a busca deixou na tela.
        expect(w.find('[data-test="mp-clientes"]').text()).toContain('Clientes (5)')
    })

    it('confirmar libera 1 mês; recusar exige o motivo', async () => {
        comoOperadora()
        apiMock.post.mockResolvedValue(ok({}))
        const w = montar(MensalidadesPlataforma, {})
        await flushPromises()
        await w.find('[data-test="mp-confirmar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/plataforma/mensalidades/comprovantes/cp-1/confirmar', {})

        await w.find('[data-test="mp-recusar-abrir"]').trigger('click')
        expect(w.find('[data-test="mp-recusar"]').attributes('disabled')).toBeDefined()
        await w.find('[data-test="mp-recusar-motivo"] input').setValue('valor diferente')
        await w.find('[data-test="mp-recusar"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/plataforma/mensalidades/comprovantes/cp-1/recusar', { motivo: 'valor diferente' })
    })

    it('"Ver pagamentos" mostra os períodos e os comprovantes daquele cliente', async () => {
        comoOperadora((rota) => {
            if (rota.includes('/historico?usuario_id=u-ana')) return ok({
                periodos: [
                    { id: 'p2', tipo: 'paga', meses: 1, valor_centavos: 5000, valido_de: '2026-11-18T12:00:00.000Z', valido_ate: '2026-12-18T12:00:00.000Z', motivo: 'comprovante conferido', created_at: '2026-11-18T12:00:00.000Z' },
                    { id: 'p1', tipo: 'teste', meses: 1, valor_centavos: 0, valido_de: '2026-10-18T12:00:00.000Z', valido_ate: '2026-11-18T12:00:00.000Z', motivo: null, created_at: '2026-10-18T12:00:00.000Z' },
                ],
                comprovantes: [CP_PENDENTE, CP_CONFIRMADO],
            })
            return null
        })
        const w = montar(MensalidadesPlataforma, {})
        await flushPromises()
        const ana = w.findAll('[data-test="mp-cliente"]')[0]!
        await ana.find('[data-test="mp-historico-abrir"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/plataforma/mensalidades/historico?usuario_id=u-ana')
        const periodos = ana.findAll('[data-test="mp-periodo"]')
        expect(periodos[0]!.text()).toContain('pago')
        expect(periodos[0]!.text()).toContain('50,00')
        expect(periodos[1]!.text()).toContain('mês de teste')
        // Abrindo o período pago aparece o comprovante dele; o pendente fica na lista à parte.
        expect(ana.find('[data-test="mp-periodo-comprovante"]').exists()).toBe(false)
        await periodos[0]!.find('.n-collapse-item__header-main').trigger('click')
        await flushPromises()
        expect(ana.findAll('[data-test="mp-periodo-comprovante"]')).toHaveLength(1)
        await periodos[1]!.find('.n-collapse-item__header-main').trigger('click')
        await flushPromises()
        expect(ana.find('[data-test="mp-periodo-sem-comprovante"]').text()).toContain('Não houve pagamento')
        // O comprovante que aguarda conferência fica no dropdown do mês ainda não pago.
        const naoPago = ana.find('[data-test="mp-periodo-nao-pago"]')
        expect(naoPago.text()).toContain('não pago')
        await naoPago.find('.n-collapse-item__header-main').trigger('click')
        await flushPromises()
        expect(naoPago.findAll('[data-test="mp-historico-comprovante"]')).toHaveLength(1)
        expect(naoPago.text()).toContain('aguardando conferência')
        // O grupo não enviou comprovante nenhum.
        const grupo = w.findAll('[data-test="mp-cliente"]')[1]!
        await grupo.find('[data-test="mp-historico-abrir"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/plataforma/mensalidades/historico?grupo_id=g-hortas')
        expect(grupo.find('[data-test="mp-historico"]').text()).toContain('Nenhum comprovante enviado')
    })

    it('cortesia vai para a pessoa ou para o grupo certo; preços salvam em centavos', async () => {
        comoOperadora()
        apiMock.post.mockResolvedValue(ok({}, 201))
        apiMock.put.mockResolvedValue(ok({}))
        const w = montar(MensalidadesPlataforma, {})
        await flushPromises()
        const grupo = w.findAll('[data-test="mp-cliente"]')[1]!
        await grupo.find('[data-test="mp-cortesia-abrir"]').trigger('click')
        await grupo.find('[data-test="mp-cortesia-motivo"] input').setValue('grupo piloto')
        await grupo.find('[data-test="mp-cortesia-conceder"]').trigger('click')
        await flushPromises()
        expect(apiMock.post).toHaveBeenCalledWith('/auth/plataforma/mensalidades/cortesia', { grupo_id: 'g-hortas', meses: 1, motivo: 'grupo piloto' })

        // O campo mostra o valor com vírgula e aceita digitar assim: "75,50" → 7550 centavos.
        const pessoa = w.find('[data-test="mp-preco-pessoa"] input')
        expect((pessoa.element as HTMLInputElement).value).toBe('50,00')
        await pessoa.setValue('75,50')
        await w.find('[data-test="mp-preco-salvar"]').trigger('click')
        await flushPromises()
        expect(apiMock.put).toHaveBeenCalledWith('/auth/plataforma/mensalidades/precos', { usuario_centavos: 7550, grupo_centavos: 20000 })
    })
})

describe('MensalidadeAvisoVendas — o aviso ao entrar nas vendas', () => {
    beforeEach(() => { Object.values(apiMock).forEach((m) => m.mockReset()); pushMock.mockReset() })
    const aviso = () => document.body.querySelector('[data-test="mensalidade-aviso-texto"]')
    const limpar = () => { document.body.innerHTML = '' }

    it('em dia, em teste, com comprovante aguardando ou sem permissão: não abre', async () => {
        for (const resposta of [
            ok(resumo({ situacao: 'ativa' })), ok(resumo({ situacao: 'teste' })),
            ok(resumo({ situacao: 'vencida', comprovante_pendente: true })), negado(),
        ]) {
            limpar()
            apiMock.get.mockResolvedValue(resposta)
            montar(MensalidadeAvisoVendas, { grupoId: 'g-1' })
            await flushPromises()
            expect(aviso()).toBeNull()
        }
    })

    it('vencida na tolerância: avisa até quando nada muda; "Pagar agora" leva às Configurações do grupo', async () => {
        limpar()
        apiMock.get.mockResolvedValue(ok(resumo({ situacao: 'vencida', dias_restantes: -1 })))
        montar(MensalidadeAvisoVendas, { grupoId: 'g-1' })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/mensalidade?grupo_id=g-1')
        expect(aviso()!.textContent).toContain('Nada muda até')
        expect(document.body.textContent).toContain('50,00')
        ;(document.body.querySelector('[data-test="mensalidade-aviso-pagar"]') as HTMLElement).click()
        expect(pushMock).toHaveBeenCalledWith({ name: 'atualizar-grupo', params: { grupoId: 'g-1' }, query: { mensalidade: '1' } })
    })

    it('suspensa, lente pessoal: diz o que parou e leva às Configurações do perfil', async () => {
        limpar()
        apiMock.get.mockResolvedValue(ok(resumo({ situacao: 'suspensa', dias_restantes: -10 })))
        montar(MensalidadeAvisoVendas, {})
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/mensalidade')
        expect(aviso()!.textContent).toContain('fora da vitrine')
        ;(document.body.querySelector('[data-test="mensalidade-aviso-pagar"]') as HTMLElement).click()
        expect(pushMock).toHaveBeenCalledWith({ name: 'perfil', query: { mensalidade: '1' } })
    })
})
