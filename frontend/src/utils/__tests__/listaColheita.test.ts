import { describe, it, expect } from 'vitest'
import { montarListaColheita, faseColheita, nomeDaLinha, quantidadeDaLinha, type ColheitaVenda, type ColheitaItem } from '../listaColheita'

// "Para colher e separar" (2026-11-17): soma dos itens dos pedidos pagos e
// ainda não separados, por produtora sob a lente do grupo.

const CIDA = { chave: 'pessoa:cida', usuario_id: null, nome: 'Dona Cida', do_grupo: false }
const JOANA = { chave: 'pessoa:joana', usuario_id: 'u-joana', nome: 'Joana', do_grupo: false }
const DO_GRUPO = { chave: 'grupo', usuario_id: null, nome: null, do_grupo: true }

const item = (titulo: string, quantidade: number, extra: Partial<ColheitaItem> = {}): ColheitaItem =>
    ({ titulo, unidade: 'kg', quantidade, ...extra })
const venda = (id: string, status: string, itens: ColheitaItem[], comprovante = false): ColheitaVenda =>
    ({ id, status, pix: comprovante ? { comprovante: {} } : null, itens })

describe('faseColheita — que pedido entra em qual lista', () => {
    it('pago → colher; comprovante sem baixa → aguardando; o resto fica fora', () => {
        expect(faseColheita(venda('a', 'pago', []))).toBe('colher')
        expect(faseColheita(venda('b', 'pending', [], true))).toBe('aguardando')
        expect(faseColheita(venda('c', 'pending', []))).toBeNull()
        for (const s of ['separado', 'conferido', 'entregue', 'cancelado', 'reembolsado']) {
            expect(faseColheita(venda('x', s, []))).toBeNull()
        }
    })
})

