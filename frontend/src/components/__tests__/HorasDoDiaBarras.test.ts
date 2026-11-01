import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMock = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

import HorasDoDiaBarras from '../HorasDoDiaBarras.vue'

// 2026-10-24: semana a semana — sete colunas (seg a dom), ‹ › paginam, abre
// na semana do fim do filtro de período.
const dia = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime()
const resposta = (corpo: unknown) => ({ ok: true, json: async () => corpo })

describe('HorasDoDiaBarras', () => {
    beforeEach(() => apiMock.get.mockReset())

    it('sete barras, de segunda a domingo da semana do fim do filtro; trechos nos horários', async () => {
        apiMock.get.mockResolvedValue(resposta([
            { id: 'a', horas: 3, nota: null, dia: '2026-10-20', hora_inicio: '06:00', hora_fim: '09:00', card: 'Alface' },
            { id: 'b', horas: 2, nota: 'embalar', dia: '2026-10-20', hora_inicio: '18:00', hora_fim: '20:00', card: 'Alface' },
            { id: 'c', horas: 1, nota: null, dia: '2026-10-21', hora_inicio: null, hora_fim: null, card: 'Sabão' },
        ]))
        // 22/10/2026 é quinta: a semana vai de 19 (seg) a 25 (dom).
        const w = mount(HorasDoDiaBarras, { props: { de: dia(2026, 10, 1), ate: dia(2026, 10, 22) } })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/gastos/horas/periodo?de=2026-10-19&ate=2026-10-25')
        expect(w.find('[data-test="semana-rotulo"]').text()).toBe('19–25 out')
        const barras = w.findAll('[data-test="horas-barra-dia"]')
        expect(barras).toHaveLength(7)
        expect(barras[0]!.text()).toContain('seg')
        expect(barras[6]!.text()).toContain('dom')
        expect(barras[0]!.findAll('[data-test="horas-trecho"]')).toHaveLength(0)
        const trechos = barras[1]!.findAll('[data-test="horas-trecho"]')
        expect(trechos).toHaveLength(2)
        // 0h na origem: 06:00 começa a 25% do pé da barra.
        expect(trechos[0]!.attributes('style')).toContain('bottom: 25%')
        expect(trechos[0]!.attributes('style')).toContain('height: 12.5%')
        expect(trechos[0]!.attributes('title')).toBe('06:00–09:00 · Alface · 3h')
        // Sem horário: não vira trecho, conta no total do dia e da semana.
        expect(barras[2]!.findAll('[data-test="horas-trecho"]')).toHaveLength(0)
        expect(barras[1]!.text()).toContain('5h')
        expect(w.find('[data-test="horas-total-semana"]').text()).toBe('6h')
        expect(w.text()).toContain('sem horário')
    })

    it('‹ › paginam as semanas e buscam o período de novo', async () => {
        apiMock.get.mockResolvedValue(resposta([]))
        const w = mount(HorasDoDiaBarras, { props: { de: null, ate: dia(2026, 10, 22) } })
        await flushPromises()
        await w.find('[data-test="semana-anterior"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenLastCalledWith('/auth/gastos/horas/periodo?de=2026-10-12&ate=2026-10-18')
        // 2026-11-01: folhear avisa a semana (seg–dom) para o filtro do cabeçalho segui-la.
        expect(w.emitted('semana')?.slice(-1)[0]).toEqual([{ de: dia(2026, 10, 12), ate: dia(2026, 10, 18) }])
        await w.find('[data-test="semana-proxima"]').trigger('click')
        await w.find('[data-test="semana-proxima"]').trigger('click')
        await flushPromises()
        expect(apiMock.get).toHaveBeenLastCalledWith('/auth/gastos/horas/periodo?de=2026-10-26&ate=2026-11-01')
        expect(w.find('[data-test="semana-rotulo"]').text()).toBe('26 out–1 nov')
        // Mudar o filtro leva à semana do novo fim.
        await w.setProps({ ate: dia(2026, 9, 3) })
        await flushPromises()
        expect(apiMock.get).toHaveBeenLastCalledWith('/auth/gastos/horas/periodo?de=2026-08-31&ate=2026-09-06')
    })

    it('arrastar o gráfico para o lado troca a semana (esquerda = próxima, direita = anterior); tocar não troca (2026-10-27)', async () => {
        apiMock.get.mockResolvedValue(resposta([]))
        const w = mount(HorasDoDiaBarras, { props: { de: null, ate: dia(2026, 10, 22) } })
        await flushPromises()
        const g = w.find('[data-test="horas-grafico"]')
        await g.trigger('touchstart', { touches: [{ clientX: 300, clientY: 100 }] })
        await g.trigger('touchend', { changedTouches: [{ clientX: 120, clientY: 110 }] })
        await flushPromises()
        expect(apiMock.get).toHaveBeenLastCalledWith('/auth/gastos/horas/periodo?de=2026-10-26&ate=2026-11-01')
        await g.trigger('touchstart', { touches: [{ clientX: 100, clientY: 100 }] })
        await g.trigger('touchend', { changedTouches: [{ clientX: 290, clientY: 90 }] })
        await flushPromises()
        expect(apiMock.get).toHaveBeenLastCalledWith('/auth/gastos/horas/periodo?de=2026-10-19&ate=2026-10-25')
        // Toque curto (abrir um dia) e arrasto vertical (rolar a página) não mudam a semana.
        const chamadas = apiMock.get.mock.calls.length
        await g.trigger('touchstart', { touches: [{ clientX: 100, clientY: 100 }] })
        await g.trigger('touchend', { changedTouches: [{ clientX: 110, clientY: 102 }] })
        await g.trigger('touchstart', { touches: [{ clientX: 100, clientY: 100 }] })
        await g.trigger('touchend', { changedTouches: [{ clientX: 150, clientY: 300 }] })
        await flushPromises()
        expect(apiMock.get.mock.calls.length).toBe(chamadas)
    })

    it('com `editavel`, cada registro do dia tem "editar" que emite o registro inteiro (2026-10-27)', async () => {
        const reg = { id: 'a', horas: 1.5, nota: 'capina', dia: '2026-10-20', hora_inicio: '07:00', hora_fim: '08:30', card: 'Alface', card_chave: 'esp:1', data_trabalho: '2026-10-20', especie_id: '1', produto_artesanal_id: null, produto_venda_id: null, atividade_id: null }
        apiMock.get.mockResolvedValue(resposta([reg]))
        const w = mount(HorasDoDiaBarras, { props: { de: null, ate: dia(2026, 10, 20), editavel: true } })
        await flushPromises()
        await w.findAll('[data-test="horas-barra-dia"]')[1]!.trigger('click')
        await w.find('[data-test="horas-reg-editar"]').trigger('click')
        expect(w.emitted('editar')?.[0]?.[0]).toMatchObject({ id: 'a', especie_id: '1', data_trabalho: '2026-10-20' })
        // A lixeira só avisa quem a recebe (o modal de confirmação é de Finanças).
        await w.find('[data-test="horas-reg-apagar"]').trigger('click')
        expect(w.emitted('apagar')?.[0]?.[0]).toMatchObject({ id: 'a' })
        // Sem `editavel`, o botão não existe.
        const w2 = mount(HorasDoDiaBarras, { props: { de: null, ate: dia(2026, 10, 20) } })
        await flushPromises()
        await w2.findAll('[data-test="horas-barra-dia"]')[1]!.trigger('click')
        expect(w2.find('[data-test="horas-reg-editar"]').exists()).toBe(false)
        expect(w2.find('[data-test="horas-reg-apagar"]').exists()).toBe(false)
    })

    it('tocar numa barra emite o dia; filtro de um dia só já abre tocado (2026-10-27)', async () => {
        apiMock.get.mockResolvedValue(resposta([]))
        const w = mount(HorasDoDiaBarras, { props: { de: null, ate: dia(2026, 10, 22) } })
        await flushPromises()
        await w.findAll('[data-test="horas-barra-dia"]')[1]!.trigger('click')
        expect(w.emitted('dia')?.[0]?.[0]).toBe('2026-10-20')
        await w.findAll('[data-test="horas-barra-dia"]')[1]!.trigger('click')
        expect(w.emitted('dia')?.[1]?.[0]).toBe(null)
        // O pai devolve o dia como filtro Início = Fim: a barra fica aberta, sem novo emit.
        await w.setProps({ de: dia(2026, 10, 21), ate: dia(2026, 10, 21) })
        await flushPromises()
        expect(w.find('[data-test="horas-barras-detalhe"]').exists()).toBe(true)
        expect(w.findAll('[data-test="horas-barra-dia"]')[2]!.classes()).toContain('ativo')
        expect(w.emitted('dia')?.length).toBe(2)
    })

    it('tocar numa barra mostra os registros do dia', async () => {
        apiMock.get.mockResolvedValue(resposta([
            { id: 'a', horas: 1.5, nota: 'capina', dia: '2026-10-20', hora_inicio: '07:00', hora_fim: '08:30', card: 'Alface' },
        ]))
        const w = mount(HorasDoDiaBarras, { props: { de: null, ate: dia(2026, 10, 20) } })
        await flushPromises()
        await w.findAll('[data-test="horas-barra-dia"]')[1]!.trigger('click')
        const det = w.find('[data-test="horas-barras-detalhe"]')
        expect(det.text()).toContain('07:00–08:30')
        expect(det.text()).toContain('Alface · capina')
        expect(det.text()).toContain('1h30')
    })

    it('nome do card azul clicável: destaca as horas dele na semana; de novo, ou "mostrar todos", desfaz', async () => {
        apiMock.get.mockResolvedValue(resposta([
            { id: 'a', horas: 2, nota: null, dia: '2026-10-20', hora_inicio: '07:00', hora_fim: '09:00', card: 'Alface', card_chave: 'esp:1' },
            { id: 'b', horas: 1, nota: null, dia: '2026-10-20', hora_inicio: '10:00', hora_fim: '11:00', card: 'Sabão', card_chave: 'pa:2' },
            { id: 'c', horas: 3, nota: null, dia: '2026-10-22', hora_inicio: '13:00', hora_fim: '16:00', card: 'Alface', card_chave: 'esp:1' },
        ]))
        const w = mount(HorasDoDiaBarras, { props: { de: null, ate: dia(2026, 10, 20) } })
        await flushPromises()
        await w.findAll('[data-test="horas-barra-dia"]')[1]!.trigger('click')
        const links = w.findAll('[data-test="horas-card-link"]')
        expect(links.map((l) => l.text())).toEqual(['Alface', 'Sabão'])
        await links[0]!.trigger('click')
        const trechos = w.findAll('[data-test="horas-trecho"]')
        expect(trechos.filter((t) => t.classes('destacado'))).toHaveLength(2)
        expect(trechos.filter((t) => t.classes('apagado'))).toHaveLength(1)
        expect(w.find('[data-test="horas-destaque"]').text()).toContain('Alface')
        expect(w.find('[data-test="horas-destaque"]').text()).toContain('5h')
        await w.find('[data-test="horas-destaque-limpar"]').trigger('click')
        expect(w.findAll('[data-test="horas-trecho"]').some((t) => t.classes('apagado'))).toBe(false)
        await w.findAll('[data-test="horas-card-link"]')[1]!.trigger('click')
        await w.findAll('[data-test="horas-card-link"]')[1]!.trigger('click')
        expect(w.find('[data-test="horas-destaque"]').exists()).toBe(false)
    })

    // D79 (2026-11-01): no escopo do grupo (prestação de contas) cada hora diz
    // de quem é, e a semana soma por pessoa.
    it('escopo grupo: pede as horas de todo o grupo, mostra de quem é e soma a semana por pessoa', async () => {
        const ligia = { id: 'u1', nome: 'Lígia', username_slug: 'licuru', avatar_url: null }
        const maria = { id: 'u2', nome: null, username_slug: 'maria-vendedora', avatar_url: null }
        apiMock.get.mockResolvedValue(resposta([
            { id: 'a', horas: 3, nota: null, dia: '2026-10-20', hora_inicio: '06:00', hora_fim: '09:00', card: 'Servidor', autor: ligia },
            { id: 'b', horas: 2, nota: null, dia: '2026-10-21', hora_inicio: null, hora_fim: null, card: 'Servidor', autor: ligia },
            { id: 'c', horas: 1, nota: null, dia: '2026-10-21', hora_inicio: '10:00', hora_fim: '11:00', card: 'Vitrine', autor: maria },
        ]))
        const w = mount(HorasDoDiaBarras, { props: { de: dia(2026, 10, 1), ate: dia(2026, 10, 22), escopo: 'grupo' } })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/gastos/horas/periodo?de=2026-10-19&ate=2026-10-25&escopo=grupo')
        expect(w.find('[data-test="horas-pessoas"]').text()).toBe('Lígia 5h@maria-vendedora 1h')
        expect(w.find('[data-test="horas-total-semana"]').text()).toBe('6h')
        await w.findAll('[data-test="horas-barra-dia"]')[2]!.trigger('click')
        const autores = w.findAll('[data-test="horas-reg-autor"]').map((a) => a.text())
        expect(autores).toEqual(['Lígia', '@maria-vendedora'])
        // Tocar na pessoa: só as horas dela nas barras e nos totais; a linha de pessoas continua inteira.
        await w.findAll('[data-test="horas-pessoa"]')[1]!.trigger('click')
        expect(w.find('[data-test="horas-total-semana"]').text()).toBe('1h')
        expect(w.findAll('[data-test="horas-reg-autor"]').map((a) => a.text())).toEqual(['@maria-vendedora'])
        expect(w.find('[data-test="horas-pessoas"]').text()).toBe('Lígia 5h@maria-vendedora 1h')
        // Tocar de novo volta ao grupo inteiro.
        await w.findAll('[data-test="horas-pessoa"]')[1]!.trigger('click')
        expect(w.find('[data-test="horas-total-semana"]').text()).toBe('6h')
    })
})
