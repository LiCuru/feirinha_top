"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.diaCalendario = exports.diaEmBrasilia = void 0;
exports.janelaDeDias = janelaDeDias;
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
const diaEmBrasilia = (d) => FMT_DIA.format(d);
exports.diaEmBrasilia = diaEmBrasilia;
/** "AAAA-MM-DD" de uma data de calendário (`@db.Date`, meia-noite UTC). */
const diaCalendario = (d) => d.toISOString().slice(0, 10);
exports.diaCalendario = diaCalendario;
const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Janela inclusiva [de, ate] em dias "AAAA-MM-DD"; ponta ausente ou mal
 * formada = aberta. `contem(dia)` decide se um dia entra.
 */
function janelaDeDias(de, ate) {
    const ini = de && DIA_RE.test(de) ? de : null;
    const fim = ate && DIA_RE.test(ate) ? ate : null;
    return {
        de: ini, ate: fim,
        contem: (dia) => (ini === null || dia >= ini) && (fim === null || dia <= fim),
        /** Instante real (created_at, paid_at…). */
        contemInstante: (d) => (ini === null && fim === null) || ((ini === null || (0, exports.diaEmBrasilia)(d) >= ini) && (fim === null || (0, exports.diaEmBrasilia)(d) <= fim)),
        /** Data de calendário (@db.Date). */
        contemCalendario: (d) => (ini === null && fim === null) || ((ini === null || (0, exports.diaCalendario)(d) >= ini) && (fim === null || (0, exports.diaCalendario)(d) <= fim)),
    };
}
//# sourceMappingURL=diaBrasilia.js.map