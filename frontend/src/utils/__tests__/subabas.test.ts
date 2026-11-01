import { describe, it, expect } from 'vitest'
import { subabaMaisAEsquerda, subabaMaisADireita, subabasDe, SUBABAS_GRUPO, SUBABAS_PERFIL, pousoDaAba } from '../subabas'

// 2026-10-17: vindo de "Aprovar anúncios" (Mercado) e arrastando para voltar
// à aba Produção, o gesto caía em Risco ZARC. A regra: entrar pela esquerda
// cai na sub-aba mais à direita; entrar pela direita, na mais à esquerda.
describe('subabas — pouso ao cruzar de aba principal pelo swipe', () => {
    it('voltando do Mercado cai em Finanças (a mais à direita), nas duas lentes', () => {
        expect(subabaMaisADireita('plantas', true)).toBe('gastos')
        expect(subabaMaisADireita('plantas', false)).toBe('gastos')
    })
    it('avançando do Perfil cai em Risco ZARC (a mais à esquerda)', () => {
        expect(subabaMaisAEsquerda('plantas', true)).toBe('zarc')
        expect(subabaMaisAEsquerda('plantas', false)).toBe('zarc')
    })
    // 2026-10-23: a faixa do Perfil pessoal é Grupos | Meu perfil |
    // Configurações (rota 'perfil'); configurações à direita como a do grupo.
    // Vindo de Plantas o pouso é em Configurações; da esquerda, em Grupos.
    it('Perfil pessoal: entra por Grupos, volta por Configurações', () => {
        expect(SUBABAS_PERFIL).toEqual(['grupos', 'meu-perfil', 'perfil'])
        expect(subabaMaisAEsquerda('perfil', false)).toBe('grupos')
        expect(subabaMaisADireita('perfil', false)).toBe('perfil')
    })
    // 2026-10-21: sob a lente, a aba Perfil tem Produtos | Membros |
    // Configurações no topo. Voltando de Plantas (do Risco ZARC) o TopMenu
    // pede 'grupos', que AtualizarPerfil redireciona para as configurações do
    // grupo — a ponta direita da faixa, como a regra manda. Entrando pela
    // esquerda cai em 'perfil', que vira Produtos. (2026-10-22: 'perfil'
    // tinha virado a ponta direita da lista pessoal e o pouso do ZARC caía em
    // Produtos; a lente ganhou lista própria.)
    it('lente de grupo: voltando do ZARC cai em Configurações do grupo', () => {
        expect(SUBABAS_GRUPO).toEqual(['perfil', 'configuracoes'])
        expect(subabaMaisADireita('perfil', true)).toBe('grupos')
        expect(subabaMaisAEsquerda('perfil', true)).toBe('perfil')
    })
    it('aba sem faixa devolve a própria rota', () => {
        expect(subabasDe('mercado', true)).toEqual(['mercado'])
        expect(subabaMaisAEsquerda('seguranca', false)).toBe('seguranca')
        expect(subabaMaisADireita('mercado', false)).toBe('mercado')
    })
})

// 2026-10-31: sob a lente, cruzar para a aba Perfil pousa direto no grupo.
describe('pousoDaAba', () => {
    const lente = { id: 'g1' }
    it('sob a lente, Perfil pousa na vitrine do grupo pela esquerda e nas Configurações pela direita', () => {
        expect(pousoDaAba('perfil', 1, lente)).toEqual({ name: 'grupo-perfil', params: { grupoId: 'g1' } })
        expect(pousoDaAba('perfil', -1, lente)).toEqual({ name: 'atualizar-grupo', params: { grupoId: 'g1' } })
    })
    it('sem lente, Perfil pousa nas pontas da faixa pessoal (Grupos | Meu perfil | Configurações)', () => {
        expect(pousoDaAba('perfil', 1, null)).toEqual({ name: 'grupos' })
        expect(pousoDaAba('perfil', -1, null)).toEqual({ name: 'perfil' })
    })
    it('as outras abas seguem as pontas de subabasDe', () => {
        expect(pousoDaAba('plantas', 1, lente)).toEqual({ name: 'zarc' })
        expect(pousoDaAba('plantas', -1, null)).toEqual({ name: 'gastos' })
        expect(pousoDaAba('mercado', 1, null)).toEqual({ name: 'mercado' })
    })
})
