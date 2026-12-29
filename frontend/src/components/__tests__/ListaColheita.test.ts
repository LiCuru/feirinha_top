import { describe, it, expect } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { NSelect } from 'naive-ui'
import ListaColheita from '../ListaColheita.vue'
import type { ColheitaVenda } from '../../utils/listaColheita'

// Bloco "Para colher e separar" no topo de Minhas Vendas / Nossas Vendas
// (2026-11-17). A soma é testada em utils/__tests__/listaColheita.test.ts;
// aqui, o que a tela mostra em cada lente.

const CIDA = { chave: 'pessoa:cida', usuario_id: null, nome: 'Dona Cida', do_grupo: false }
const JOANA = { chave: 'pessoa:joana', usuario_id: 'u-joana', nome: 'Joana', do_grupo: false }

const [PAGA, AGUARDANDO, SEPARADA] = [
    { id: '1', status: 'pago', pix: null, itens: [
        { titulo: 'Farinha', unidade: 'kg', quantidade: 2, produtora: CIDA },
        { titulo: 'Couve', unidade: 'maço', quantidade: 3, produtora: JOANA },
    ] },
    { id: '2', status: 'pending', pix: { comprovante: {} }, itens: [
        { titulo: 'Farinha', unidade: 'kg', quantidade: 4, produtora: CIDA },
    ] },
    { id: '3', status: 'separado', pix: null, itens: [
        { titulo: 'Farinha', unidade: 'kg', quantidade: 99, produtora: CIDA },
    ] },
] as [ColheitaVenda, ColheitaVenda, ColheitaVenda]
const VENDAS = [PAGA, AGUARDANDO, SEPARADA]

const escolher = async (w: ReturnType<typeof mount>, valor: string) => {
    w.findComponent(NSelect).vm.$emit('update:value', valor)
    await nextTick()
}
const linhas = (w: ReturnType<typeof mount>) => w.findAll('[data-test="colheita-linha"]').map((l) => l.text())
const aguardando = (w: ReturnType<typeof mount>) => w.findAll('[data-test="colheita-aguardando"]').map((l) => l.text())

