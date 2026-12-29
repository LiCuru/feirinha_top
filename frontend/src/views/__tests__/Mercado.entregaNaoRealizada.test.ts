import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import naive, { NMessageProvider, NDialogProvider } from 'naive-ui'
import { createPinia, setActivePinia } from 'pinia'
import Mercado from '../Mercado.vue'

// Entrega não realizada (2026-11-13): na fila de entregas, quem foi entregar e
// não conseguiu registra o motivo. O pedido continua na fila e o card passa a
// mostrar a tentativa.
const router = createRouter({
    history: createMemoryHistory(),
    routes: [
        { path: '/mercado', name: 'mercado', component: Mercado },
        { path: '/produto/:id', name: 'produto', component: { template: '<div />' } },
        { path: '/:resto(.*)*', component: { template: '<div />' } },
    ],
})

const { apiMock } = vi.hoisted(() => ({
    apiMock: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('../../utils/api', () => ({ api: apiMock, getDeviceInfo: () => ({}) }))

const ok = (body: unknown = {}) => ({ ok: true, status: 200, json: async () => body })
const Host = defineComponent({
    components: { NMessageProvider, NDialogProvider },
    template: '<n-dialog-provider><n-message-provider><router-view /></n-message-provider></n-dialog-provider>',
})

const entrega = (extra: Record<string, unknown> = {}) => ({
    id: 'e1', status: 'pago', criado_em: new Date().toISOString(),
    comprador: { id: 'u1', nome: 'Maria Compradora' },
    endereco: { id: 'end1', resumo: 'Rua das Flores, 10, Centro', cep: '86000-000', nome: null },
    frete_metodo: 'local', frete_valor: 8, itens_count: 2, total: 50,
    contato_whatsapp_comprador: null, comprovante_postagem: false, nota_fiscal: null,
    tentativas: [],
    ...extra,
})
let fila: unknown[] = []

let pinia = createPinia()
beforeEach(() => {
    vi.clearAllMocks()
    pinia = createPinia(); setActivePinia(pinia)
    fila = [entrega()]
    apiMock.get.mockImplementation(async (url: string) => {
        if (url.startsWith('/auth/compras/entregas')) return ok(fila)
        if (url.startsWith('/auth/compras/minhas')) return ok({ itens: [], mais_antigos: 0, produtos_comprados: [] })
        if (url.startsWith('/produtos')) return ok({ items: [], total: 0, page: 1, pageSize: 24, ocultos_fora_da_area: 0 })
        return ok([])
    })
    apiMock.post.mockResolvedValue(ok({ ok: true, registrado: true }))
    for (const id of ['topmenu-actions-slot', 'app-bottom-slot']) {
        document.getElementById(id)?.remove()
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
})

// Desde 2026-11-19 cada entrega pendente é uma gaveta fechada (mesmo desenho
// do histórico): o detalhe e os botões só existem com a gaveta aberta.
async function abrirGavetas(vm: any) {
    vm.entregasPendentesAbertas = fila.map((e: any) => e.id)
    await flushPromises()
}

async function abrirFila() {
    await router.push({ name: 'mercado' })
    const wrapper = mount(Host, { global: { plugins: [pinia, naive, router] }, attachTo: document.body })
    await flushPromises()
    const vm: any = wrapper.findComponent(Mercado).vm
    vm.modo = 'vender'
    vm.irEntregas()
    await flushPromises()
    await flushPromises()
    await abrirGavetas(vm)
    return { wrapper, vm }
}
const clicar = async (el: Element | null | undefined) => { (el as HTMLElement).click(); await flushPromises() }
const radioCom = (texto: string) => [...document.querySelectorAll('.n-radio')].find((r) => r.textContent?.includes(texto))

describe('Mercado — gaveta de entrega pendente no desenho do card da compra (2026-11-23)', () => {
    it('corpo com a classe do card da compra, itens em lista (nome em cima, quantidade embaixo) e a foto da conferência com rótulo/valor', async () => {
        fila = [entrega({
            itens: [{ id: 'i1', titulo: 'Brinco azul', quantidade: 2, unidade: 'un' }, { id: 'i2', titulo: 'Ovos caipira', quantidade: 1, unidade: 'dz' }],
            conferencia_foto: { imagem_url: '/foto.jpg', em: '2026-11-20T15:00:00.000Z', por: { id: 'u9', nome: 'Ana Vendedora' } },
        })]
        const { wrapper } = await abrirFila()
        try {
            const corpo = document.querySelector('[data-test="entrega-pendente-detalhe"]')!
            expect(corpo.classList.contains('compra-detalhe')).toBe(true)
            expect(corpo.textContent).toContain('Endereço de entrega')
            expect(corpo.textContent).toContain('Rua das Flores, 10, Centro')
            const itens = [...corpo.querySelectorAll('[data-test="entrega-pendente-itens"] .batch-item')]
            expect(itens.map((li) => li.querySelector('.batch-item-nome')!.textContent!.trim())).toEqual(['Brinco azul', 'Ovos caipira'])
            expect(itens.every((li) => li.querySelector('.batch-item-qtd')!.textContent!.trim().length > 0)).toBe(true)
            const dados = [...corpo.querySelectorAll('.conferencia-foto-dado')].map((d) => d.textContent!.replace(/\s+/g, ' ').trim())
            expect(dados).toEqual(['Data da conferência:20/11/2026', 'Conferido por:Ana Vendedora'])
            expect(corpo.querySelector('[data-test="entrega-pendente-foto"] img')).not.toBeNull()
            // Os botões de quem entrega continuam no fim da gaveta.
            expect(corpo.querySelector('[data-test="entrega-nao-realizada"]')).not.toBeNull()
        } finally { wrapper.unmount() }
    })
})

// 2026-12-13: o título do item é um link azul para o anúncio do produto.
describe('Mercado — item da entrega pendente abre o anúncio', () => {
    it('com o anúncio ligado ao item, o título é link e o toque leva à página do produto; sem ele, texto simples', async () => {
        fila = [entrega({ itens: [{ id: 'i1', post_id: 'prod-1', titulo: 'Brinco azul', quantidade: 2, unidade: 'un' }, { id: 'i2', post_id: null, titulo: 'Item antigo', quantidade: 1, unidade: 'un' }] })]
        const { wrapper } = await abrirFila()
        try {
            const links = [...document.querySelectorAll('[data-test="entrega-pendente-item-link"]')]
            expect(links.map((l) => l.textContent!.trim())).toEqual(['Brinco azul'])
            await clicar(links[0])
            await flushPromises()
            expect(router.currentRoute.value.fullPath).toBe('/produto/prod-1')
        } finally { wrapper.unmount() }
    })
})

describe('Mercado — confirmação da entrega', () => {
    it('mostra os dados da retirada e o prazo, com as instruções recolhidas, e permite cancelar', async () => {
        fila = [entrega({ frete_metodo: 'retirada', itens_count: 1, total: 5 })]
        const { wrapper, vm } = await abrirFila()
        try {
            await clicar(document.querySelector('[data-test="entrega-registrar"]'))
            const modal = document.querySelector('.n-modal[aria-label="Confirmar retirada?"]')!
            const resumo = modal.querySelector('[data-test="checkout-resumo"]')!.textContent!
            expect(resumo).toContain('Pedido de Maria Compradora')
            expect(resumo).toContain('1 item')
            expect(resumo).toMatch(/R\$\s*5,00/)
            expect(modal.querySelector('[data-test="checkout-estado"]')!.textContent).toBe('entregue')
            const aviso = modal.querySelector('[data-test="checkout-desfazer-aviso"]')!
            expect(aviso.textContent).toContain('30 minutos')
            expect(aviso.querySelector('details')!.open).toBe(false)
            await clicar(aviso.querySelector('summary'))
            expect(aviso.querySelector('details')!.open).toBe(true)
            expect(aviso.textContent).toContain('Desfazer entrega')
            expect(aviso.textContent).toContain('Vendas')
            await clicar(modal.querySelector('.acoes-confirmacao button'))
            expect(vm.entregaToCheckout).toBeNull()
            expect(apiMock.post).not.toHaveBeenCalledWith('/auth/compras/e1/entregar', expect.anything())
        } finally { wrapper.unmount() }
    })

    it('confirma a entrega local mesmo quando o total não foi informado', async () => {
        fila = [entrega({ total: null })]
        const { wrapper } = await abrirFila()
        try {
            await clicar(document.querySelector('[data-test="entrega-registrar"]'))
            const modal = document.querySelector('.n-modal[aria-label="Confirmar entrega?"]')!
            const resumo = modal.querySelector('[data-test="checkout-resumo"]')!.textContent!
            expect(resumo).toContain('2 itens')
            expect(resumo).not.toContain('Total')
            await clicar(modal.querySelector('.acoes-confirmacao button:last-child'))
            expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/e1/entregar', {})
        } finally { wrapper.unmount() }
    })
})

// 2026-12-13: no despacho por transportadora a baixa é a POSTAGEM, não a entrega.
describe('Mercado — despacho: "postagem" no lugar de "entrega"', () => {
    it('despacho: o botão e a janela de confirmação falam em postagem; entrega na cidade continua "entrega"', async () => {
        fila = [
            entrega({ id: 'e-desp', frete_metodo: 'correios', etiqueta: true, melhor_envio: true }),
            entrega({ id: 'e-local', frete_metodo: 'local' }),
        ]
        const { wrapper } = await abrirFila()
        try {
            const botoes = [...document.querySelectorAll('[data-test="entrega-registrar"]')].map((b) => b.textContent!.trim())
            expect(botoes).toEqual(['Registrar postagem ✓', 'Registrar entrega ✓'])
            await clicar(document.querySelectorAll('[data-test="entrega-registrar"]')[0])
            expect(document.body.textContent).toContain('Confirmar postagem?')
            expect(document.querySelector('[data-test="checkout-estado"]')!.textContent).toBe('postado')
            expect(document.querySelector('[data-test="checkout-desfazer-aviso"]')).toBeNull()
            expect(document.querySelector('[data-test="checkout-com-etiqueta"]')!.textContent).toContain('Melhor Envio')
        } finally { wrapper.unmount() }
    })
})

describe('Mercado — entrega não realizada', () => {
    it('quando quem entrega toca em "Não consegui entregar", escolhe o motivo e confirma, então o motivo vai ao servidor e a fila é recarregada', async () => {
        const { wrapper } = await abrirFila()
        try {
            const botao = document.querySelector('[data-test="entrega-nao-realizada"]')
            expect(botao).not.toBeNull()
            await clicar(botao)
            // Entrega na cidade: as opções são as de quem bateu na porta.
            const form = document.querySelector('[data-test="nao-entregue-form"]')!
            expect(form.textContent).toContain('Maria Compradora')
            expect(form.textContent).toContain('continua na fila de entregas')
            expect(radioCom('Não tinha ninguém para receber')).toBeDefined()
            expect(radioCom('não veio buscar')).toBeUndefined()
            // Sem motivo escolhido, não registra.
            const confirmar = document.querySelector('[data-test="nao-entregue-confirmar"]') as HTMLButtonElement
            expect(confirmar.disabled).toBe(true)

            await clicar(radioCom('Não encontrei o endereço')?.querySelector('input') ?? radioCom('Não encontrei o endereço'))
            expect(confirmar.disabled).toBe(false)
            const antes = apiMock.get.mock.calls.filter((c) => String(c[0]).startsWith('/auth/compras/entregas')).length
            // Depois de registrada, a fila volta com a tentativa no card.
            fila = [entrega({ tentativas: [{ em: new Date().toISOString(), motivo: 'Endereço não encontrado', por: null }] })]
            await clicar(confirmar)
            await flushPromises()

            expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/e1/entrega-nao-realizada', { motivo: 'endereco_nao_encontrado', nota: null })
            const depois = apiMock.get.mock.calls.filter((c) => String(c[0]).startsWith('/auth/compras/entregas')).length
            expect(depois).toBe(antes + 1)
            const card = document.querySelector('[data-test="entrega-tentativas"]')
            expect(card?.textContent).toContain('1 tentativa sem sucesso')
            expect(card?.textContent).toContain('Endereço não encontrado')
        } finally { wrapper.unmount() }
    })

    it('quando o motivo é "Outro", então só registra com a explicação escrita', async () => {
        const { wrapper, vm } = await abrirFila()
        try {
            await clicar(document.querySelector('[data-test="entrega-nao-realizada"]'))
            await clicar(radioCom('Outro motivo')?.querySelector('input') ?? radioCom('Outro motivo'))
            const confirmar = document.querySelector('[data-test="nao-entregue-confirmar"]') as HTMLButtonElement
            expect(confirmar.disabled).toBe(true)
            vm.naoEntregueNota = 'Portão trancado e cachorro solto'
            await flushPromises()
            expect(confirmar.disabled).toBe(false)
            await clicar(confirmar)
            expect(apiMock.post).toHaveBeenCalledWith('/auth/compras/e1/entrega-nao-realizada', { motivo: 'outro', nota: 'Portão trancado e cachorro solto' })
        } finally { wrapper.unmount() }
    })

    it('quando a entrega é retirada, então as opções são as de quem ficou esperando', async () => {
        fila = [entrega({ frete_metodo: 'retirada', endereco: null })]
        const { wrapper } = await abrirFila()
        try {
            await clicar(document.querySelector('[data-test="entrega-nao-realizada"]'))
            expect(radioCom('Quem comprou não veio buscar')).toBeDefined()
            expect(radioCom('Não encontrei o endereço')).toBeUndefined()
        } finally { wrapper.unmount() }
    })

    it('quando o card já tem duas tentativas, então mostra quantas e o motivo de cada uma', async () => {
        fila = [entrega({ tentativas: [
            { em: new Date().toISOString(), motivo: 'Quem comprou pediu para remarcar — sábado cedo', por: null },
            { em: new Date(Date.now() - 86400000).toISOString(), motivo: 'Ninguém para receber', por: null },
        ] })]
        const { wrapper } = await abrirFila()
        try {
            const card = document.querySelector('[data-test="entrega-tentativas"]')!
            expect(card.textContent).toContain('2 tentativas sem sucesso')
            const linhas = Array.from(card.querySelectorAll('[data-test="entrega-tentativa"]')).map((l) => l.textContent ?? '')
            expect(linhas).toHaveLength(2)
            expect(linhas[0]).toContain('Quem comprou pediu para remarcar — sábado cedo')
            expect(linhas[1]).toContain('Ninguém para receber')
        } finally { wrapper.unmount() }
    })
})

// 2026-12-20: Conversar com o cliente e Reembolsar no card da entrega pendente.
describe('Mercado — conversar e reembolsar pela fila de entregas', () => {
    it('quem pode reembolsar vê o botão, e o toque abre a janela de reembolso com o item, quem comprou e o valor pago', async () => {
        fila = [entrega({
            pode_reembolsar: true, valor_pago: 58, pagamento_modo: 'manual', contato_whatsapp_comprador: '5543999990000',
            itens: [{ id: 'i1', post_id: 'prod-1', titulo: 'Brinco azul', quantidade: 2, unidade: 'un' }],
        })]
        const { wrapper } = await abrirFila()
        try {
            expect(document.querySelector('[data-test="entrega-conversar"]')).not.toBeNull()
            await clicar(document.querySelector('[data-test="entrega-reembolsar"]'))
            const janela = [...document.querySelectorAll('.n-modal')].find((m) => m.textContent?.includes('Reembolsar este pedido?'))!
            expect(janela).toBeDefined()
            const texto = janela.textContent!.replace(/\s+/g, ' ')
            expect(texto).toContain('Brinco azul')
            expect(texto).toContain('Maria Compradora')
            expect(texto).toMatch(/R\$\s*58,00/)
            // Pix manual: pede o comprovante da transferência.
            expect(texto).toContain('comprovante')
        } finally { wrapper.unmount() }
    })

    it('quem só entrega não vê o Reembolsar; sem WhatsApp de quem comprou não há o Conversar', async () => {
        fila = [entrega({ pode_reembolsar: false })]
        const { wrapper } = await abrirFila()
        try {
            expect(document.querySelector('[data-test="entrega-registrar"]')).not.toBeNull()
            expect(document.querySelector('[data-test="entrega-reembolsar"]')).toBeNull()
            expect(document.querySelector('[data-test="entrega-conversar"]')).toBeNull()
        } finally { wrapper.unmount() }
    })
})
