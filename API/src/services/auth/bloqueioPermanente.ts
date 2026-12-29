/**
 * Bloqueio PERMANENTE de uma conta: o botão "Bloquear ∞" da Segurança grava um
 * bloqueio de 100 anos. É o banimento da plataforma (D178, 2026-12-27): a
 * pessoa sai de todos os aparelhos, não entra mais e perde a autorização de
 * venda. Os bloqueios curtos (senha errada, minutos) não contam aqui.
 */
export function BLOQUEIO_PERMANENTE() {
    const limite = new Date();
    limite.setFullYear(limite.getFullYear() + 50);
    return { locked_until: { gt: limite } };
}
