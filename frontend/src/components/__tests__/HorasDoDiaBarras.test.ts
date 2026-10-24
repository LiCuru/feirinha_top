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
        expect(trechos[0]!.attributes('style')).toContain('top: 25%')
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
})
