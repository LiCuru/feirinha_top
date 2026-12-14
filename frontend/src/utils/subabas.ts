/**
 * Ordem das sub-abas de cada aba principal que tem faixa de sub-abas, da
 * esquerda para a direita — UMA fonte para três consumidores:
 *  - o swipe dentro da tela (useSubTabSwipe em MinhasPlantas / AtualizarPerfil);
 *  - o swipe do TopMenu ao cruzar de uma aba principal para a vizinha: indo
 *    para a direita cai na sub-aba MAIS À ESQUERDA da próxima; indo para a
 *    esquerda cai na MAIS À DIREITA da anterior (2026-10-17: vindo de
 *    "Aprovar anúncios" o gesto caía em Risco ZARC, que ficou na ponta
 *    esquerda quando Finanças do grupo foi para a ponta direita);
 *  - os testes, que conferem a faixa desenhada contra esta lista.
 * A faixa de `<n-tab-pane>` em cada tela precisa seguir a mesma ordem.
 *
 * 2026-12-12: a sub-aba `zarc` só existe com o risco ZARC ligado no servidor
 * (ZARC_E_CLIMA=true, utils/recursos.ts). `subabasDe` é quem tira a aba da
 * lista quando ele está desligado; use-a em vez das constantes.
 */
import { zarcEClima } from './recursos'
export const SUBABAS_PLANTAS_LENTE = ['zarc', 'repasses', 'plantas', 'minhas-financas', 'gastos'] as const
export const SUBABAS_PLANTAS_PESSOAL = ['zarc', 'plantas', 'gastos'] as const
// Lente de CONSULTA (D79, 2026-11-01): o grupo da plataforma visto por quem
// não é membro — prestação de contas. Só a aba de Finanças existe.
export const SUBABAS_PLANTAS_CONSULTA = ['gastos'] as const
/** Como a lente chega às funções abaixo: pessoal, grupo da pessoa, ou consulta. */
export type TipoLente = boolean | 'consulta'
export function tipoDaLente(lente: { id: string; consulta?: boolean } | null | undefined): TipoLente {
    if (!lente) return false
    return lente.consulta ? 'consulta' : true
}
// Perfil pessoal (2026-10-22): Grupos | Meu perfil (a vitrine, como o
// comprador vê, rota meu-perfil) | Configurações (rota perfil — a tela de
// editar). Configurações na ponta direita como na faixa do grupo; era o menu
// de baixo "Configurações | Meu perfil". 2026-10-23: Grupos passou para a
// esquerda de Meu perfil, a pedido.
export const SUBABAS_PERFIL = ['grupos', 'meu-perfil', 'perfil'] as const
export type SubabaPerfil = (typeof SUBABAS_PERFIL)[number]
// Sob a lente de grupo a aba Perfil é o grupo: Perfil (a vitrine, rota
// grupo-perfil) | Configurações (rota atualizar-grupo). O swipe dentro da
// tela (AtualizarGrupo) anda por esta lista.
export const SUBABAS_GRUPO = ['perfil', 'configuracoes'] as const
export type SubabaGrupo = (typeof SUBABAS_GRUPO)[number]
// Para o TopMenu cruzar para a aba Perfil sob a lente, as pontas em nomes de
// rota que ele consegue empurrar sem params: AtualizarPerfil redireciona
// 'perfil' → grupo-perfil (Produtos, a ponta esquerda) e 'grupos' →
// atualizar-grupo (Configurações, a ponta direita). 2026-10-22: quando a
// faixa pessoal virou Meu perfil | Grupos | Configurações, 'perfil' passou a
// ser a ponta direita da lista pessoal e, sob a lente, o pouso vindo do
// Risco ZARC caía em Produtos; esta lista própria devolve Configurações.
export const SUBABAS_PERFIL_LENTE = ['perfil', 'grupos'] as const

/**
 * Onde o TopMenu pousa ao cruzar para a aba `tab` pelo arrasto (2026-10-31).
 * Sob a lente, a aba Perfil é o GRUPO: vai direto para a rota do grupo, com o
 * id da lente — vitrine (`grupo-perfil`) entrando pela esquerda,
 * Configurações (`atualizar-grupo`) entrando pela direita. Antes passava
 * pelas rotas pessoais (`perfil` / `grupos`), que montavam a lista "Meus
 * grupos" e só depois redirecionavam, esperando o guard consultar a API:
 * a pessoa via a tela de escolher o grupo com o grupo já escolhido.
 */
export function pousoDaAba(tab: string, dir: 1 | -1, lente: { id: string; consulta?: boolean } | null): { name: string; params?: Record<string, string> } {
    if (tab === 'perfil' && lente && !lente.consulta) {
        return { name: dir > 0 ? 'grupo-perfil' : 'atualizar-grupo', params: { grupoId: lente.id } }
    }
    const tipo = tipoDaLente(lente)
    return { name: dir > 0 ? subabaMaisAEsquerda(tab, tipo) : subabaMaisADireita(tab, tipo) }
}

export function subabasDe(tab: string, lente: TipoLente): readonly string[] {
    if (tab === 'plantas') {
        const lista: readonly string[] = lente === 'consulta' ? SUBABAS_PLANTAS_CONSULTA : lente ? SUBABAS_PLANTAS_LENTE : SUBABAS_PLANTAS_PESSOAL
        return zarcEClima.value ? lista : lista.filter((s) => s !== 'zarc')
    }
    if (tab === 'perfil') return lente ? SUBABAS_PERFIL_LENTE : SUBABAS_PERFIL
    // Abas sem faixa (mercado, admin): a própria rota.
    return [tab]
}
/** Rota em que se chega vindo da aba à ESQUERDA (swipe para a direita, entra pela borda direita). */
export function subabaMaisAEsquerda(tab: string, lente: TipoLente): string {
    return subabasDe(tab, lente)[0] ?? tab
}
/** Rota em que se chega vindo da aba à DIREITA (swipe para a esquerda, entra pela borda esquerda). */
export function subabaMaisADireita(tab: string, lente: TipoLente): string {
    const lista = subabasDe(tab, lente)
    return lista[lista.length - 1] ?? tab
}
