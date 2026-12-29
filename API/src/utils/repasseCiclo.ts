/**
 * Dia do repasse do grupo (D53, 2026-10-03).
 *
 * O grupo escolhe em que ritmo paga o quinhão a quem produziu: toda semana
 * num dia da semana, ou todo mês num dia do mês. Cada venda liberada (janela
 * do CDC vencida) VENCE na primeira data do ciclo a partir da liberação — é
 * do vencimento, e não da liberação, que se conta o atraso.
 *
 * Tudo em America/Sao_Paulo. O Brasil não tem horário de verão desde 2019,
 * então o deslocamento é fixo (-03:00) e dá para montar as datas sem
 * biblioteca de fuso.
 */

/** 'nenhum' (2026-10-26): o grupo não paga parte a ninguém. Só MEI até a D147 (2026-12-16); hoje, qualquer cadastro fiscal. */
export type RepasseCiclo = 'semanal' | 'mensal' | 'nenhum';

export interface CicloRepasse {
    repasse_ciclo: string | null;
    repasse_dia: number | null;
}

const DIA_MS = 24 * 3600_000;
const OFFSET_SP_MS = 3 * 3600_000; // UTC-3

const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

/** Valida e normaliza o par ciclo/dia (lança mensagem legível). */
export function validarCiclo(ciclo: unknown, dia: unknown): { repasse_ciclo: RepasseCiclo | null; repasse_dia: number | null } {
    if (ciclo == null || ciclo === '') {
        if (dia != null && dia !== '') throw new Error('Informe o ciclo do repasse junto com o dia');
        return { repasse_ciclo: null, repasse_dia: null };
    }
    if (ciclo === 'nenhum') {
        if (dia != null && dia !== '') throw new Error('"Sem repasse" não tem dia');
        return { repasse_ciclo: 'nenhum', repasse_dia: null };
    }
    if (ciclo !== 'semanal' && ciclo !== 'mensal') throw new Error('Ciclo de repasse inválido (semanal, mensal ou nenhum)');
    if (dia == null || dia === '') throw new Error('Informe o dia do repasse');
    const d = typeof dia === 'number' ? dia : Number(dia);
    if (!Number.isInteger(d)) throw new Error('Informe o dia do repasse');
    if (ciclo === 'semanal' && (d < 0 || d > 6)) throw new Error('Dia da semana inválido (0 = domingo … 6 = sábado)');
    if (ciclo === 'mensal' && (d < 1 || d > 28)) throw new Error('Dia do mês inválido (1 a 28, para existir em todo mês)');
    return { repasse_ciclo: ciclo, repasse_dia: d };
}

export function cicloDefinido(c: CicloRepasse | null | undefined): boolean {
    return !!c && (c.repasse_ciclo === 'semanal' || c.repasse_ciclo === 'mensal') && c.repasse_dia != null;
}

/** "Sem repasse": o dinheiro fica na conta do grupo. Não é um ciclo definido — é a ausência de repasse. */
export function semRepasse(c: CicloRepasse | null | undefined): boolean {
    return !!c && c.repasse_ciclo === 'nenhum';
}

/**
 * O grupo cobra comissão mas não tem dia de repasse (D171, 2026-12-27).
 * Comissão entre 0 e 100% quer dizer que o RESTO da venda é de quem produziu:
 * sem dia de repasse (nem definido, ou "sem repasse") ninguém sabe quando essa
 * parte é paga. 0% (sem comissão) e 100% (tudo do grupo) não travam nada.
 */
export function faltaRepasseParaComissao(comissao: number, c: CicloRepasse | null | undefined): boolean {
    return comissao > 0 && comissao < 100 && !cicloDefinido(c);
}

/**
 * Comissão e repasse são cadastrados JUNTOS (D172, 2026-12-27): qual dos dois
 * falta para o par ficar completo? null = completo, ou nenhum dos dois ainda.
 * `comissao` null = nunca definida (0% é uma escolha, não falta).
 * "Sem repasse" conta como repasse marcado, menos com comissão entre 0 e 100%.
 */
export function oQueFaltaNoPar(comissao: number | null, c: CicloRepasse | null | undefined): 'comissao' | 'repasse' | null {
    const temRepasse = cicloDefinido(c) || semRepasse(c);
    if (comissao == null) return temRepasse ? 'comissao' : null;
    return !temRepasse || faltaRepasseParaComissao(comissao, c) ? 'repasse' : null;
}

