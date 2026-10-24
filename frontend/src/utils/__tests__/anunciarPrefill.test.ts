import { describe, it, expect, beforeEach } from 'vitest'
import { montarPrefillDeProduto, guardarPrefill, consumirPrefill } from '../anunciarPrefill'

// "anunciar" a partir do card da produção (2026-10-22): o pacote que a tela de
// Produção monta e o Mercado consome para abrir o modal preenchido.

const EU = 'u-eu'
const PR = {
    id: 'pa1', nome: 'Geleia de Jabuticaba', descricao: 'Sem conservantes',
    imagens: [
        { id: 'pi1', imagem_id: 'img1', url: 'https://cdn/1.jpg', creator: { id: EU } },
        { id: 'pi2', imagem_id: 'img2', url: 'https://cdn/2.jpg', creator: { id: 'u-outra' } },
        { id: 'pi3', imagem_id: null, url: 'https://cdn/3.jpg', creator: { id: EU } },
    ],
    responsavel_pessoa_id: 'pessoa-9',
}
const ATIVS = [{ id: 'a1' }, { id: 'a2', deleted: true }, { id: 'a3' }]

beforeEach(() => sessionStorage.clear())

describe('anunciarPrefill', () => {
    it('leva nome, descrição, só as fotos que eu enviei, as produções não excluídas e a responsável', () => {
        const p = montarPrefillDeProduto(PR, ATIVS, EU)
        expect(p.origem).toEqual({ tipo: 'produto_artesanal', id: 'pa1', nome: 'Geleia de Jabuticaba' })
        expect(p.titulo).toBe('Geleia de Jabuticaba')
        expect(p.descricao).toBe('Sem conservantes')
        expect(p.imagens).toEqual([{ imagem_id: 'img1', url: 'https://cdn/1.jpg' }])
        expect(p.fotosDeOutros).toBe(1)
        expect(p.atividade_ids).toEqual(['a1', 'a3'])
        expect(p.responsavel_pessoa_id).toBe('pessoa-9')
    })
    it('produto sem nome nem fotos: campos vazios, sem erro', () => {
        const p = montarPrefillDeProduto({ id: 'pa2', nome: null, descricao: null, imagens: [] }, [], EU)
        expect(p.titulo).toBe('')
        expect(p.imagens).toEqual([])
        expect(p.fotosDeOutros).toBe(0)
        expect(p.responsavel_pessoa_id).toBeNull()
    })
    it('guardar e consumir: só devolve para o produto certo, e uma vez só', () => {
        guardarPrefill(montarPrefillDeProduto(PR, ATIVS, EU))
        expect(consumirPrefill('outro')).toBeNull()
        guardarPrefill(montarPrefillDeProduto(PR, ATIVS, EU))
        expect(consumirPrefill('pa1')?.titulo).toBe('Geleia de Jabuticaba')
        expect(consumirPrefill('pa1')).toBeNull()
    })
})
