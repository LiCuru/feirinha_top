import { describe, it, expect, beforeEach } from 'vitest'
import { grupoContexto, setGrupoContexto, sincronizarContextoDoGrupo } from '../GrupoContexto'

// A tarja "Atuando como <nome>" acompanha o nome/logo salvos na tela do grupo
// — só quando a lente está nesse grupo.

describe('sincronizarContextoDoGrupo', () => {
    beforeEach(() => setGrupoContexto({ id: 'g1', nome: 'Nome Antigo', logo_url: null }))

    it('atualiza nome e logo do grupo da lente, inclusive no localStorage', () => {
        sincronizarContextoDoGrupo('g1', { nome: 'Nome Novo', logo_url: 'https://x/logo.png' })
        expect(grupoContexto.value).toEqual({ id: 'g1', nome: 'Nome Novo', logo_url: 'https://x/logo.png' })
        expect(JSON.parse(localStorage.getItem('grupoContexto')!)).toMatchObject({ nome: 'Nome Novo' })
    })

    it('ignora outro grupo e nome vazio', () => {
        sincronizarContextoDoGrupo('g2', { nome: 'Outro' })
        expect(grupoContexto.value?.nome).toBe('Nome Antigo')
        sincronizarContextoDoGrupo('g1', { nome: '  ' })
        expect(grupoContexto.value?.nome).toBe('Nome Antigo')
    })

    it('sem lente, não cria contexto', () => {
        setGrupoContexto(null)
        sincronizarContextoDoGrupo('g1', { nome: 'Nome Novo' })
        expect(grupoContexto.value).toBeNull()
    })
})
