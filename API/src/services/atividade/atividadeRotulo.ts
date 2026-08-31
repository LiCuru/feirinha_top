/**
 * Rótulo humano de uma atividade — compartilhado por AtividadeService e
 * GastoService (módulo à parte para não criar import circular entre os dois).
 */
export type AtividadeTipo = 'plantio' | 'colheita' | 'fabricacao';
export const ATIVIDADE_TIPOS: readonly AtividadeTipo[] = ['plantio', 'colheita', 'fabricacao'];
export const isAtividadeTipo = (t: unknown): t is AtividadeTipo =>
    typeof t === 'string' && (ATIVIDADE_TIPOS as readonly string[]).includes(t);

const TIPO_ROTULO: Record<AtividadeTipo, string> = { plantio: 'Plantio', colheita: 'Colheita', fabricacao: 'Fabricação' };

/** "Plantio" | "Colheita" | "Fabricação" | "Fabricação (secagem)". */
export const rotuloAtividade = (tipo: string | null | undefined, subtipo?: string | null): string => {
    const base = TIPO_ROTULO[(tipo ?? '') as AtividadeTipo] ?? 'Atividade';
    return subtipo ? `${base} (${subtipo})` : base;
};
