/**
 * Dias no calendário do Brasil (2026-10-27).
 *
 * O servidor roda em UTC e o Brasil está em UTC−3 (sem horário de verão
 * desde 2019). Um filtro "de 27/10 a 27/10" precisa pegar o que aconteceu
 * das 00:00 às 23:59 DO BRASIL — antes, `Date.parse('2026-10-27')` dava a
 * meia-noite de Londres (21:00 do dia 26 aqui), e uma venda das 22:00 caía
 * no dia seguinte. A operadora viu como "o filtro seleciona um dia antes".
 *
 * Dois tipos de data entram nos recortes:
 *  - instante real (`created_at`, `paid_at`): o dia é o do relógio do
 *    Brasil → `diaEmBrasilia`;
 *  - data de calendário (`@db.Date`, guardada como meia-noite UTC do dia
 *    escolhido): o dia é o que está escrito → `diaCalendario`.
 * Os dois viram "AAAA-MM-DD" e o recorte compara texto com texto.
 */
const FMT_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

/** "AAAA-MM-DD" do instante no relógio do Brasil. */
export const diaEmBrasilia = (d: Date): string => FMT_DIA.format(d);

/** "AAAA-MM-DD" de uma data de calendário (`@db.Date`, meia-noite UTC). */
export const diaCalendario = (d: Date): string => d.toISOString().slice(0, 10);

const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Janela inclusiva [de, ate] em dias "AAAA-MM-DD"; ponta ausente ou mal
 * formada = aberta. `contem(dia)` decide se um dia entra.
 */
export function janelaDeDias(de?: string | null, ate?: string | null) {
    const ini = de && DIA_RE.test(de) ? de : null;
    const fim = ate && DIA_RE.test(ate) ? ate : null;
    return {
        de: ini, ate: fim,
        contem: (dia: string): boolean => (ini === null || dia >= ini) && (fim === null || dia <= fim),
        /** Instante real (created_at, paid_at…). */
        contemInstante: (d: Date): boolean => (ini === null && fim === null) || ((ini === null || diaEmBrasilia(d) >= ini) && (fim === null || diaEmBrasilia(d) <= fim)),
        /** Data de calendário (@db.Date). */
        contemCalendario: (d: Date): boolean => (ini === null && fim === null) || ((ini === null || diaCalendario(d) >= ini) && (fim === null || diaCalendario(d) <= fim)),
    };
}

/**
 * Pré-filtro de banco para uma janela de dias: o intervalo de INSTANTES que
 * com certeza contém todos os dias da janela no relógio do Brasil, com um dia
 * de folga de cada lado (o fuso desloca no máximo algumas horas). É de
 * propósito mais largo que a janela: serve para o banco não devolver o
 * histórico inteiro; quem decide o dia exato continua sendo `contemInstante`.
 * null = janela aberta dos dois lados (sem filtro).
 */
export function intervaloFolgadoDaJanela(janela: { de: string | null; ate: string | null }): { gte?: Date; lte?: Date } | null {
    if (!janela.de && !janela.ate) return null;
    const DIA_MS = 24 * 3600_000;
    return {
        ...(janela.de ? { gte: new Date(new Date(`${janela.de}T00:00:00Z`).getTime() - DIA_MS) } : {}),
        ...(janela.ate ? { lte: new Date(new Date(`${janela.ate}T00:00:00Z`).getTime() + 2 * DIA_MS) } : {}),
    };
}
