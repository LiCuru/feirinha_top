import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import naive from 'naive-ui'
import ConfirmarArquivo from '../ConfirmarArquivo.vue'
import { confirmarArquivo, confirmarArquivos } from '../../utils/confirmarArquivo'

// O modal "é este arquivo mesmo?", com um arquivo só ou (D146) várias fotos do mesmo documento.
vi.mock('../../utils/backButtonClose', () => ({ useBackButtonClose: () => undefined }))
const foto = (n: string) => new File(['x'], n, { type: 'image/jpeg' })
const q = (s: string) => document.body.querySelector(s) as HTMLElement | null
const itens = () => document.body.querySelectorAll('[data-test="ca-item"]').length
const botao = (t: string) => [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === t)!
async function juntar(...nomes: string[]) {
    const input = q('[data-test="ca-mais-arquivo"]') as HTMLInputElement
    Object.defineProperty(input, 'files', { value: nomes.map(foto), configurable: true })
    input.dispatchEvent(new Event('change')); await flushPromises()
}

describe('ConfirmarArquivo', () => {
    beforeEach(() => { document.body.innerHTML = ''; mount(ConfirmarArquivo, { attachTo: document.body, global: { plugins: [naive] } }) })

    it('um arquivo só: sem opção de juntar outra foto', async () => {
        const p = confirmarArquivo(foto('a.jpg')); await flushPromises()
        expect(itens()).toBe(1)
        expect(q('[data-test="ca-mais"]')).toBeNull()
        botao('É este, enviar').click()
        expect(await p).toBe(true)
    })

    it('várias: junta, tira uma e devolve as que ficaram, na ordem', async () => {
        const p = confirmarArquivos([foto('frente.jpg')], { maximo: 3, confirmar: 'Enviar' }); await flushPromises()
        expect(q('[data-test="ca-tirar"]')).toBeNull()
        await juntar('errada.jpg', 'verso.jpg')
        expect(itens()).toBe(3)
        expect(q('[data-test="ca-mais"]')).toBeNull() // chegou no máximo
        ;(document.body.querySelectorAll('[data-test="ca-tirar"]')[1] as HTMLElement).click(); await flushPromises()
        botao('Enviar').click()
        expect((await p)!.map((f) => f.name)).toEqual(['frente.jpg', 'verso.jpg'])
    })

    it('passou do máximo: avisa que ficaram fotos de fora; "Escolher outro" não envia nada', async () => {
        const p = confirmarArquivos(['1', '2', '3', '4'].map(foto), { maximo: 3 }); await flushPromises()
        expect(itens()).toBe(3)
        expect(document.body.textContent).toContain('ficaram de fora')
        botao('Escolher outro').click()
        expect(await p).toBeNull()
    })
})
