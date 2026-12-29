import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import naive, { NMessageProvider } from 'naive-ui'
import RepassesGrupo from '../RepassesGrupo.vue'
import { setGrupoContexto } from '../../stores/GrupoContexto'

// D42 — Repasses por pessoa: a face do grupo mostra a tabela por favorecido
// (pessoa com ou sem conta, ou quem publicou no legado); a pendência de uma
// pessoa paga por `pessoa_id`; a de entrega continua pela conta.

const { apiMock, uploadMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
    uploadMock: vi.fn(),
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))
vi.mock('../../utils/comprovante', () => ({ enviarComprovanteRepasseArquivo: uploadMock }))
// O preview "é este arquivo?" tem modal próprio (App); aqui a pessoa sempre confirma.
vi.mock('../../utils/confirmarArquivo', () => ({ confirmarArquivo: async () => true }))

const ok = (body: unknown = {}, status = 200) => ({ ok: true, status, json: async () => body })
const PERMISSOES_GESTOR = { can_manage: true, is_creator: true, permissoes: [] }

const PEND_CIDA = {
    produtor: { id: null, nome: 'Dona Cida' }, produtor_id: null, pessoa_id: 'p-cida', sem_conta: true, nome: 'Dona Cida',
    papel: 'produtor', pix_key: 'cida@pix', total: 10, compras: [{ compra_id: 'c1', valor: 10, liberado_em: '2026-09-01T12:00:00.000Z' }],
    copia_cola: '000201pix', qr_code_base64: null,
}
const PEND_JOANA = {
    produtor: { id: 'u-joana', nome: 'Joana' }, produtor_id: 'u-joana', pessoa_id: 'p-joana', sem_conta: false, nome: 'Joana',
    papel: 'produtor', pix_key: 'joana@pix', total: 20, compras: [{ compra_id: 'c1', valor: 20 }], copia_cola: 'x', qr_code_base64: null,
}
const PEND_ENTREGA = {
    produtor: { id: 'u-carlos', nome: 'Carlos' }, produtor_id: 'u-carlos', pessoa_id: null, sem_conta: false, nome: 'Carlos',
    papel: 'entrega', pix_key: null, total: 5, compras: [{ compra_id: 'c2', valor: 5 }], copia_cola: null, qr_code_base64: null,
}
const POR_PESSOA = [
    { favorecido: { pessoa_id: 'p-cida', usuario_id: null, nome: 'Dona Cida', username_slug: null, sem_conta: true }, vendido: 10, quinhao: 10, repassado: 0, pago: 0, aguardando_comprovante: 0, pendente: 10, compras: 1, atraso_dias: 3, atrasado: false },
    // Joana: R$ 20 no ledger — R$ 12 com comprovante (pago) e R$ 8 registrados ainda sem comprovante.
    { favorecido: { pessoa_id: 'p-joana', usuario_id: 'u-joana', nome: 'Joana', username_slug: 'joana', sem_conta: false }, vendido: 20, quinhao: 20, repassado: 20, pago: 12, aguardando_comprovante: 8, pendente: 0, compras: 1, atraso_dias: 0, atrasado: false },
]
const SEM_ATRASO = { atrasado: false, limite_dias: 30, dias: 3, total: 0, total_atrasado: 0, favorecidos: [] }
const COM_ATRASO = {
    atrasado: true, limite_dias: 30, dias: 41, total: 10, total_atrasado: 10,
    favorecidos: [{ pessoa_id: 'p-cida', usuario_id: null, nome: 'Dona Cida', sem_conta: true, total: 10, atrasado: 10, dias: 41 }],
}
const LOTE_CIDA = {
    id: 'l1', grupo: { id: 'g1', nome: 'Associação' }, produtor: null, pessoa: { id: 'p-cida', nome: 'Dona Cida', sem_conta: true }, favorecido_nome: 'Dona Cida',
    valor: 10, pago_por: { id: 'u-maria', nome: 'Maria' }, pago_em: '2026-09-02T12:00:00.000Z', confirmado_em: null, papel: 'produtor', compras: [], comprovantes: [],
}

