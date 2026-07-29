import { describe, it, expect } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import ProcessamentoDetailView from '../ProcessamentoDetailView.vue'

// The seed-processing rows (taxa de germinação / lote) are optional. When they
// were never filled in the card used to print an empty "—" placeholder for
// each; they are now omitted entirely.
//
// The catch these tests guard: the edit pencil (`fields-extra`) used to live
// inside the Lote row. Hiding that row would have taken the pencil with it and
// left no way to ever add the values — so the pencil moved to the Tipo row,
// which always renders.

const BASE = { id: 'p1', tipo: 'secagem', data_processamento: '2026-03-01' }

function mountProc(proc: Record<string, unknown>, opts: Record<string, unknown> = {}) {
    return mount(ProcessamentoDetailView, {
        props: { proc: { ...BASE, ...proc }, ...opts },
        slots: { 'fields-extra': () => h('button', { class: 'pencil' }, 'editar') },
        global: { plugins: [naive] },
    })
}

// Only the two optional seed rows — the card renders other stamped labels
// (Tipo, the date) that are not what these tests are about.
const SEED = ['Taxa de germinação:', 'Lote:']
const labels = (w: ReturnType<typeof mountProc>) =>
    w.findAll('.modal-date-stamp-label').map((l) => l.text()).filter((t) => SEED.includes(t))

describe('ProcessamentoDetailView — optional seed fields', () => {
    it('omits both rows when neither value was filled in', () => {
        const w = mountProc({ taxa_germinacao: null, lote: null })
        expect(labels(w)).toEqual([])
        expect(w.text()).not.toContain('Taxa de germinação')
        expect(w.text()).not.toContain('Lote')
        // No stray placeholder left behind.
        expect(w.text()).not.toContain('—')
        w.unmount()
    })

    it('keeps the edit pencil reachable even with both rows hidden', () => {
        const w = mountProc({ taxa_germinacao: null, lote: null })
        // Otherwise the fields could never be filled in from the UI.
        expect(w.find('.pencil').exists()).toBe(true)
        w.unmount()
    })

    it('shows each row on its own when only that value is present', () => {
        const soTaxa = mountProc({ taxa_germinacao: 95, lote: null })
        expect(labels(soTaxa)).toEqual(['Taxa de germinação:'])
        expect(soTaxa.text()).toContain('95%')
        soTaxa.unmount()

        const soLote = mountProc({ taxa_germinacao: null, lote: 'L-42' })
        expect(labels(soLote)).toEqual(['Lote:'])
        expect(soLote.text()).toContain('L-42')
        soLote.unmount()
    })

    it('shows both rows when both are present', () => {
        const w = mountProc({ taxa_germinacao: 88, lote: 'L-7' })
        expect(labels(w)).toEqual(['Taxa de germinação:', 'Lote:'])
        w.unmount()
    })

    it('keeps a 0% rate visible — it is a real measurement, not a blank', () => {
        const w = mountProc({ taxa_germinacao: 0, lote: null })
        expect(labels(w)).toContain('Taxa de germinação:')
        expect(w.text()).toContain('0%')
        w.unmount()
    })

    it('still hides the whole block, pencil included, for an artisanal fabricação', () => {
        const w = mountProc({ taxa_germinacao: 95, lote: 'L-1' }, { esconderDadosSemente: true })
        expect(labels(w)).toEqual([])
        // The inline editor only edits these two fields, so there is nothing
        // left for the pencil to do here.
        expect(w.find('.pencil').exists()).toBe(false)
        w.unmount()
    })
})
