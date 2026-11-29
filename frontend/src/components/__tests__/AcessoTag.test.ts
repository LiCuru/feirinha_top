import { describe, it, expect, afterEach } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import naive from 'naive-ui'
import AcessoTag from '../AcessoTag.vue'
import TituloSticky from '../TituloSticky.vue'

// 2026-10-23: a etiqueta de acesso é uma linha própria, à direita, teleportada
// para `#app-acesso-slot` da casca — que fica logo abaixo do slot do título.
// Por isso ela está SEMPRE sob a faixa do título, sem medir nada, sem spacer
// e sem position:fixed. Sem o slot, renderiza no lugar.

afterEach(() => { document.body.innerHTML = '' })

function slots() {
    for (const id of ['app-titulo-slot', 'app-acesso-slot']) {
        const el = document.createElement('div'); el.id = id; document.body.appendChild(el)
    }
}

describe('AcessoTag — etiqueta de acesso na casca, sob o título', () => {
    it('mostra o nível; nada fora da lente (nivel null sem semAcesso)', async () => {
        const w = mount(defineComponent({
            components: { AcessoTag },
            template: '<div><AcessoTag nivel="gerenciar" /><AcessoTag nivel="visualizar" rotulo-visualizar="Só leitura" /><AcessoTag :nivel="null" /></div>',
        }), { global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        const textos = w.findAll('.acesso-tag').map((t) => t.text())
        expect(textos).toEqual(['Você pode gerenciar', 'Só leitura'])
        expect(w.find('.acesso-tag-spacer').exists()).toBe(false)
        w.unmount()
    })

    it('"Você não tem acesso" quando está na lente sem grant (semAcesso)', async () => {
        const w = mount(defineComponent({
            components: { AcessoTag },
            template: '<div><AcessoTag :nivel="null" sem-acesso /></div>',
        }), { global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        const tag = w.find('.acesso-tag')
        expect(tag.text()).toBe('Você não tem acesso')
        expect(tag.classes()).toContain('acesso-tag--sem')
        w.unmount()
    })

    it('"Só você pode acessar" na face pessoal dentro do grupo (soVoce), sem o tom de erro', async () => {
        const w = mount(defineComponent({
            components: { AcessoTag },
            template: '<div><AcessoTag :nivel="null" so-voce /></div>',
        }), { global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        const tag = w.find('.acesso-tag')
        expect(tag.text()).toBe('Só você pode acessar')
        expect(tag.classes()).not.toContain('acesso-tag--sem')
        w.unmount()
    })

    it('com os slots da casca, a etiqueta cai no slot de acesso, abaixo do slot do título — mesmo declarada antes', async () => {
        slots()
        const w = mount(defineComponent({
            components: { AcessoTag, TituloSticky },
            // Ordem das telas reais: a etiqueta vem antes da faixa no código.
            template: '<div><AcessoTag nivel="gerenciar" /><TituloSticky texto="Minha produção" /></div>',
        }), { global: { plugins: [naive] }, attachTo: document.body })
        await nextTick()
        const titulo = document.getElementById('app-titulo-slot')!
        const acesso = document.getElementById('app-acesso-slot')!
        expect(titulo.querySelector('.titulo-sticky-texto')?.textContent).toBe('Minha produção')
        expect(acesso.querySelector('.acesso-tag')?.textContent?.trim()).toBe('Você pode gerenciar')
        // O slot do título vem antes do de acesso no documento.
        expect(titulo.compareDocumentPosition(acesso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        // Fora da tela: a tela em si não contém a etiqueta.
        expect(w.find('.acesso-tag').exists()).toBe(false)
        w.unmount()
        await nextTick()
        expect(acesso.querySelector('.acesso-tag')).toBeNull()
    })
})
