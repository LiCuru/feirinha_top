import { describe, it, expect } from 'vitest'
import { subabaMaisAEsquerda, subabaMaisADireita, subabasDe, SUBABAS_GRUPO } from '../subabas'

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
    it('Perfil: entra por Perfil, volta por Grupos', () => {
        expect(subabaMaisAEsquerda('perfil', false)).toBe('perfil')
        expect(subabaMaisADireita('perfil', true)).toBe('grupos')
    })
    // 2026-10-21: sob a lente, a aba Perfil tem Produtos | Membros |
    // Configurações no topo. Voltando de Plantas o TopMenu pede 'grupos', que
    // AtualizarPerfil redireciona para as configurações do grupo — a ponta
    // direita da faixa, como a regra manda.
    it('lente de grupo: a faixa do Perfil é Produtos | Membros | Configurações', () => {
        expect(SUBABAS_GRUPO).toEqual(['produtos', 'membros', 'configuracoes'])
        expect(subabaMaisADireita('perfil', true)).toBe('grupos')
    })
    it('aba sem faixa devolve a própria rota', () => {
        expect(subabasDe('mercado', true)).toEqual(['mercado'])
        expect(subabaMaisAEsquerda('seguranca', false)).toBe('seguranca')
        expect(subabaMaisADireita('mercado', false)).toBe('mercado')
    })
})
