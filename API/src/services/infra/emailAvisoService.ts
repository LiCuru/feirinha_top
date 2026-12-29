import crypto from 'crypto';
import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { sendAvisoEmail, sendPedidoPostadoEmail } from './emailService';
import type { DadosEmailPostagem } from '../marketplace/compraEmailPostagem';

/**
 * D53 — avisos do app por E-MAIL, por categoria, com descadastro.
 *
 * Ligado por padrão (base legal: execução dos termos — o aviso é parte do
 * serviço que a pessoa aceitou ao entrar num grupo vendedor), e cada e-mail
 * traz um link assinado que grava o descadastro daquela categoria. Religar
 * é pela conta (PUT /auth/avisos/email/:categoria). As categorias são
 * 'repasses' e, desde 2026-12-11, 'identidade'; a lista abaixo é a fonte
 * de verdade.
 *
 * O token do descadastro é HMAC(usuario.categoria) com o mesmo segredo da
 * verificação de e-mail — sem validade: o link de um e-mail antigo continua
 * funcionando, que é o que a pessoa espera de "parar de receber".
 */
export const CATEGORIAS_EMAIL: Record<string, { rotulo: string; porque?: string }> = {
    repasses: { rotulo: 'repasses do grupo' },
    // 2026-12-11 (D125): o resultado da conferência do documento. Quem se
    // cadastra como entregador fecha o site e espera; o e-mail é o aviso que
    // chega mesmo sem o aplicativo instalado.
    identidade: { rotulo: 'conferência do documento de identidade' },
    // 2026-12-20: o pedido foi postado — dados do pedido, código e link de
    // rastreio para quem comprou.
    postagem: { rotulo: 'postagem dos seus pedidos' },
    // D178 (2026-12-27): entregas há 7 dias sem a nota exigida, para quem modera.
    notas_atrasadas: { rotulo: 'notas fiscais atrasadas', porque: 'cuida da moderação' },
};

const b64url = (buf: Buffer) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

function segredo(): string | null {
    return process.env.EMAIL_VERIFY_SECRET || null;
}

function assinar(usuarioId: string, categoria: string): string | null {
    const s = segredo();
    if (!s) return null;
    return b64url(crypto.createHmac('sha256', s).update(`optout:${usuarioId}:${categoria}`).digest());
}

export class EmailAvisoService {
    static categoriaValida(categoria: string): boolean {
        return Object.prototype.hasOwnProperty.call(CATEGORIAS_EMAIL, categoria);
    }

    /** Token do link "parar de receber" (null sem segredo configurado → o e-mail sai sem link e, por isso, NÃO sai). */
    static tokenDescadastro(usuarioId: string, categoria: string): string | null {
        const sig = assinar(usuarioId, categoria);
        return sig ? `${usuarioId}.${categoria}.${sig}` : null;
    }

    /** Valida o token e grava o descadastro. Devolve a categoria. */
    static async descadastrarPorToken(token: string): Promise<{ categoria: string }> {
        const partes = String(token ?? '').split('.');
        if (partes.length !== 3) throw new ValidationError('Link de descadastro inválido');
        const [usuarioId, categoria, sig] = partes;
        if (!this.categoriaValida(categoria)) throw new ValidationError('Categoria de aviso desconhecida');
        const esperado = assinar(usuarioId, categoria);
        if (!esperado || esperado.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(sig))) {
            throw new ValidationError('Link de descadastro inválido');
        }
        await this.definir(usuarioId, categoria, false);
        return { categoria };
    }

    /** Liga/desliga o e-mail de uma categoria para a conta. */
    static async definir(usuarioId: string, categoria: string, ativo: boolean): Promise<void> {
        if (!this.categoriaValida(categoria)) throw new ValidationError('Categoria de aviso desconhecida');
        if (ativo) {
            await prisma.usuarioEmailOptOut.deleteMany({ where: { usuario_id: usuarioId, categoria } });
        } else {
            await prisma.usuarioEmailOptOut.upsert({
                where: { usuario_id_categoria: { usuario_id: usuarioId, categoria } },
                create: { usuario_id: usuarioId, categoria },
                update: {},
            });
        }
    }

    /** Estado por categoria para a tela da conta. */
    static async estado(usuarioId: string): Promise<Array<{ categoria: string; rotulo: string; ativo: boolean }>> {
        const desligadas = new Set((await prisma.usuarioEmailOptOut.findMany({ where: { usuario_id: usuarioId }, select: { categoria: true } })).map((r) => r.categoria));
        return Object.entries(CATEGORIAS_EMAIL).map(([categoria, c]) => ({ categoria, rotulo: c.rotulo, ativo: !desligadas.has(categoria) }));
    }

    /**
     * Manda o aviso por e-mail se a pessoa não se descadastrou da categoria.
     * Best-effort: quem chama engole a falha. Sem segredo para assinar o
     * descadastro, não manda — e-mail automático sem "parar de receber" é
     * exatamente o que não se quer.
     */
    static async enviar(usuarioId: string, aviso: { categoria: string; titulo: string; corpo: string | null; url: string | null }): Promise<boolean> {
        if (!this.categoriaValida(aviso.categoria)) return false;
        const token = this.tokenDescadastro(usuarioId, aviso.categoria);
        if (!token) return false;
        const [u, optOut] = await Promise.all([
            prisma.usuario.findUnique({ where: { id: usuarioId }, select: { email: true, email_validado: true } }),
            prisma.usuarioEmailOptOut.findUnique({ where: { usuario_id_categoria: { usuario_id: usuarioId, categoria: aviso.categoria } }, select: { usuario_id: true } }),
        ]);
        if (!u?.email || optOut) return false;
        const base = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
        await sendAvisoEmail(u.email, {
            titulo: aviso.titulo,
            corpo: aviso.corpo,
            url: aviso.url ? `${base}${aviso.url}` : null,
            descadastroUrl: `${base}/avisos/descadastrar?token=${encodeURIComponent(token)}`,
            categoriaRotulo: CATEGORIAS_EMAIL[aviso.categoria].rotulo,
            porque: CATEGORIAS_EMAIL[aviso.categoria].porque,
        });
        return true;
    }

    /**
     * E-mail da postagem de um pedido (categoria 'postagem'), com a mesma
     * regra do `enviar`: respeita o descadastro e não sai sem o link de
     * "parar de receber".
     */
    static async enviarPedidoPostado(usuarioId: string, dados: DadosEmailPostagem): Promise<boolean> {
        const categoria = 'postagem';
        const token = this.tokenDescadastro(usuarioId, categoria);
        if (!token) return false;
        const [u, optOut] = await Promise.all([
            prisma.usuario.findUnique({ where: { id: usuarioId }, select: { email: true } }),
            prisma.usuarioEmailOptOut.findUnique({ where: { usuario_id_categoria: { usuario_id: usuarioId, categoria } }, select: { usuario_id: true } }),
        ]);
        if (!u?.email || optOut) return false;
        const base = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
        await sendPedidoPostadoEmail(u.email, {
            ...dados,
            url: `${base}${dados.url}`,
            descadastroUrl: `${base}/avisos/descadastrar?token=${encodeURIComponent(token)}`,
        });
        return true;
    }
}
