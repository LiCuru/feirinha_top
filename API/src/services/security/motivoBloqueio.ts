/**
 * O porquê de um bloqueio, num formato só (D110, 2026-11-28).
 *
 * Todo bloqueio — de conta, de aparelho numa conta, de aparelho para todo
 * mundo, de navegador conhecido — grava o que este módulo monta:
 *
 *   regra         o nome fixo da regra que disparou (REGRAS, abaixo);
 *   descricao     a regra por extenso, em português, com os números do momento;
 *   decidido_por  'sistema' ou 'pessoa' (o id de quem decidiu fica na coluna
 *                 própria da tabela: locked_by / forbidden_by);
 *   numeros       o que foi contado para chegar à decisão;
 *   provas        ids dos registros que serviram de base, para quem for
 *                 conferir (tentativas de login, atividade suspeita, ação
 *                 automática).
 *
 * É registro interno, para quem administra conferir, explicar e corrigir. A
 * mensagem mostrada a quem foi bloqueado continua genérica: dizer a quem
 * ataca qual regra ele acionou ensina a contorná-la.
 */

export const REGRAS = {
    /** 5 senhas (ou códigos de verificação) erradas em 15 min, vindas de navegadores desconhecidos. */
    senhas_erradas: 'senhas_erradas',
    /** 5 erros em 15 min vindos de UM navegador conhecido: trava só ele. */
    senhas_erradas_no_aparelho_conhecido: 'senhas_erradas_no_aparelho_conhecido',
    /** A detecção de ameaças decidiu (o tipo de ameaça vai em numeros.ameaca). */
    deteccao_de_ameaca: 'deteccao_de_ameaca',
    /** Muitas trocas de IP na mesma sessão (computador ou tablet). */
    troca_rapida_de_ip: 'troca_rapida_de_ip',
    /** Uma pessoa da administração decidiu, com ou sem texto. */
    decisao_manual: 'decisao_manual',
} as const;
export type Regra = (typeof REGRAS)[keyof typeof REGRAS];

export interface MotivoBloqueio {
    regra: Regra;
    descricao: string;
    decidido_por: 'sistema' | 'pessoa';
    numeros: Record<string, unknown>;
    provas: Record<string, unknown>;
}

const limpar = (o: Record<string, unknown> | undefined) =>
    Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)));

export function motivoBloqueio(m: {
    regra: Regra;
    descricao: string;
    decididoPor: 'sistema' | 'pessoa';
    numeros?: Record<string, unknown>;
    provas?: Record<string, unknown>;
}): MotivoBloqueio {
    return {
        regra: m.regra,
        descricao: m.descricao.slice(0, 500),
        decidido_por: m.decididoPor,
        numeros: limpar(m.numeros),
        provas: limpar(m.provas),
    };
}

/** O que vai na coluna curta `reason` (até 255): a descrição, cortada. */
export const resumoDoMotivo = (m: MotivoBloqueio): string => m.descricao.slice(0, 255);

/** Decisão de uma pessoa: o texto dela (se houver) é a descrição. */
export function motivoManual(texto: unknown, oQue: string, extras: Record<string, unknown> = {}): MotivoBloqueio {
    const t = typeof texto === 'string' ? texto.trim() : '';
    return motivoBloqueio({
        regra: REGRAS.decisao_manual,
        descricao: t ? `${oQue}: ${t}` : `${oQue}, sem motivo escrito`,
        decididoPor: 'pessoa',
        numeros: extras,
    });
}

/** Decisão da detecção de ameaças (ação automática). */
export function motivoDaAmeaca(ctx: {
    reason: string; riskScore: number; suspiciousActivityId?: string | null; ipAddress?: string | null;
    loginAttemptId?: string | null; sessaoId?: string | null; twoFactorAttemptId?: string | null;
}, oQue: string, extras: Record<string, unknown> = {}): MotivoBloqueio {
    return motivoBloqueio({
        regra: REGRAS.deteccao_de_ameaca,
        descricao: `${oQue} pela detecção de ameaças: ${ctx.reason} (risco ${ctx.riskScore} de 10)`,
        decididoPor: 'sistema',
        numeros: { ameaca: ctx.reason, risco: ctx.riskScore, ip: ctx.ipAddress, ...extras },
        provas: {
            suspicious_activity_log_id: ctx.suspiciousActivityId, login_attempt_id: ctx.loginAttemptId,
            sessao_id: ctx.sessaoId, two_factor_attempt_id: ctx.twoFactorAttemptId,
        },
    });
}

/**
 * O que as listas do painel de Segurança mostram: `reason` passa a ser a frase
 * completa quando o bloqueio tem `detalhes` (os anteriores a 2026-11-28
 * continuam com o que tinham), e `motivo` leva a regra, quem decidiu, os
 * números e as provas para a janela de detalhe.
 */
export function motivoParaTela(linha: { reason?: string | null; detalhes?: unknown }): {
    reason: string | null;
    motivo: { regra: string | null; decidido_por: string | null; numeros: Record<string, unknown>; provas: Record<string, unknown> } | null;
} {
    const d = linha.detalhes && typeof linha.detalhes === 'object' ? (linha.detalhes as Partial<MotivoBloqueio>) : null;
    return {
        reason: (typeof d?.descricao === 'string' && d.descricao) || linha.reason || null,
        motivo: d ? { regra: d.regra ?? null, decidido_por: d.decidido_por ?? null, numeros: (d.numeros as any) ?? {}, provas: (d.provas as any) ?? {} } : null,
    };
}
