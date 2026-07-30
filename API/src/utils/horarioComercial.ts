// Seller working hours ('HH:MM' pairs + weekday CSV on usuario/grupo). The
// pedidos window gates the feirinha; the entregas window is informational.
// Shared by the profile/grupo update services (validation) and the
// marketplace search (is-the-shop-open check).
import { ValidationError } from '../middleware/errorHandler';

export const HORA_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export interface HorariosInput {
    horario_pedidos_inicio?: string | null;
    horario_pedidos_fim?: string | null;
    /** Weekday numbers 0-6 (0 = domingo); [] or all 7 = every day (stored null). */
    horario_pedidos_dias?: number[] | null;
    horario_entregas_inicio?: string | null;
    horario_entregas_fim?: string | null;
    horario_entregas_dias?: number[] | null;
}

function normalizeHora(valor: string | null | undefined, campo: string): string | null {
    if (valor == null || valor === '') return null;
    const v = String(valor).trim();
    if (!HORA_REGEX.test(v)) {
        throw new ValidationError(`${campo} deve estar no formato HH:MM (00:00–23:59)`);
    }
    return v;
}

/**
 * Weekday array -> stored CSV. Deduped and sorted ascending; null/[] and the
 * full week both normalize to null ("every day"), so there is exactly one
 * representation of "no day restriction".
 */
function normalizeDias(valor: number[] | null | undefined, rotulo: string): string | null {
    if (valor == null) return null;
    if (!Array.isArray(valor)) throw new ValidationError(`Dias do ${rotulo} devem ser uma lista de 0 a 6`);
    const dias = [...new Set(valor)].sort((a, b) => a - b);
    if (dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
        throw new ValidationError(`Dias do ${rotulo} devem ser números de 0 (domingo) a 6 (sábado)`);
    }
    if (dias.length === 0 || dias.length === 7) return null;
    return dias.join(',');
}

/**
 * Turn a partial horários payload into a prisma patch. Hours are a pair:
 * touching either side of a window requires both sides coherent — set both to
 * 'HH:MM' values, or clear both with null. Days ride with the window they
 * belong to and may restrict it even without hours (whole selected days).
 * Fields absent from the input leave the stored value untouched.
 */
export function buildHorariosPatch(input: HorariosInput): Record<string, string | null> {
    const patch: Record<string, string | null> = {};
    const janelas = [
        {
            ini: 'horario_pedidos_inicio', fim: 'horario_pedidos_fim', dias: 'horario_pedidos_dias',
            rotulo: 'horário dos pedidos',
        },
        {
            ini: 'horario_entregas_inicio', fim: 'horario_entregas_fim', dias: 'horario_entregas_dias',
            rotulo: 'horário das entregas',
        },
    ] as const;
    for (const j of janelas) {
        const iniIn = input[j.ini];
        const fimIn = input[j.fim];
        const diasIn = input[j.dias];
        if (iniIn === undefined && fimIn === undefined && diasIn === undefined) continue;
        if (iniIn !== undefined || fimIn !== undefined) {
            const inicio = normalizeHora(iniIn, `${j.rotulo} (início)`);
            const fim = normalizeHora(fimIn, `${j.rotulo} (fim)`);
            if ((inicio === null) !== (fim === null)) {
                throw new ValidationError(`Defina início e fim do ${j.rotulo}, ou limpe os dois.`);
            }
            patch[j.ini] = inicio;
            patch[j.fim] = fim;
        }
        if (diasIn !== undefined) {
            patch[j.dias] = normalizeDias(diasIn, j.rotulo);
        }
    }
    if (Object.keys(patch).length === 0) {
        throw new ValidationError('Informe ao menos um horário para atualizar');
    }
    return patch;
}

/** Parse a stored weekday CSV back into a number set (null = every day). */
export function parseDiasCsv(csv: string | null | undefined): Set<number> | null {
    if (!csv) return null;
    const dias = csv.split(',').map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    return dias.length ? new Set(dias) : null;
}

/** Current wall-clock 'HH:MM' in the marketplace's timezone (São Paulo). */
export function horaAtualBrasil(agora: Date = new Date()): string {
    return new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(agora);
}

const DIA_POR_SIGLA: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Current weekday (0 = domingo … 6 = sábado) in São Paulo. */
export function diaAtualBrasil(agora: Date = new Date()): number {
    const sigla = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Sao_Paulo',
        weekday: 'short',
    }).format(agora);
    return DIA_POR_SIGLA[sigla] ?? agora.getDay();
}

/**
 * Whether the seller is open at (`hoje`, `agora`). No hours + no days = always
 * open. Days without hours = open the whole selected days. inicio > fim means
 * the window crosses midnight — the stretch after midnight still belongs to
 * the PREVIOUS day's window (Friday 18:00–02:00 covers Saturday 01:00 when
 * Friday is a selected day, regardless of Saturday).
 */
export function dentroDaJanela(
    janela: { inicio?: string | null; fim?: string | null; dias?: string | null } | null | undefined,
    agora: string,
    hoje: number,
): boolean {
    if (!janela) return true;
    const dias = parseDiasCsv(janela.dias);
    const diaOk = (d: number) => dias === null || dias.has(d);
    const { inicio, fim } = janela;
    if (!inicio || !fim) return diaOk(hoje);
    if (inicio <= fim) return diaOk(hoje) && agora >= inicio && agora <= fim;
    const ontem = (hoje + 6) % 7;
    return (diaOk(hoje) && agora >= inicio) || (diaOk(ontem) && agora <= fim);
}
