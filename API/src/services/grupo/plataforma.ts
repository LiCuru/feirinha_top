/**
 * O grupo da PLATAFORMA (2026-11-01): o grupo da própria Feirinha dentro do
 * app, apontado pela env `GRUPO_PLATAFORMA_ID`. Até 2026-10-31 o conceito
 * morava em `AfiliacaoService` (a venda da assinatura pelo link de quem fazia
 * parte dele). Com o fim da cobrança (D78) o grupo da plataforma passou a
 * servir a outra coisa: a prestação de contas. Qualquer pessoa logada consulta
 * as finanças dele pela lente (D79, `GrupoAuthService.podeConsultarFinancas`).
 */
export function grupoPlataformaId(): string | null {
    const v = process.env.GRUPO_PLATAFORMA_ID?.trim();
    return v || null;
}

export function ehGrupoPlataforma(grupoId: string | null | undefined): boolean {
    const p = grupoPlataformaId();
    return !!p && !!grupoId && p === grupoId;
}

/**
 * D82 (2026-11-01): o link de doação do site (a página no Apoia.se), env
 * `LINK_DOACAO`. Vai junto com o resumo de Finanças do grupo da plataforma —
 * quem vê as contas é quem confia em doar. Só https; qualquer outra coisa
 * (vazio, http, texto solto) vale como "sem link", para um erro de digitação
 * no .env nunca virar um botão que leva a lugar nenhum.
 */
export function linkDoacao(): string | null {
    const v = process.env.LINK_DOACAO?.trim();
    if (!v) return null;
    try {
        const u = new URL(v);
        return u.protocol === 'https:' ? u.toString() : null;
    } catch {
        return null;
    }
}
