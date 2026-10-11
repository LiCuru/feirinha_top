/**
 * Rótulo humano de uma atividade — compartilhado por AtividadeService e
 * GastoService (módulo à parte para não criar import circular entre os dois).
 *
 * Tipo ÚNICO desde 2026-10-11 (D60): "Produção". Os três tipos antigos
 * (produção) confundiam quem registra — a pessoa
 * tinha que decidir uma categoria antes de anotar o que fez. As linhas
 * antigas foram migradas para 'producao'; `subtipo` (rótulo livre) continua
 * existindo para quem quiser detalhar ("Produção (secagem)").
 */
export type AtividadeTipo = 'producao';
export const ATIVIDADE_TIPOS: readonly AtividadeTipo[] = ['producao'];
export const isAtividadeTipo = (t: unknown): t is AtividadeTipo =>
    typeof t === 'string' && (ATIVIDADE_TIPOS as readonly string[]).includes(t);

const TIPO_ROTULO: Record<AtividadeTipo, string> = { producao: 'Produção' };

/** "Produção" | "Produção (secagem)". */
export const rotuloAtividade = (tipo: string | null | undefined, subtipo?: string | null): string => {
    const base = TIPO_ROTULO[(tipo ?? '') as AtividadeTipo] ?? 'Produção';
    return subtipo ? `${base} (${subtipo})` : base;
};
