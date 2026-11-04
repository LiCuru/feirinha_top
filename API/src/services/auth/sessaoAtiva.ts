/**
 * Regra única de "sessão ativa".
 *
 * Até 2026-11-03 uma sessão contava como ativa até expirar (30 dias) ou ser
 * revogada, sem olhar se ainda era usada. Uma sessão abandonada — o cookie num
 * navegador que nunca mais abre o site, como o celular acessando o domínio do
 * túnel antigo — seguia "ativa" por um mês: inflava a contagem no painel, gastava
 * uma das 5 vagas por conta e disparava o alerta de sessões simultâneas.
 *
 * Agora uma sessão é ativa se não foi revogada, não expirou E foi usada dentro
 * da janela de inatividade (`SESSION_INACTIVITY_DAYS`, padrão 7, mínimo 1).
 * Uma sessão recém-criada ainda sem `last_used_at` conta pela data de criação.
 * Toda contagem/listagem de sessões ativas deve passar por `whereSessaoAtiva`,
 * para que painel, limite por conta e detector de ameaças vejam o mesmo número.
 *
 * Este módulo não importa nada do serviço de sessão para evitar ciclo
 * (sessionServiceSecure → ThreatDetectionService → SessionThreatDetector).
 */
import { Prisma } from '@prisma/client';

const DIA_MS = 24 * 60 * 60 * 1000;

/** Dias sem uso a partir dos quais a sessão é considerada abandonada. */
export function diasDeInatividade(): number {
    const n = Number.parseInt(process.env.SESSION_INACTIVITY_DAYS ?? '', 10);
    return Number.isFinite(n) && n >= 1 ? n : 7;
}

export function inactivityTimeoutMs(): number {
    return diasDeInatividade() * DIA_MS;
}

/** Instante antes do qual uma sessão sem uso é considerada abandonada. */
export function limiteDeInatividade(now: Date = new Date()): Date {
    return new Date(now.getTime() - inactivityTimeoutMs());
}

/** Sessões ativas: não revogadas, não expiradas, usadas (ou criadas) dentro da janela. */
export function whereSessaoAtiva(extra: Prisma.SessaoWhereInput = {}): Prisma.SessaoWhereInput {
    const now = new Date();
    const corte = limiteDeInatividade(now);
    return {
        ...extra,
        revoked: false,
        expires_at: { gt: now },
        OR: [
            { last_used_at: { gt: corte } },
            { last_used_at: null, created_at: { gt: corte } },
        ],
    };
}

/** Sessões abandonadas: ainda válidas no papel, mas sem uso além da janela. */
export function whereSessaoOciosa(now: Date = new Date()): Prisma.SessaoWhereInput {
    const corte = limiteDeInatividade(now);
    return {
        revoked: false,
        expires_at: { gt: now },
        OR: [
            { last_used_at: { lte: corte } },
            { last_used_at: null, created_at: { lte: corte } },
        ],
    };
}
