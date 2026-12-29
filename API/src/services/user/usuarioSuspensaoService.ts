import { prisma } from '../../prismaClient';

/**
 * Leitura da marca antiga `usuario.banned`.
 *
 * Desde D178 (2026-12-27) nada mais a grava: a suspensão pela moderação saiu.
 * Quem não deve mais vender perde a autorização de venda; quem aplica golpe é
 * bloqueado para sempre na Segurança (auth/bloqueioPermanente.ts). A marca
 * continua valendo se existir num banco antigo.
 */
export class UsuarioSuspensaoService {
    /**
     * O que a pessoa SUSPENSA lê quando tenta entrar (2026-12-14). Antes ela
     * só via "fale com o suporte": o motivo ficava no aviso guardado dentro
     * da conta, onde ela não entra mais. Só é mostrado depois da senha certa
     * (ou do Google), então não revela nada a quem só sabe o e-mail.
     * A primeira linha é o título; as demais, o corpo.
     */
    static async mensagemParaQuemTentaEntrar(usuarioId: string): Promise<string> {
        const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { banned_motivo: true, banned_at: true } });
        const linhas = ['Conta suspensa pela moderação.'];
        if (u?.banned_at) linhas.push(`Suspensa em ${u.banned_at.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.`);
        if (u?.banned_motivo?.trim()) linhas.push(`Motivo: ${u.banned_motivo.trim()}`);
        linhas.push('A suspensão pode ser revertida. Para responder, use o contato indicado nos Termos de Uso (item 17).');
        return linhas.join('\n');
    }

    /** A conta está suspensa pela moderação? (link direto do anúncio e compra) */
    static async estaSuspenso(usuarioId: string | null | undefined): Promise<boolean> {
        if (!usuarioId) return false;
        const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { banned: true } });
        return u?.banned === true;
    }

    /**
     * Ids de vendedores fora da vitrine: suspensos e quem pediu a exclusão da
     * conta (carência de 30 dias, D57 — os anúncios somem na hora do pedido).
     */
    static async bannedSellerIds(): Promise<string[]> {
        const rows = await prisma.usuario.findMany({
            where: { OR: [{ banned: true }, { exclusao_solicitada_em: { not: null } }] },
            select: { id: true },
        });
        return rows.map((r) => r.id);
    }
}
