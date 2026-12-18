import { OAuth2Client } from 'google-auth-library';
import { UsuarioSuspensaoService } from '../user/usuarioSuspensaoService';
import { prisma } from '../../prismaClient';
import { UnauthorizedError, ValidationError } from '../../middleware/errorHandler';

/**
 * Entrar com Google (2026-09-04).
 *
 * O front recebe do Google Identity Services um ID token (credential); aqui
 * ele é verificado contra o GOOGLE_CLIENT_ID e vira uma conta nossa:
 *  - conta existente com o MESMO e-mail (e o Google dizendo que o e-mail é
 *    verificado) → entra nela. Sem isso um e-mail parecido sequestraria a
 *    conta; e-mail não verificado do lado do Google nunca serve.
 *  - conta inexistente → cria, já com e-mail validado (o Google provou a
 *    posse) e sem senha (a pessoa pode criar uma depois em Segurança).
 *  - conta cadastrada por senha mas nunca verificada → o Google prova a posse
 *    do e-mail: marca como validada e entra.
 * A sessão, o vínculo com o aparelho, o limitador e o 2FA são os mesmos do
 * login por senha (UserService.loginComProvedor).
 */
export interface IdentidadeGoogle {
    sub: string;
    email: string;
    email_verified: boolean;
    nome: string | null;
}

let client: OAuth2Client | null = null;

export class GoogleAuthService {
    static clientId(): string | null {
        const id = (process.env.GOOGLE_CLIENT_ID ?? '').trim();
        return id || null;
    }

    static configurado(): boolean {
        return this.clientId() !== null;
    }

    /** Verifica o ID token com a biblioteca oficial (assinatura, expiração, audience). */
    static async verificar(credential: unknown): Promise<IdentidadeGoogle> {
        const clientId = this.clientId();
        if (!clientId) throw new ValidationError('Login com Google não está configurado neste servidor');
        if (typeof credential !== 'string' || !credential.trim()) throw new ValidationError('Credencial do Google ausente');
        client ??= new OAuth2Client(clientId);
        let payload;
        try {
            const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
            payload = ticket.getPayload();
        } catch {
            throw new UnauthorizedError('Não foi possível confirmar o login com o Google. Tente de novo.');
        }
        if (!payload?.email || !payload.sub) throw new UnauthorizedError('O Google não informou um e-mail para esta conta');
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
    static async encontrarOuCriarUsuario(id: IdentidadeGoogle): Promise<{ usuarioId: string; criado: boolean }> {
        if (!id.email_verified) {
            throw new UnauthorizedError('O e-mail desta conta Google não é verificado. Confirme o e-mail no Google ou cadastre-se com senha.');
        }
        const existente = await prisma.usuario.findUnique({
            where: { email: id.email },
            select: { id: true, deleted_at: true, banned: true, email_validado: true },
        });
        if (existente) {
            if (existente.deleted_at) throw new UnauthorizedError('Conta desativada ou deletada.');
            if (existente.banned) throw new UnauthorizedError(await UsuarioSuspensaoService.mensagemParaQuemTentaEntrar(existente.id));
            if (!existente.email_validado) {
                // Cadastro por senha que nunca confirmou o e-mail: o Google
                // acabou de provar a posse — vale como verificação. Mas a
                // senha gravada nesse cadastro NÃO foi provada por ninguém:
                // qualquer pessoa pode ter cadastrado este e-mail com a
                // própria senha e ficado esperando. Então ela é descartada
                // (e qualquer sessão, por garantia) antes de validar; a dona
                // cria uma senha depois, em Segurança, se quiser.
                await prisma.$transaction([
                    prisma.usuarioPassword.deleteMany({ where: { usuario_id: existente.id } }),
                    prisma.sessao.updateMany({
                        where: { usuario_id: existente.id, revoked: false },
                        data: { revoked: true, revoked_at: new Date(), revoked_reason: 'email_validado_por_provedor' },
                    }),
                    prisma.usuario.update({ where: { id: existente.id }, data: { email_validado: true } }),
                ]);
                console.log(`[GoogleAuth] E-mail validado via Google (senhas não verificadas descartadas): ${existente.id}`);
            }
            return { usuarioId: existente.id, criado: false };
        }
        const novo = await prisma.$transaction(async (tx) => {
            const u = await tx.usuario.create({
                data: { email: id.email, email_validado: true },
                select: { id: true },
            });
            if (id.nome) await tx.usuarioNome.create({ data: { usuario_id: u.id, nome: id.nome } });
            return u;
        });
        console.log(`[GoogleAuth] Conta criada via Google: ${novo.id}`);
        return { usuarioId: novo.id, criado: true };
    }
}
