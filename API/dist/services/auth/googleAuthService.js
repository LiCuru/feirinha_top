"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleAuthService = void 0;
const google_auth_library_1 = require("google-auth-library");
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
let client = null;
class GoogleAuthService {
    static clientId() {
        const id = (process.env.GOOGLE_CLIENT_ID ?? '').trim();
        return id || null;
    }
    static configurado() {
        return this.clientId() !== null;
    }
    /** Verifica o ID token com a biblioteca oficial (assinatura, expiração, audience). */
    static async verificar(credential) {
        const clientId = this.clientId();
        if (!clientId)
            throw new errorHandler_1.ValidationError('Login com Google não está configurado neste servidor');
        if (typeof credential !== 'string' || !credential.trim())
            throw new errorHandler_1.ValidationError('Credencial do Google ausente');
        client ?? (client = new google_auth_library_1.OAuth2Client(clientId));
        let payload;
        try {
            const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
            payload = ticket.getPayload();
        }
        catch {
            throw new errorHandler_1.UnauthorizedError('Não foi possível confirmar o login com o Google. Tente de novo.');
        }
        if (!payload?.email || !payload.sub)
            throw new errorHandler_1.UnauthorizedError('O Google não informou um e-mail para esta conta');
        return {
            sub: payload.sub,
            email: payload.email.trim().toLowerCase(),
            email_verified: payload.email_verified === true,
            nome: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 255) : null,
        };
    }
    /**
     * Resolve a identidade do Google numa conta nossa (existente ou nova).
     * Devolve o id do usuário e se a conta acabou de ser criada.
     */
    static async encontrarOuCriarUsuario(id) {
        if (!id.email_verified) {
            throw new errorHandler_1.UnauthorizedError('O e-mail desta conta Google não é verificado. Confirme o e-mail no Google ou cadastre-se com senha.');
        }
        const existente = await prismaClient_1.prisma.usuario.findUnique({
            where: { email: id.email },
            select: { id: true, deleted_at: true, banned: true, email_validado: true },
        });
        if (existente) {
            if (existente.deleted_at)
                throw new errorHandler_1.UnauthorizedError('Conta desativada ou deletada.');
            if (existente.banned)
                throw new errorHandler_1.UnauthorizedError('Conta bloqueada.');
            if (!existente.email_validado) {
                // Cadastro por senha que nunca confirmou o e-mail: o Google
                // acabou de provar a posse — vale como verificação. Mas a
                // senha gravada nesse cadastro NÃO foi provada por ninguém:
                // qualquer pessoa pode ter cadastrado este e-mail com a
                // própria senha e ficado esperando. Então ela é descartada
                // (e qualquer sessão, por garantia) antes de validar; a dona
                // cria uma senha depois, em Segurança, se quiser.
                await prismaClient_1.prisma.$transaction([
                    prismaClient_1.prisma.usuarioPassword.deleteMany({ where: { usuario_id: existente.id } }),
                    prismaClient_1.prisma.sessao.updateMany({
                        where: { usuario_id: existente.id, revoked: false },
                        data: { revoked: true, revoked_at: new Date(), revoked_reason: 'email_validado_por_provedor' },
                    }),
                    prismaClient_1.prisma.usuario.update({ where: { id: existente.id }, data: { email_validado: true } }),
                ]);
                console.log(`[GoogleAuth] E-mail validado via Google (senhas não verificadas descartadas): ${existente.id}`);
            }
            return { usuarioId: existente.id, criado: false };
        }
        const novo = await prismaClient_1.prisma.$transaction(async (tx) => {
            const u = await tx.usuario.create({
                data: { email: id.email, email_validado: true },
                select: { id: true },
            });
            if (id.nome)
                await tx.usuarioNome.create({ data: { usuario_id: u.id, nome: id.nome } });
            return u;
        });
        console.log(`[GoogleAuth] Conta criada via Google: ${novo.id}`);
        return { usuarioId: novo.id, criado: true };
    }
}
exports.GoogleAuthService = GoogleAuthService;
//# sourceMappingURL=googleAuthService.js.map