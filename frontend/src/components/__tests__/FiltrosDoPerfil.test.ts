import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import FiltrosDoPerfil, { paramsDosFiltros, temFiltroAtivo, type FiltrosDoPerfilValor } from '../FiltrosDoPerfil.vue'

// 2026-12-20: os filtros de preço e de etiqueta da vitrine de um perfil
// (pessoa ou grupo). O componente guarda a escolha e avisa; a página busca.
const vazio: FiltrosDoPerfilValor = { precoMin: null, precoMax: null, etiqueta: null }
const etiquetas = [{ chave: 'brinco', nome: 'Brinco', anuncios: 2 }, { chave: 'farinha', nome: 'Farinha', anuncios: 1 }]

const ultimo = (w: ReturnType<typeof montar>) => { const e = w.emitted('update:modelValue')!; return e[e.length - 1]![0] }

function montar(modelValue: FiltrosDoPerfilValor = vazio) {
    return mount(FiltrosDoPerfil, { props: { modelValue, etiquetas }, global: { plugins: [naive] } })
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('FiltrosDoPerfil', () => {
    it('monta os parâmetros que /produtos entende e sabe quando há filtro ligado', () => {
        expect(paramsDosFiltros(vazio)).toBe('')
        expect(temFiltroAtivo(vazio)).toBe(false)
        const f = { precoMin: 5, precoMax: 20.5, etiqueta: 'pão de queijo' }
        expect(paramsDosFiltros(f)).toBe('&preco_min=5&preco_max=20.5&etiqueta=p%C3%A3o+de+queijo')
        expect(temFiltroAtivo(f)).toBe(true)
        expect(temFiltroAtivo({ ...vazio, precoMin: 0 })).toBe(true)
    })

    it('o preço avisa só depois que a pessoa para de digitar', async () => {
        const w = montar()
        const min = w.findComponent('[data-test="filtro-preco-min"]')
        ;(min as any).vm.$emit('update:value', 1)
        ;(min as any).vm.$emit('update:value', 10)
        expect(ultimo(w)).toEqual({ precoMin: 10, precoMax: null, etiqueta: null })
        expect(w.emitted('mudou')).toBeUndefined()
        vi.advanceTimersByTime(400)
        expect(w.emitted('mudou')).toHaveLength(1)
    })

    it('a etiqueta avisa na hora; "Limpar filtros" só aparece com filtro ligado e zera tudo', async () => {
        const w = montar()
        expect(w.find('[data-test="filtros-limpar"]').exists()).toBe(false)
        await w.find('[data-test="filtro-etiquetas-abrir"]').trigger('click')
        const farinha = w.findAll('button').find((b) => b.text().includes('Farinha'))!
        await farinha.trigger('click')
        expect(ultimo(w)).toEqual({ precoMin: null, precoMax: null, etiqueta: 'farinha' })
        expect(w.emitted('mudou')).toHaveLength(1)

        await w.setProps({ modelValue: { precoMin: 5, precoMax: null, etiqueta: 'farinha' } })
        await w.find('[data-test="filtros-limpar"]').trigger('click')
        expect(ultimo(w)).toEqual(vazio)
        expect(w.emitted('mudou')).toHaveLength(2)
    })
})