function mockApi(pendencias: unknown[] = [PEND_CIDA, PEND_JOANA, PEND_ENTREGA], lotes: unknown[] = [], porPessoa: unknown[] = POR_PESSOA, atraso: unknown = SEM_ATRASO) {
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
        if (url.includes('/repasses/pendencias')) return ok(pendencias)
        if (url.includes('/repasses/por-pessoa')) return ok(porPessoa)
        if (url.includes('/repasses/atraso')) return ok(atraso)
        if (url.endsWith('/repasses')) return ok(lotes)
        return ok([])
    })
}

const Host = defineComponent({
    components: { NMessageProvider, RepassesGrupo },
    template: '<n-message-provider><repasses-grupo /></n-message-provider>',
})

async function mountRepasses() {
    const wrapper = mount(Host, { global: { plugins: [naive] } })
    await flushPromises()
    return { wrapper, vm: wrapper.findComponent(RepassesGrupo).vm as any }
}

function eventoArquivo() {
    const input = document.createElement('input')
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'pix.png', { type: 'image/png' })] })
    return { target: input } as unknown as Event
}

describe('RepassesGrupo — por pessoa (D42)', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        document.getElementById('app-bottom-slot')?.remove()
        const slot = document.createElement('div'); slot.id = 'app-bottom-slot'; document.body.appendChild(slot)
        apiMock.post.mockResolvedValue(ok({ id: 'lote-novo' }))
        uploadMock.mockResolvedValue(ok({}))
        // O store de permissões consulta a API no instante em que a lente muda —
        // o mock precisa existir ANTES, senão ele falha fechado e a tela cai em "meus".
        mockApi()
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
    })

    it('mostra a tabela "Por pessoa" no mesmo recorte e marca quem não tem conta', async () => {
        const { wrapper } = await mountRepasses()
        expect(apiMock.get.mock.calls.some(([u]) => String(u).startsWith('/auth/grupos/g1/repasses/por-pessoa?desde='))).toBe(true)
        const linhas = wrapper.findAll('[data-test="por-pessoa-linha"]')
        expect(linhas.length).toBe(2)
        expect(linhas[0]!.text()).toContain('Dona Cida')
        expect(linhas[0]!.text()).toContain('sem conta')
        expect(linhas[0]!.text()).toContain('10,00')
        expect(linhas[1]!.text()).not.toContain('sem conta')
        // Pendência da Cida também leva a tag.
        const cards = wrapper.findAll('[data-test="pendencia"]')
        expect(cards.length).toBe(3)
        expect(cards[0]!.text()).toContain('sem conta')
        setGrupoContexto(null)
    })

    // 2026-10-22: a pendência diz de qual semana é — as vendas agrupadas pela
    // janela do ciclo em que vencem, uma linha por semana quando há mais de uma.
    it('cada pendência diz de qual semana é, uma linha por semana, com o valor e o vencimento', async () => {
        const duasSemanas = {
            ...PEND_JOANA, total: 30,
            compras: [
                { compra_id: 'c1', valor: 20, liberado_em: '2026-10-05T12:00:00.000Z', vence_em: '2026-10-09T03:00:00.000Z', ciclo: 'semanal', ciclo_de: '2026-10-03T03:00:00.000Z', ciclo_ate: '2026-10-09T03:00:00.000Z' },
                { compra_id: 'c2', valor: 10, liberado_em: '2026-10-12T12:00:00.000Z', vence_em: '2026-10-16T03:00:00.000Z', ciclo: 'semanal', ciclo_de: '2026-10-10T03:00:00.000Z', ciclo_ate: '2026-10-16T03:00:00.000Z' },
            ],
        }
        mockApi([duasSemanas])
        const { wrapper } = await mountRepasses()
        const semanas = wrapper.findAll('[data-test="pendencia-semana"]')
        expect(semanas).toHaveLength(2)
        expect(semanas[0]!.text()).toContain('Semana de 03/10 a 09/10')
        expect(semanas[0]!.text()).toContain('1 venda')
        expect(semanas[0]!.text()).toMatch(/R\$\s?20,00/)
        expect(semanas[0]!.text()).toContain('venceu')
        expect(semanas[0]!.text()).toContain('09/10')
        expect(semanas[1]!.text()).toContain('Semana de 10/10 a 16/10')
        expect(semanas[1]!.text()).toMatch(/R\$\s?10,00/)
        // Grupo sem dia de repasse: diz que vence na liberação.
        mockApi([PEND_CIDA])
        const { wrapper: w2 } = await mountRepasses()
        expect(w2.find('[data-test="pendencia-semana"]').text()).toContain('Sem dia de repasse')
    })

    it('"Por pessoa" mostra o PAGO; valor registrado sem comprovante vira etiqueta na pessoa, não coluna', async () => {
        const { wrapper } = await mountRepasses()
        const linhas = wrapper.findAll('[data-test="por-pessoa-linha"]')
        const joana = linhas[1]!
        // Na tabela os valores vão sem "R$" (o título diz "valores em R$"): cabe no celular.
        expect(joana.find('[data-test="por-pessoa-pago"]').text()).toBe('12,00')
        expect(wrapper.find('[data-test="por-pessoa-aguardando"]').exists()).toBe(false)
        expect(wrapper.find('[data-test="por-pessoa"]').text()).not.toContain('Sem comprovante')
        expect(joana.find('[data-test="por-pessoa-falta-comprovante"]').text()).toContain('8,00')
        expect(linhas[0]!.find('[data-test="por-pessoa-falta-comprovante"]').exists()).toBe(false)
        // O "i" no canto da tabela explica as colunas.
        expect(document.body.textContent).not.toContain('O Quinhão pode ser maior')
        await wrapper.find('[data-test="por-pessoa-info"]').trigger('click')
        await nextTick()
        expect(document.body.textContent).toContain('o Quinhão pode ser maior que Pago + Pendente')
        expect(document.body.textContent).toContain('7 dias')
        expect(joana.find('[data-test="por-pessoa-atraso"]').exists()).toBe(false)
        // Sem atraso, nada de faixa vermelha.
        expect(wrapper.find('[data-test="repasse-atraso"]').exists()).toBe(false)
        setGrupoContexto(null)
    })

    it('atraso (> 30 dias sem repassar o quinhão): faixa vermelha com quem espera, sem falar em trava nem em moderação (D174)', async () => {
        mockApi(undefined, undefined, [{ ...POR_PESSOA[0], atraso_dias: 41, atrasado: true }], COM_ATRASO)
        setGrupoContexto(null)
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
        const { wrapper } = await mountRepasses()
        await nextTick()
        expect(apiMock.get.mock.calls.some(([u]) => String(u) === '/auth/grupos/g1/repasses/atraso')).toBe(true)
        const faixa = wrapper.find('[data-test="repasse-atraso"]')
        expect(faixa.exists()).toBe(true)
        expect(faixa.text()).toContain('41 dias')
        expect(faixa.text()).toContain('Dona Cida')
        expect(faixa.text()).not.toMatch(/anúncio|moderação/i)
        expect(wrapper.find('[data-test="por-pessoa-atraso"]').text()).toContain('41 dias')
        setGrupoContexto(null)
    })

    it('atraso fora do período: a faixa oferece "Mostrar as pendências vencidas" e o aviso de lista vazia aponta para Tudo', async () => {
        // Recorte de 7 dias sem pendência nenhuma, mas o grupo deve R$ 10 há 41 dias.
        mockApi([], [], [], COM_ATRASO)
        setGrupoContexto(null)
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
        const { wrapper, vm } = await mountRepasses()
        await nextTick()
        expect(wrapper.find('[data-test="repasse-atraso"]').exists()).toBe(true)
        expect(wrapper.text()).toContain('há repasse vencido fora dele')
        const btn = wrapper.find('[data-test="atraso-ver-tudo"]')
        expect(btn.exists()).toBe(true)
        // O servidor devolve a pendência quando o recorte vira "Tudo".
        mockApi([PEND_CIDA], [], POR_PESSOA, COM_ATRASO)
        await btn.trigger('click')
        await flushPromises(); await nextTick()
        expect(vm.periodoPreset).toBe('all')
        expect(apiMock.get.mock.calls.some(([u]) => String(u) === '/auth/grupos/g1/repasses/pendencias')).toBe(true)
        expect(wrapper.findAll('[data-test="pendencia"]').length).toBe(1)
        expect(wrapper.find('[data-test="atraso-ver-tudo"]').exists()).toBe(false)
        setGrupoContexto(null)
    })

    it('pagar: pessoa vai por pessoa_id (com ou sem conta); entrega vai pela conta', async () => {
        const { vm } = await mountRepasses()
        await vm.enviarComprovantePendencia(PEND_CIDA, eventoArquivo())
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g1/repasses', { pessoa_id: 'p-cida', papel: 'produtor', compra_ids: ['c1'] })
        expect(uploadMock).toHaveBeenCalledWith('lote-novo', expect.any(File))
        await vm.enviarComprovantePendencia(PEND_JOANA, eventoArquivo())
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g1/repasses', { pessoa_id: 'p-joana', papel: 'produtor', compra_ids: ['c1'] })
        await vm.enviarComprovantePendencia(PEND_ENTREGA, eventoArquivo())
        expect(apiMock.post).toHaveBeenLastCalledWith('/auth/grupos/g1/repasses', { produtor_id: 'u-carlos', papel: 'entrega', compra_ids: ['c2'] })
        setGrupoContexto(null)
    })

    it('face do grupo: lotes que devem comprovante vêm primeiro e o botão de anexar fica verde', async () => {
        const comProva = { ...LOTE_CIDA, id: 'l-prova', copia_cola: '000201PIXDOLOTE', pago_em: '2026-09-05T12:00:00.000Z', comprovantes: [{ id: 'cp', imagem_url: null, enviado_em: '2026-09-05T12:01:00.000Z', rejeitado_em: null }] }
        const semProva = { ...LOTE_CIDA, id: 'l-sem', pago_em: '2026-09-01T12:00:00.000Z', comprovantes: [] }
        const recusado = { ...LOTE_CIDA, id: 'l-rec', pago_em: '2026-09-03T12:00:00.000Z', contestado: true, comprovantes: [{ id: 'cp2', imagem_url: null, enviado_em: '2026-09-03T12:01:00.000Z', rejeitado_em: '2026-09-03T13:00:00.000Z' }] }
        const confirmado = { ...LOTE_CIDA, id: 'l-ok', pago_em: '2026-09-04T12:00:00.000Z', confirmado_em: '2026-09-04T13:00:00.000Z', comprovantes: [] }
        // Servidor manda do mais recente ao mais antigo.
        mockApi([], [comProva, confirmado, recusado, semProva], [])
        setGrupoContexto(null)
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
        const { wrapper } = await mountRepasses()
        await nextTick()
        const ids = wrapper.findAll('[data-test="lote"]').map((d) => d.attributes('id'))
        // Devem comprovante (recusado, sem prova) primeiro, do mais recente; depois os outros.
        expect(ids).toEqual(['lote-l-rec', 'lote-l-sem', 'lote-l-prova', 'lote-l-ok'])
        expect(wrapper.findAll('[data-test="btn-anexar-pendente"]').length).toBe(2)
        expect(wrapper.find('#lote-l-prova [data-test="btn-anexar"]').exists()).toBe(true)
        expect(wrapper.find('#lote-l-rec').classes()).toContain('repasse-card-deve-comprovante')
        expect(wrapper.find('#lote-l-prova').classes()).not.toContain('repasse-card-deve-comprovante')
        // Comprovante anexado = pago, sem esperar confirmação de quem recebe.
        expect(wrapper.find('#lote-l-prova [data-test="lote-pago"]').text()).toContain('pago — comprovante anexado')
        expect(wrapper.find('#lote-l-sem [data-test="lote-sem-comprovante"]').exists()).toBe(true)
        // Auditoria: lote com copia-e-cola guardado mostra o bloco do Pix usado, fechado.
        expect(wrapper.find('#lote-l-prova [data-test="pix-usado-abrir"]').exists()).toBe(true)
        expect(wrapper.find('#lote-l-prova [data-test="pix-usado-corpo"]').exists()).toBe(false)
        expect(wrapper.find('#lote-l-sem [data-test="pix-usado"]').exists()).toBe(false)
        expect(wrapper.text()).not.toContain('aguardando confirmação')
        setGrupoContexto(null)
    })

    // A conexão cai durante o upload (celular pelo túnel, 02/11/2026): o
    // servidor pode ter recebido o arquivo e só a resposta se perdeu. Depois
    // de recarregar, a tela diz se chegou (não reenviar) ou se falhou mesmo.
    it('upload que cai na rede: recarrega e avisa que o comprovante chegou — ou que falhou mesmo', async () => {
        const semProva = { ...LOTE_CIDA, id: 'l-sem', comprovantes: [] }
        const comProva = { ...semProva, comprovantes: [{ id: 'cp', imagem_url: null, enviado_em: '2026-11-02T21:42:00.000Z', rejeitado_em: null }] }
        mockApi([], [semProva], [])
        setGrupoContexto(null)
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
        const { vm } = await mountRepasses()
        // Chegou: a lista recarregada já traz o comprovante.
        mockApi([], [comProva], [])
        uploadMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
        await vm.enviarComprovanteLote('l-sem', eventoArquivo())
        await flushPromises()
        expect(document.body.textContent).toContain('Não precisa reenviar')
        // Falhou mesmo: a contagem não cresceu.
        uploadMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
        await vm.enviarComprovanteLote('l-sem', eventoArquivo())
        await flushPromises()
        expect(document.body.textContent).toContain('Confira a conexão')
        setGrupoContexto(null)
    })

    it('lote de pessoa sem conta e sem comprovante: nome dela e "falta anexar o comprovante"', async () => {
        mockApi([], [LOTE_CIDA], [])
        setGrupoContexto(null)
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
        const { wrapper } = await mountRepasses()
        await nextTick()
        const lote = wrapper.find('[data-test="lote"]')
        expect(lote.text()).toContain('Dona Cida')
        expect(lote.text()).toContain('falta anexar o comprovante')
        expect(lote.text()).not.toContain('aguardando confirmação')
        expect(wrapper.find('[data-test="por-pessoa"]').exists()).toBe(false)
        setGrupoContexto(null)
    })
})