describe('ListaColheita', () => {
    it('lente do grupo: o dropdown lista o grupo todo e cada produtora, e abre em quem está olhando', () => {
        const w = mount(ListaColheita, { props: { vendas: VENDAS, agrupar: true, meuId: 'u-joana' } })
        expect(w.find('[data-test="colheita-resumo"]').text()).toBe('1 pedido pago esperando separação')
        const select = w.findComponent(NSelect)
        expect(select.props('options')).toEqual([
            { label: 'Todo o grupo', value: '__todo_o_grupo__' },
            { label: 'Joana (você)', value: 'pessoa:joana' },
            { label: 'Dona Cida', value: 'pessoa:cida' },
        ])
        expect(select.props('value')).toBe('pessoa:joana')
        expect(linhas(w)).toEqual(['Couve3 maço'])
        expect(aguardando(w)).toEqual([])
    })

    it('escolher outra produtora mostra só o que é dela, com o aguardando baixa à parte', async () => {
        const w = mount(ListaColheita, { props: { vendas: VENDAS, agrupar: true, meuId: 'u-joana' } })
        await escolher(w, 'pessoa:cida')
        expect(linhas(w)).toEqual(['Farinha2 kg'])
        expect(aguardando(w)).toEqual(['Farinha4 kg'])
        expect(w.text()).not.toContain('99')
    })

    it('"Todo o grupo" soma todas as produtoras; é onde abre quem não tem itens seus', async () => {
        const w = mount(ListaColheita, { props: { vendas: VENDAS, agrupar: true, meuId: 'u-gestora' } })
        expect(w.findComponent(NSelect).props('value')).toBe('__todo_o_grupo__')
        expect(linhas(w)).toEqual(['Couve3 maço', 'Farinha2 kg'])
        expect(aguardando(w)).toEqual(['Farinha4 kg'])
    })

    it('produtora só com pedido aguardando baixa: avisa que não há nada pago para colher', async () => {
        const w = mount(ListaColheita, { props: { vendas: [AGUARDANDO, { ...PAGA, itens: PAGA.itens.slice(1) }], agrupar: true } })
        await escolher(w, 'pessoa:cida')
        expect(linhas(w)).toEqual([])
        expect(w.find('[data-test="colheita-vazio"]').exists()).toBe(true)
        expect(aguardando(w)).toEqual(['Farinha4 kg'])
    })

    it('a produtora escolhida saiu da lista (pedido separado): volta para a escolha padrão', async () => {
        const w = mount(ListaColheita, { props: { vendas: VENDAS, agrupar: true } })
        await escolher(w, 'pessoa:joana')
        expect(linhas(w)).toEqual(['Couve3 maço'])
        await w.setProps({ vendas: [{ ...PAGA, itens: PAGA.itens.slice(0, 1) }] })
        expect(w.findComponent(NSelect).props('value')).toBe('__todo_o_grupo__')
        expect(linhas(w)).toEqual(['Farinha2 kg'])
    })

    it('venda pessoal: uma lista só, sem dropdown nem nomes', () => {
        const w = mount(ListaColheita, { props: { vendas: VENDAS } })
        expect(w.findComponent(NSelect).exists()).toBe(false)
        expect(linhas(w)).toEqual(['Couve3 maço', 'Farinha2 kg'])
        expect(w.text()).not.toContain('Dona Cida')
    })

    it('o nome do produto com anúncio é um link que pede para abrir o card; sem anúncio é texto', async () => {
        const vendas = [{ id: '1', status: 'pago', pix: null, itens: [
            { titulo: 'Farinha', unidade: 'kg', quantidade: 2, post_id: 'p-farinha' },
            { titulo: 'Couve', unidade: 'maço', quantidade: 3 },
        ] }] as ColheitaVenda[]
        const w = mount(ListaColheita, { props: { vendas } })
        const links = w.findAll('[data-test="colheita-link"]')
        expect(links.map((l) => l.text())).toEqual(['Farinha'])
        await links[0]!.trigger('click')
        // 2026-12-26: junto vai quanto desse anúncio está pago esperando separação.
        expect(w.emitted('ver-produto')).toEqual([['p-farinha', '2 kg']])
    })

    it('o link leva quanto separar: soma os pedidos, junta as variantes do anúncio e não conta o que aguarda baixa', async () => {
        const vendas = [
            { id: '1', status: 'pago', pix: null, itens: [
                { titulo: 'Mel', unidade: 'pote', quantidade: 2, post_id: 'p-mel', rotulo: 'Pequeno' },
                { titulo: 'Mel', unidade: 'pote', quantidade: 1, post_id: 'p-mel', rotulo: 'Grande' },
            ] },
            { id: '2', status: 'pago', pix: null, itens: [
                { titulo: 'Mel', unidade: 'pote', quantidade: 3, post_id: 'p-mel', rotulo: 'Pequeno' },
            ] },
            { id: '3', status: 'pending', pix: { comprovante: {} }, itens: [
                { titulo: 'Mel', unidade: 'pote', quantidade: 9, post_id: 'p-mel', rotulo: 'Pequeno' },
                { titulo: 'Sabão', unidade: 'barra', quantidade: 4, post_id: 'p-sabao' },
            ] },
        ] as ColheitaVenda[]
        const w = mount(ListaColheita, { props: { vendas } })
        const links = w.findAll('[data-test="colheita-link"]')
        await links[0]!.trigger('click')
        expect(w.emitted('ver-produto')![0]).toEqual(['p-mel', '1 pote (Grande) · 5 pote (Pequeno)'])
        // Só aguardando baixa: nada a separar ainda, a etiqueta não aparece.
        await links[links.length - 1]!.trigger('click')
        const emitidos = w.emitted('ver-produto')!
        expect(emitidos[emitidos.length - 1]).toEqual(['p-sabao', ''])
    })

    it('nada pago nem aguardando: o bloco não aparece', () => {
        const w = mount(ListaColheita, { props: { vendas: [SEPARADA], agrupar: true } })
        expect(w.find('[data-test="lista-colheita"]').exists()).toBe(false)
    })

    it('só aguardando baixa: avisa que não há pedido pago e mostra a lista apagada', () => {
        const w = mount(ListaColheita, { props: { vendas: [AGUARDANDO] } })
        expect(w.find('[data-test="colheita-resumo"]').text()).toBe('Nenhum pedido pago esperando separação')
        expect(aguardando(w)).toHaveLength(1)
    })
})
