/**
 * O grupo da PLATAFORMA: o grupo da própria Feirinha dentro do app, apontado
 * pela env `GRUPO_PLATAFORMA_ID`. Até 2026-10-31 o conceito morava em
 * `AfiliacaoService`; de 2026-11-01 a 2026-11-18 serviu à consulta pública das
 * finanças (D79) e ao link de doação (D82), que saíram em 2026-11-18. As
 * finanças dele seguem as mesmas permissões de qualquer outro grupo.
 */
export function grupoPlataformaId(): string | null {
    const v = process.env.GRUPO_PLATAFORMA_ID?.trim();
    return v || null;
}

export function ehGrupoPlataforma(grupoId: string | null | undefined): boolean {
    const p = grupoPlataformaId();
    return !!p && !!grupoId && p === grupoId;
}
