"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailAvisoService = exports.CATEGORIAS_EMAIL = void 0;
const crypto_1 = __importDefault(require("crypto"));
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const emailService_1 = require("./emailService");
/**
 * D53 — avisos do app por E-MAIL, por categoria, com descadastro.
 *
 * Ligado por padrão (base legal: execução dos termos — o aviso é parte do
 * serviço que a pessoa aceitou ao entrar num grupo vendedor), e cada e-mail
 * traz um link assinado que grava o descadastro daquela categoria. Religar
 * é pela conta (PUT /auth/avisos/email/:categoria). Só a categoria
 * 'repasses' existe hoje; a lista abaixo é a fonte de verdade.
 *
 * O token do descadastro é HMAC(usuario.categoria) com o mesmo segredo da
 * verificação de e-mail — sem validade: o link de um e-mail antigo continua
 * funcionando, que é o que a pessoa espera de "parar de receber".
 */
exports.CATEGORIAS_EMAIL = {
    repasses: { rotulo: 'repasses do grupo' },
};
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
function segredo() {
    return process.env.EMAIL_VERIFY_SECRET || null;
}
function assinar(usuarioId, categoria) {
    const s = segredo();
    if (!s)
        return null;
    return b64url(crypto_1.default.createHmac('sha256', s).update(`optout:${usuarioId}:${categoria}`).digest());
}
class EmailAvisoService {
    static categoriaValida(categoria) {
        return Object.prototype.hasOwnProperty.call(exports.CATEGORIAS_EMAIL, categoria);
    }
    /** Token do link "parar de receber" (null sem segredo configurado → o e-mail sai sem link e, por isso, NÃO sai). */
    static tokenDescadastro(usuarioId, categoria) {
        const sig = assinar(usuarioId, categoria);
        return sig ? `${usuarioId}.${categoria}.${sig}` : null;
    }
    /** Valida o token e grava o descadastro. Devolve a categoria. */
    static async descadastrarPorToken(token) {
        const partes = String(token ?? '').split('.');
        if (partes.length !== 3)
            throw new errorHandler_1.ValidationError('Link de descadastro inválido');
        const [usuarioId, categoria, sig] = partes;
        if (!this.categoriaValida(categoria))
            throw new errorHandler_1.ValidationError('Categoria de aviso desconhecida');
        const esperado = assinar(usuarioId, categoria);
        if (!esperado || esperado.length !== sig.length || !crypto_1.default.timingSafeEqual(Buffer.from(esperado), Buffer.from(sig))) {
            throw new errorHandler_1.ValidationError('Link de descadastro inválido');
        }
        await this.definir(usuarioId, categoria, false);
        return { categoria };
    }
    /** Liga/desliga o e-mail de uma categoria para a conta. */
    static async definir(usuarioId, categoria, ativo) {
        if (!this.categoriaValida(categoria))
            throw new errorHandler_1.ValidationError('Categoria de aviso desconhecida');
        if (ativo) {
            await prismaClient_1.prisma.usuarioEmailOptOut.deleteMany({ where: { usuario_id: usuarioId, categoria } });
        }
        else {
            await prismaClient_1.prisma.usuarioEmailOptOut.upsert({
                where: { usuario_id_categoria: { usuario_id: usuarioId, categoria } },
                create: { usuario_id: usuarioId, categoria },
                update: {},
            });
        }
    }
    /** Estado por categoria para a tela da conta. */
    static async estado(usuarioId) {
        const desligadas = new Set((await prismaClient_1.prisma.usuarioEmailOptOut.findMany({ where: { usuario_id: usuarioId }, select: { categoria: true } })).map((r) => r.categoria));
        return Object.entries(exports.CATEGORIAS_EMAIL).map(([categoria, c]) => ({ categoria, rotulo: c.rotulo, ativo: !desligadas.has(categoria) }));
    }
    /**
     * Manda o aviso por e-mail se a pessoa não se descadastrou da categoria.
     * Best-effort: quem chama engole a falha. Sem segredo para assinar o
     * descadastro, não manda — e-mail automático sem "parar de receber" é
     * exatamente o que não se quer.
     */
    static async enviar(usuarioId, aviso) {
        if (!this.categoriaValida(aviso.categoria))
            return false;
        const token = this.tokenDescadastro(usuarioId, aviso.categoria);
        if (!token)
            return false;
        const [u, optOut] = await Promise.all([
            prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { email: true, email_validado: true } }),
            prismaClient_1.prisma.usuarioEmailOptOut.findUnique({ where: { usuario_id_categoria: { usuario_id: usuarioId, categoria: aviso.categoria } }, select: { usuario_id: true } }),
        ]);
        if (!u?.email || optOut)
            return false;
        const base = (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');
        await (0, emailService_1.sendAvisoEmail)(u.email, {
            titulo: aviso.titulo,
            corpo: aviso.corpo,
            url: aviso.url ? `${base}${aviso.url}` : null,
            descadastroUrl: `${base}/avisos/descadastrar?token=${encodeURIComponent(token)}`,
            categoriaRotulo: exports.CATEGORIAS_EMAIL[aviso.categoria].rotulo,
        });
        return true;
    }
}
exports.EmailAvisoService = EmailAvisoService;
//# sourceMappingURL=emailAvisoService.js.map