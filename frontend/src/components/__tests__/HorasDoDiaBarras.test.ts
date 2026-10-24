import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const apiMock = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../utils/api', () => ({ api: apiMock }))

import HorasDoDiaBarras from '../HorasDoDiaBarras.vue'

const dia = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime()
const resposta = (corpo: unknown) => ({ ok: true, json: async () => corpo })

describe('HorasDoDiaBarras', () => {
    beforeEach(() => apiMock.get.mockReset())

    it('uma barra por data do período; trechos nos horários trabalhados', async () => {
        apiMock.get.mockResolvedValue(resposta([
            { id: 'a', horas: 3, nota: null, dia: '2026-10-02', hora_inicio: '06:00', hora_fim: '09:00', card: 'Alface' },
            { id: 'b', horas: 2, nota: 'embalar', dia: '2026-10-02', hora_inicio: '18:00', hora_fim: '20:00', card: 'Alface' },
            { id: 'c', horas: 1, nota: null, dia: '2026-10-03', hora_inicio: null, hora_fim: null, card: 'Sabão' },
        ]))
        const w = mount(HorasDoDiaBarras, { props: { de: dia(2026, 10, 1), ate: dia(2026, 10, 4) } })
        await flushPromises()
        expect(apiMock.get).toHaveBeenCalledWith('/auth/gastos/horas/periodo?de=2026-10-01&ate=2026-10-04')
        const barras = w.findAll('[data-test="horas-barra-dia"]')
        expect(barras).toHaveLength(4)
        // Dia 1 vazio; dia 2 com dois trechos (06–09 = 25% a 37,5% da barra).
        expect(barras[0]!.findAll('[data-test="horas-trecho"]')).toHaveLength(0)
        const trechos = barras[1]!.findAll('[data-test="horas-trecho"]')
        expect(trechos).toHaveLength(2)
        expect(trechos[0]!.attributes('style')).toContain('top: 25%')
        expect(trechos[0]!.attributes('style')).toContain('height: 12.5%')
        // Registro sem horário não vira trecho, mas conta no total.
        expect(barras[2]!.findAll('[data-test="horas-trecho"]')).toHaveLength(0)
        expect(w.text()).toContain('6h')
        expect(w.text()).toContain('sem horário')
    })

    it('tocar numa barra mostra os registros do dia', async () => {
        apiMock.get.mockResolvedValue(resposta([
            { id: 'a', horas: 1.5, nota: 'capina', dia: '2026-10-02', hora_inicio: '07:00', hora_fim: '08:30', card: 'Alface' },
        ]))
        const w = mount(HorasDoDiaBarras, { props: { de: dia(2026, 10, 1), ate: dia(2026, 10, 2) } })
        await flushPromises()
        await w.findAll('[data-test="horas-barra-dia"]')[1]!.trigger('click')
        const det = w.find('[data-test="horas-barras-detalhe"]')
        expect(det.text()).toContain('07:00–08:30')
        expect(det.text()).toContain('Alface · capina')
        expect(det.text()).toContain('1h30')
    })

    it('"Tudo" (sem datas) mostra os últimos 30 dias; período longo é cortado em 62', async () => {
        apiMock.get.mockResolvedValue(resposta([]))
        const w = mount(HorasDoDiaBarras, { props: { de: null, ate: null } })
        await flushPromises()
        expect(w.findAll('[data-test="horas-barra-dia"]')).toHaveLength(30)
        await w.setProps({ de: dia(2026, 1, 1), ate: dia(2026, 10, 1) })
        await flushPromises()
        expect(w.findAll('[data-test="horas-barra-dia"]')).toHaveLength(62)
        expect(w.text()).toContain('últimos 62 dias')
    })
})