describe('montarListaColheita', () => {
    it('soma o mesmo produto entre pedidos pagos e conta os pedidos', () => {
        const l = montarListaColheita([
            venda('1', 'pago', [item('Tomate', 5), item('Repolho', 2, { unidade: 'unidade' })]),
            venda('2', 'pago', [item('Tomate', 7)]),
            venda('3', 'separado', [item('Tomate', 100)]),
            venda('4', 'entregue', [item('Tomate', 100)]),
        ])
        expect(l.pedidos).toBe(2)
        expect(l.total.map((x) => [x.titulo, x.quantidade, x.pedidos])).toEqual([['Repolho', 2, 1], ['Tomate', 12, 2]])
        expect(l.totalAguardando).toEqual([])
    })

    it('não mistura unidades nem tamanhos de pacote do mesmo produto', () => {
        const l = montarListaColheita([
            venda('1', 'pago', [
                item('Tomate', 3),
                item('Tomate', 4, { unidade: 'caixa' }),
                item('Tomate', 5, { quantidade_por_unidade: 0.2 }),
                item('tomate ', 1),
            ]),
        ])
        expect(l.total).toHaveLength(3)
        const kg = l.total.find((x) => x.unidade === 'kg' && !x.porUnidade)!
        expect(kg.quantidade).toBe(4)
        expect(l.total.find((x) => x.porUnidade === 0.2)!.quantidade).toBe(5)
    })

    it('comprovante sem baixa fica à parte, fora da soma principal', () => {
        const l = montarListaColheita([
            venda('1', 'pago', [item('Tomate', 5)]),
            venda('2', 'pending', [item('Tomate', 3)], true),
            venda('3', 'pending', [item('Tomate', 50)]),
        ])
        expect(l.total[0]!.quantidade).toBe(5)
        expect(l.totalAguardando[0]!.quantidade).toBe(3)
        expect(l.pedidos).toBe(1)
        expect(l.pedidosAguardando).toBe(1)
    })

    it('agrupa por produtora (pessoa sem conta, pessoa com conta, do grupo) e põe quem olha primeiro', () => {
        const l = montarListaColheita([
            venda('1', 'pago', [
                item('Farinha', 1, { produtora: CIDA }),
                item('Couve', 2, { produtora: JOANA }),
                item('Cesta', 1, { produtora: DO_GRUPO }),
            ]),
            venda('2', 'pago', [item('Couve', 3, { produtora: JOANA })]),
            venda('3', 'pending', [item('Farinha', 4, { produtora: CIDA })], true),
        ], 'u-joana')
        expect(l.grupos.map((g) => g.nome)).toEqual(['Joana', 'Dona Cida', 'Do grupo'])
        expect(l.grupos[0]!.meu).toBe(true)
        expect(l.grupos[0]!.linhas[0]).toMatchObject({ titulo: 'Couve', quantidade: 5, pedidos: 2 })
        const cida = l.grupos[1]!
        expect(cida.meu).toBe(false)
        expect(cida.linhas[0]!.quantidade).toBe(1)
        expect(cida.aguardando[0]!.quantidade).toBe(4)
        expect(l.grupos[2]!.doGrupo).toBe(true)
        expect(l.total.map((x) => x.titulo)).toEqual(['Cesta', 'Couve', 'Farinha'])
    })

    it('compra antiga sem produtora cai em quem publicou; sem ninguém, "Sem produtora definida" por último', () => {
        const l = montarListaColheita([
            venda('1', 'pago', [
                item('Alface', 1),
                item('Mel', 1, { vendedor: { id: 'u-ana', nome: 'Ana', username_slug: 'ana' } }),
            ]),
        ], 'u-ana')
        expect(l.grupos.map((g) => [g.nome, g.meu])).toEqual([['Ana', true], ['Sem produtora definida', false]])
    })

    it('nomes iguais de anúncios diferentes ficam em linhas separadas, cada uma com o seu anúncio', () => {
        // O caso real (2026-12-07): dois brincos diferentes, os dois chamados
        // "Brinco", 1 de cada no mesmo pedido. A lista dizia "Brinco — 2" e
        // abria só um deles.
        const l = montarListaColheita([
            venda('1', 'pending', [
                item('Brinco', 1, { unidade: 'unidade', post_id: 'p-brinco-a' }),
                item('Brinco', 1, { unidade: 'unidade', post_id: 'p-brinco-b' }),
            ], true),
        ])
        expect(l.totalAguardando.map((x) => [x.titulo, x.quantidade, x.postId])).toEqual([
            ['Brinco', 1, 'p-brinco-a'],
            ['Brinco', 1, 'p-brinco-b'],
        ])
        expect(new Set(l.totalAguardando.map((x) => x.chave)).size).toBe(2)
    })

    it('o mesmo anúncio em pedidos diferentes continua somando; item sem anúncio soma pelo nome', () => {
        const l = montarListaColheita([
            venda('1', 'pago', [item('Couve', 1), item('Mel', 1, { post_id: 'p-mel' })]),
            venda('2', 'pago', [item('Couve', 2), item('Mel', 3, { post_id: 'p-mel' })]),
        ])
        expect(l.total.map((x) => [x.titulo, x.quantidade, x.pedidos, x.postId])).toEqual([
            ['Couve', 3, 2, null],
            ['Mel', 4, 2, 'p-mel'],
        ])
    })

    it('nada pago nem aguardando → lista vazia', () => {
        const l = montarListaColheita([venda('1', 'entregue', [item('Tomate', 1)])])
        expect(l).toMatchObject({ grupos: [], total: [], totalAguardando: [], pedidos: 0, pedidosAguardando: 0 })
    })
})

describe('texto das linhas', () => {
    const linha = (extra: object) => ({ chave: 'k', titulo: 'Tomate', unidade: 'kg', rotulo: null, porUnidade: null, quantidade: 12, pedidos: 1, postId: null, ...extra })
    it('quantidade simples, com pacote e sem unidade', () => {
        expect(quantidadeDaLinha(linha({}))).toBe('12 kg')
        expect(quantidadeDaLinha(linha({ quantidade: 5, porUnidade: 0.2 }))).toBe('5 × 0,2 kg (1 kg)')
        expect(quantidadeDaLinha(linha({ unidade: null, quantidade: 3 }))).toBe('3')
        expect(quantidadeDaLinha(linha({ quantidade: 1.5 }))).toBe('1,5 kg')
    })
    it('o rótulo da variante entra no nome', () => {
        expect(nomeDaLinha(linha({}))).toBe('Tomate')
        expect(nomeDaLinha(linha({ rotulo: 'caixa' }))).toBe('Tomate (caixa)')
    })
})
