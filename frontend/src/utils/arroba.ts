/**
 * O @ (endereço) de pessoa ou grupo, corrigido enquanto se digita: minúsculas,
 * sem acento, espaço/ponto/sublinhado viram hífen, e o que não é letra, número
 * ou hífen sai. Um hífen no fim fica enquanto a pessoa digita ("feirinha-"
 * a caminho de "feirinha-top"); quem envia tira com `arrobaPronto`.
 *
 * Usado ao criar um grupo (Meus grupos) e ao convidar um grupo (Moderação →
 * Convites, 2026-12-19): os dois campos formatam igual.
 */
export function formatarArroba(texto: string): string {
    return texto
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/^@+/, '')
        .replace(/[\s_.]+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-{2,}/g, '-')
        .replace(/^-/, '')
}

/** O @ como vai para o servidor: sem hífen sobrando no fim. */
export const arrobaPronto = (arroba: string): string => arroba.replace(/-+$/, '')

/**
 * Campo onde também se pode colar o link da página do grupo: de
 * "https://site/g/feirinha-top?x=1" fica só "feirinha-top". Sem "/g/" no
 * texto, é o mesmo que `formatarArroba`.
 */
export function arrobaDeLinkOuTexto(texto: string): string {
    const doLink = /\/g\/([^/?#\s]*)/i.exec(texto)
    let trecho = doLink ? doLink[1]! : texto
    if (doLink) { try { trecho = decodeURIComponent(trecho) } catch { /* fica como veio */ } }
    return formatarArroba(trecho)
}