/** Partes de calendário de um instante, em São Paulo. */
function partesSP(d: Date): { ano: number; mes: number; dia: number; semana: number } {
    const local = new Date(d.getTime() - OFFSET_SP_MS);
    return { ano: local.getUTCFullYear(), mes: local.getUTCMonth(), dia: local.getUTCDate(), semana: local.getUTCDay() };
}

/** Meia-noite de São Paulo do dia (ano, mês 0-11, dia). */
function meiaNoiteSP(ano: number, mes: number, dia: number): Date {
    return new Date(Date.UTC(ano, mes, dia) + OFFSET_SP_MS);
}

/**
 * Quando vence o repasse de uma venda liberada em `liberadoEm`: a primeira
 * data do ciclo no dia da liberação ou depois (meia-noite de São Paulo).
 * Sem ciclo definido, vence na própria liberação — a regra anterior a D53,
 * que ainda vale para o que foi vendido antes de o grupo escolher o dia.
 */
export function vencimentoDe(liberadoEm: Date | string, ciclo: CicloRepasse | null | undefined): Date {
    const lib = new Date(liberadoEm);
    if (!cicloDefinido(ciclo)) return lib;
    const p = partesSP(lib);
    const alvo = ciclo!.repasse_dia!;
    if (ciclo!.repasse_ciclo === 'semanal') {
        const delta = (alvo - p.semana + 7) % 7;
        return meiaNoiteSP(p.ano, p.mes, p.dia + delta);
    }
    // mensal: este mês se o dia ainda não passou, senão o mês que vem.
    return p.dia <= alvo ? meiaNoiteSP(p.ano, p.mes, alvo) : meiaNoiteSP(p.ano, p.mes + 1, alvo);
}

/**
 * A JANELA de liberações que vence em `venceEm` (2026-10-22): a semana ou o
 * mês que aquele repasse cobre, em dias de calendário de São Paulo,
 * inclusivos. Semanal: os 7 dias que terminam no dia do repasse (liberado na
 * própria sexta já vence nela — ver vencimentoDe). Mensal: do dia seguinte ao
 * repasse anterior até o dia do repasse. Sem ciclo: null (vence na liberação).
 * É o que a tela mostra em "de qual semana é esta pendência".
 */
export function janelaDoVencimento(venceEm: Date | string, ciclo: CicloRepasse | null | undefined): { de: Date; ate: Date } | null {
    if (!cicloDefinido(ciclo)) return null;
    const v = new Date(venceEm);
    const p = partesSP(v);
    const ate = meiaNoiteSP(p.ano, p.mes, p.dia);
    const de = ciclo!.repasse_ciclo === 'semanal'
        ? meiaNoiteSP(p.ano, p.mes, p.dia - 6)
        : meiaNoiteSP(p.ano, p.mes - 1, p.dia + 1);
    return { de, ate };
}

/** O próximo dia de repasse a partir de agora (para a tela). */
export function proximoVencimento(ciclo: CicloRepasse | null | undefined, agora: Date = new Date()): Date | null {
    if (!cicloDefinido(ciclo)) return null;
    return vencimentoDe(agora, ciclo);
}

/** Dias inteiros desde `d` (negativo se `d` está no futuro). */
export function diasDesde(d: Date | string | null | undefined, agora: Date = new Date()): number {
    if (!d) return 0;
    return Math.floor((agora.getTime() - new Date(d).getTime()) / DIA_MS);
}

/** "toda sexta-feira" / "todo dia 10" / null. */
export function descreverCiclo(ciclo: CicloRepasse | null | undefined): string | null {
    if (semRepasse(ciclo)) return 'sem repasse: todo o dinheiro das vendas fica na conta do grupo';
    if (!cicloDefinido(ciclo)) return null;
    return ciclo!.repasse_ciclo === 'semanal'
        ? `toda ${DIAS_SEMANA[ciclo!.repasse_dia!]}`
        : `todo dia ${ciclo!.repasse_dia}`;
}

/** dd/mm/aaaa em São Paulo. */
export function formatarDataSP(d: Date | string | null | undefined): string {
    if (!d) return '';
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(new Date(d));
}