// Meus repasses — o cabeçalho do lote em linhas rótulo/valor: título com a data
// do repasse, quem pagou e as datas das minhas (não) confirmações, em ordem
// cronológica. O filtro de período é o mesmo da face do grupo, aplicado aqui
// no cliente pela data do repasse.
describe('RepassesGrupo — Meus repasses', () => {
    const HOJE = new Date(); HOJE.setHours(12, 0, 0, 0)
    const diasAtras = (n: number) => new Date(HOJE.getTime() - n * 24 * 60 * 60 * 1000).toISOString()
    const LOTE_MEU = {
        id: 'lm1', grupo: { id: 'g1', nome: 'Associação' }, produtor: { id: 'u-eu', nome: 'Eu' }, valor: 15,
        pago_por: { id: 'u-maria', nome: 'Maria' }, pago_em: diasAtras(3), confirmado_em: diasAtras(1), papel: 'produtor', compras: [],
        // Servidor manda do mais novo para o mais velho; envios e recusas vieram ANTES da confirmação.
        comprovantes: [
            { id: 'cp2', imagem_url: null, enviado_em: diasAtras(2.5), rejeitado_em: diasAtras(2) },
            { id: 'cp1', imagem_url: null, enviado_em: diasAtras(3.5), rejeitado_em: diasAtras(3) },
        ],
    }
    const LOTE_ANTIGO = { ...LOTE_MEU, id: 'lm0', pago_em: diasAtras(40), confirmado_em: null, comprovantes: [] }

    beforeEach(() => {
        vi.clearAllMocks()
        document.getElementById('app-bottom-slot')?.remove()
        const slot = document.createElement('div'); slot.id = 'app-bottom-slot'; document.body.appendChild(slot)
        mockApi()
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.includes('/repasses-lote/meus')) return ok([LOTE_MEU, LOTE_ANTIGO])
            return ok([])
        })
        setGrupoContexto({ id: 'g1', nome: 'Associação' })
    })

    it('título com a data do repasse, "Pago por" e as datas das (não) confirmações em ordem cronológica', async () => {
        const { wrapper, vm } = await mountRepasses()
        vm.setModo('meus')
        await flushPromises(); await nextTick()
        const lote = wrapper.find('[data-test="lote-meu"]')
        expect(lote.exists()).toBe(true)
        // Meus repasses carimba data E hora.
        const fmt = (iso: string) => {
            const d = new Date(iso)
            return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
        }
        expect(lote.find('.repasse-titulo').text()).toBe(`Repasse do dia ${fmt(LOTE_MEU.pago_em)}`)
        // dt e dd são vizinhos sem espaço no texto bruto; junta-os com um espaço.
        const linha = (d: ReturnType<typeof lote.find>) => `${d.find('dt').text()} ${d.find('dd').text()}`.replace(/\s+/g, ' ').trim()
        const linhas = lote.findAll('.repasse-dado').map(linha)
        expect(linhas).toContain('Pago por: Maria')
        expect(linhas.some((l) => l.startsWith('Data do repasse'))).toBe(false)
        const eventos = lote.findAll('[data-test^="evento-"]').map(linha)
        expect(eventos).toEqual([
            `Data do envio do comprovante: ${fmt(diasAtras(3.5))}`,
            `Data em que recusei o comprovante: ${fmt(diasAtras(3))}`,
            `Data do envio do comprovante: ${fmt(diasAtras(2.5))}`,
            `Data em que recusei o comprovante: ${fmt(diasAtras(2))}`,
            `Data da minha confirmação: ${fmt(diasAtras(1))}`,
        ])
        expect(lote.text()).not.toContain('aguardando confirmação')
        // Cada comprovante numerado na ordem em que foi enviado (1 = o primeiro).
        expect(lote.findAll('[data-test="cp-numero"]').map((d) => d.text())).toEqual(['Comprovante 1', 'Comprovante 2'])
        setGrupoContexto(null)
    })

    it('comprovantes herdados de pagamentos anteriores são história: aparecem numerados, mas não travam a confirmação', async () => {
        const herdado = { ...LOTE_MEU, id: 'lm2', confirmado_em: null, pagamentos_anteriores: [{ lote_id: 'lm-velho', pago_em: diasAtras(5), pago_por: { id: 'u-maria', nome: 'Maria' } }],
            comprovantes: [{ id: 'cpv', imagem_url: null, enviado_em: diasAtras(5), rejeitado_em: diasAtras(4), herdado_de: 'lm-velho', herdado_pago_em: diasAtras(5) }] }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.includes('/repasses-lote/meus')) return ok([herdado])
            return ok([])
        })
        const { wrapper, vm } = await mountRepasses()
        vm.setModo('meus')
        await flushPromises(); await nextTick()
        const lote = wrapper.find('#lote-lm2')
        expect(lote.findAll('[data-test="cp-numero"]').map((d) => d.text())).toEqual(['Comprovante 1'])
        expect(lote.find('[data-test="cp-herdado"]').text()).toContain('pagamento anterior')
        expect(lote.findAll('[data-test^="evento-"]').map((d) => d.find('dt').text())).toEqual([
            'Data do pagamento anterior:', 'Data do envio do comprovante:', 'Data em que recusei o comprovante:',
        ])
        // Nenhum comprovante PRÓPRIO → confirmável direto (Pix combinado por fora), sem a trava "aguardando novo comprovante".
        const confirmar = lote.findAll('button').find((b) => b.text().includes('Confirmar recebimento'))!
        expect(confirmar.attributes('disabled')).toBeUndefined()
        expect(lote.text()).not.toContain('Comprovante marcado como inválido — o grupo foi avisado')
        expect(lote.text()).toContain('aguardando o comprovante do grupo')
        expect(lote.text()).not.toContain('aguardando confirmação')
        // E a outra saída, sem comprovante próprio para recusar: "Não recebi".
        expect(lote.find('[data-test="btn-nao-recebi"]').exists()).toBe(true)
        expect(lote.text()).not.toContain('comprovante inválido')
        setGrupoContexto(null)
    })

    it('lote com comprovante anexado já é pago: sem botão de confirmar, só a saída de contestar', async () => {
        const comProva = { ...LOTE_MEU, id: 'lm4', confirmado_em: null,
            comprovantes: [{ id: 'cpn', imagem_url: null, enviado_em: diasAtras(2), rejeitado_em: null }] }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.includes('/repasses-lote/meus')) return ok([comProva])
            return ok([])
        })
        const { wrapper, vm } = await mountRepasses()
        vm.setModo('meus')
        await flushPromises(); await nextTick()
        const lote = wrapper.find('#lote-lm4')
        expect(lote.find('[data-test="meu-lote-pago"]').text()).toContain('pago — comprovante anexado')
        expect(lote.text()).not.toContain('aguardando confirmação')
        expect(lote.findAll('button').some((b) => b.text().includes('Confirmar recebimento'))).toBe(false)
        expect(lote.findAll('button').some((b) => b.text().includes('Não recebi / comprovante inválido'))).toBe(true)
        expect(lote.find('[data-test="aviso-sem-confirmacao"]').text()).toContain('não precisa fazer nada')
        setGrupoContexto(null)
    })

    it('vendas do lote: só os itens de quem recebe, com link para a venda; lote de entrega só diz que é entrega e dá o link', async () => {
        const venda = { compra_id: 'c-1', valor: 8.5, comprador: { id: 'u-c', nome: 'Cliente' }, data: diasAtras(4), total: 30, status: 'entregue',
            itens: [
                { titulo: 'Alface', rotulo: null, unidade: 'un', quantidade: 2, preco_unitario: 5, meu: true },
                { titulo: 'Mel do vizinho', rotulo: null, unidade: 'pote', quantidade: 1, preco_unitario: 20, meu: false },
            ] }
        const produtor = { ...LOTE_MEU, id: 'lm7', confirmado_em: null, comprovantes: [], compras: [venda] }
        const entrega = { ...LOTE_MEU, id: 'lm8', confirmado_em: null, comprovantes: [], papel: 'entrega', compras: [{ ...venda, compra_id: 'c-2', tipo: 'entrega' }] }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.includes('/repasses-lote/meus')) return ok([produtor, entrega])
            return ok([])
        })
        const { wrapper, vm } = await mountRepasses()
        vm.setModo('meus')
        await flushPromises(); await nextTick()
        // Abre os dois acordeões.
        for (const h of wrapper.findAll('.repasse-card-meu .n-collapse-item__header-main')) await h.trigger('click')
        await nextTick()
        const a = wrapper.find('#lote-lm7')
        expect(a.findAll('[data-test="venda-item"]').length).toBe(1)
        expect(a.text()).toContain('Alface')
        expect(a.text()).not.toContain('Mel do vizinho')
        expect(a.text()).toContain('1 item seu')
        expect(a.find('[data-test="venda-link"]').text()).toContain('Nossas Vendas')
        const b = wrapper.find('#lote-lm8')
        expect(b.find('[data-test="venda-entrega"]').text()).toContain('Entrega deste pedido')
        expect(b.findAll('[data-test="venda-item"]').length).toBe(0)
        expect(b.text()).not.toContain('Alface')
        expect(b.find('[data-test="venda-link"]').exists()).toBe(true)
        setGrupoContexto(null)
    })

    it('D91: lote com prazo mostra até quando contestar; prazo encerrado some o botão e explica', async () => {
        const noPrazo = { ...LOTE_MEU, id: 'lm5', confirmado_em: null, contestar_ate: diasAtras(-10), prazo_contestacao_encerrado: false,
            comprovantes: [{ id: 'cpa', imagem_url: null, enviado_em: diasAtras(2), rejeitado_em: null }] }
        const encerrado = { ...LOTE_MEU, id: 'lm6', confirmado_em: null, contestar_ate: diasAtras(1), prazo_contestacao_encerrado: true,
            comprovantes: [{ id: 'cpb', imagem_url: null, enviado_em: diasAtras(3), rejeitado_em: null }] }
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.includes('/repasses-lote/meus')) return ok([noPrazo, encerrado])
            return ok([])
        })
        const { wrapper, vm } = await mountRepasses()
        vm.setModo('meus')
        await flushPromises(); await nextTick()
        const a = wrapper.find('#lote-lm5')
        expect(a.find('[data-test="aviso-sem-confirmacao"]').text()).toContain(`até ${new Date(noPrazo.contestar_ate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}`)
        const b = wrapper.find('#lote-lm6')
        expect(b.find('[data-test="meu-lote-encerrado"]').exists()).toBe(true)
        expect(b.find('[data-test="aviso-prazo-encerrado"]').text()).toContain('fale com o grupo')
        expect(b.findAll('button').some((x) => x.text().includes('comprovante inválido'))).toBe(false)
        expect(b.findAll('button').some((x) => x.text().includes('Confirmar recebimento'))).toBe(false)
        setGrupoContexto(null)
    })

    it('"não recebi" chama o servidor; o lote contestado mostra o estado, a data na linha do tempo e esconde o botão', async () => {
        const semComprovante = { ...LOTE_MEU, id: 'lm3', confirmado_em: null, comprovantes: [] }
        const contestado = { ...semComprovante, contestado: true, contestado_em: diasAtras(0.5) }
        let atual: any = semComprovante
        apiMock.get.mockImplementation(async (url: string) => {
            if (url.includes('/minhas-permissoes')) return ok(PERMISSOES_GESTOR)
            if (url.includes('/repasses-lote/meus')) return ok([atual])
            return ok([])
        })
        apiMock.post.mockImplementation(async (url: string) => {
            if (url.endsWith('/contestar')) { atual = contestado; return ok(contestado) }
            return ok({})
        })
        const { wrapper, vm } = await mountRepasses()
        vm.setModo('meus')
        await flushPromises(); await nextTick()
        expect(wrapper.find('#lote-lm3 [data-test="btn-nao-recebi"]').exists()).toBe(true)
        await vm.contestarLote(semComprovante)
        await flushPromises(); await nextTick()
        expect(apiMock.post.mock.calls.some(([u]) => u === '/auth/repasses-lote/lm3/contestar')).toBe(true)
        const lote = wrapper.find('#lote-lm3')
        expect(lote.find('[data-test="lote-nao-recebido"]').text()).toContain('você disse que não recebeu')
        expect(lote.find('[data-test="btn-nao-recebi"]').exists()).toBe(false)
        expect(lote.findAll('[data-test^="evento-"]').map((d) => d.find('dt').text())).toEqual(['Data em que disse que não recebi:'])
        // Confirmar continua possível: o dinheiro pode cair sem comprovante.
        const confirmar = lote.findAll('button').find((b) => b.text().includes('Confirmar recebimento'))!
        expect(confirmar.attributes('disabled')).toBeUndefined()
        setGrupoContexto(null)
    })

    it('o filtro de período (7 dias por padrão) recorta pela data do repasse; "Tudo" mostra o lote antigo', async () => {
        const { wrapper, vm } = await mountRepasses()
        vm.setModo('meus')
        await flushPromises(); await nextTick()
        expect(wrapper.find('.hist-filtro').exists()).toBe(true)
        expect(wrapper.findAll('[data-test="lote-meu"]').length).toBe(1)
        vm.aplicarPeriodo('all')
        await nextTick()
        expect(wrapper.findAll('[data-test="lote-meu"]').length).toBe(2)
        // O antigo não tem comprovante nem confirmação: linha de estado, sem datas.
        const antigo = wrapper.find('#lote-lm0')
        expect(antigo.text()).toContain('aguardando o comprovante do grupo')
        expect(antigo.findAll('[data-test^="evento-"]').length).toBe(0)
        setGrupoContexto(null)
    })
})
