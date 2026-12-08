/**
 * O endereço público desta instalação, lido de FRONTEND_BASE_URL (2026-12-07).
 *
 * Existe para que nenhum domínio fique escrito no código: quem instala a
 * própria feirinha tem o endereço dela nos padrões (remetente de e-mail,
 * contato dos avisos push, identificação em chamadas a serviços de fora), e
 * não o de outra pessoa.
 */

/** A origem do site (https://exemplo.org), sem barra no fim; null quando não configurada. */
export function origemDoSite(): string | null {
    try {
        const u = new URL((process.env.FRONTEND_BASE_URL || '').trim());
        return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : null;
    } catch {
        return null;
    }
}

/** Só o nome do host (exemplo.org); null quando não configurado. */
export function hostDoSite(): string | null {
    const origem = origemDoSite();
    return origem ? new URL(origem).hostname : null;
}
