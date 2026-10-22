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
 */
export const SUBABAS_PLANTAS_LENTE = ['zarc', 'repasses', 'plantas', 'minhas-financas', 'gastos'] as const
export const SUBABAS_PLANTAS_PESSOAL = ['zarc', 'plantas', 'gastos'] as const
export const SUBABAS_PERFIL = ['perfil', 'grupos'] as const
// Sob a lente de grupo a aba Perfil é o grupo: Produtos | Membros (as duas
// metades da vitrine, rota grupo-perfil com ?aba=membros) | Configurações
// (rota atualizar-grupo). O swipe dentro da tela (AtualizarGrupo) anda por
// esta lista. Para o TopMenu continuam valendo 'perfil' e 'grupos': sob a
// lente AtualizarPerfil redireciona 'perfil' → grupo-perfil (Produtos, a
// ponta esquerda) e 'grupos' → atualizar-grupo (Configurações, a ponta
// direita) — então o pouso vindo de Plantas cai em Configurações.
export const SUBABAS_GRUPO = ['produtos', 'membros', 'configuracoes'] as const
export type SubabaGrupo = (typeof SUBABAS_GRUPO)[number]

export function subabasDe(tab: string, lente: boolean): readonly string[] {
    if (tab === 'plantas') return lente ? SUBABAS_PLANTAS_LENTE : SUBABAS_PLANTAS_PESSOAL
    if (tab === 'perfil') return SUBABAS_PERFIL
    // Abas sem faixa (mercado, admin): a própria rota.
    return [tab]
}
/** Rota em que se chega vindo da aba à ESQUERDA (swipe para a direita, entra pela borda direita). */
export function subabaMaisAEsquerda(tab: string, lente: boolean): string {
    return subabasDe(tab, lente)[0] ?? tab
}
/** Rota em que se chega vindo da aba à DIREITA (swipe para a esquerda, entra pela borda esquerda). */
export function subabaMaisADireita(tab: string, lente: boolean): string {
    const lista = subabasDe(tab, lente)
    return lista[lista.length - 1] ?? tab
}
