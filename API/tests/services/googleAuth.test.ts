import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';

// O verificador do Google é mockado: aqui o assunto é o que fazemos com a
// identidade (achar/criar/validar a conta) e o login sem senha que segue o
// mesmo caminho do login normal. A assinatura do token é problema da lib.
const mockVerifyIdToken = jest.fn<(...args: any[]) => Promise<any>>();
// Classe de verdade (não jest.fn): o jest.config reseta implementações de
// mocks antes de cada teste, o que apagaria um mockImplementation aqui.
jest.mock('google-auth-library', () => ({
    OAuth2Client: class { verifyIdToken(...args: unknown[]) { return mockVerifyIdToken(...args); } },
}));

import { prisma } from '../../src/prismaClient';
import { GoogleAuthService } from '../../src/services/auth/googleAuthService';
import { UserService } from '../../src/services/user/userService';
import { createUserWithPassword } from '../helpers/testHelpers';

const EMAIL = (l: string) => `test-google-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const DEVICE = { userAgent: 'jest-google', ip: '127.0.0.1' };
const ids: string[] = [];

function tokenDe(payload: Record<string, unknown>) {
    mockVerifyIdToken.mockResolvedValueOnce({ getPayload: () => payload });
    return 'eyJ.' + randomUUID() + '.tok';
}

beforeAll(() => { process.env.GOOGLE_CLIENT_ID = 'client-de-teste.apps.googleusercontent.com'; });
afterAll(async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('GoogleAuthService — entrar com Google', () => {
    it('sem GOOGLE_CLIENT_ID recusa; token inválido recusa; sem e-mail recusa', async () => {
        const antes = process.env.GOOGLE_CLIENT_ID;
        delete process.env.GOOGLE_CLIENT_ID;
        await expect(GoogleAuthService.verificar('x'.repeat(30))).rejects.toThrow(/não está configurado/);
        process.env.GOOGLE_CLIENT_ID = antes;
        mockVerifyIdToken.mockRejectedValueOnce(new Error('bad token'));
        await expect(GoogleAuthService.verificar('x'.repeat(30))).rejects.toThrow(/confirmar o login/);
        mockVerifyIdToken.mockResolvedValueOnce({ getPayload: () => ({ sub: '1' }) });
        await expect(GoogleAuthService.verificar('x'.repeat(30))).rejects.toThrow(/não informou um e-mail/);
    });

    it('cria a conta com e-mail já validado, nome do Google e sem senha; depois entra nela', async () => {
        const email = EMAIL('nova');
        const id = await GoogleAuthService.verificar(tokenDe({ sub: 'g-1', email: email.toUpperCase(), email_verified: true, name: '  Dona Cida  ' }));
        expect(id).toEqual({ sub: 'g-1', email, email_verified: true, nome: 'Dona Cida' });
        const r1 = await GoogleAuthService.encontrarOuCriarUsuario(id);
        ids.push(r1.usuarioId);
        expect(r1.criado).toBe(true);
        const u = await prisma.usuario.findUnique({ where: { id: r1.usuarioId }, select: { email: true, email_validado: true, usuario_nomes: { select: { nome: true } } } });
        expect(u?.email).toBe(email);
        expect(u?.email_validado).toBe(true);
        expect(u?.usuario_nomes[0]?.nome).toBe('Dona Cida');
        expect(await prisma.usuarioPassword.count({ where: { usuario_id: r1.usuarioId } })).toBe(0);
        // Segunda vez: mesma conta, não criada de novo.
        const r2 = await GoogleAuthService.encontrarOuCriarUsuario(id);
        expect(r2).toEqual({ usuarioId: r1.usuarioId, criado: false });
        // Login sem senha cria sessão pelo mesmo caminho (sem 2FA → sessionToken).
        const login: any = await UserService.loginComProvedor(r1.usuarioId, DEVICE);
        expect(login.sessionToken).toBeTruthy();
        expect(login.requiresTwoFactor).toBe(false);
        expect(login.requiresPasswordChange).toBe(false);
        expect(login.user.email).toBe(email);
    });

    it('e-mail não verificado no Google não entra em conta nenhuma', async () => {
        const email = EMAIL('naoverif');
        const user = await createUserWithPassword({ email, senha: 'Senha123!', email_validado: true });
        ids.push(user.id);
        await expect(GoogleAuthService.encontrarOuCriarUsuario({ sub: 'g-2', email, email_verified: false, nome: null }))
            .rejects.toThrow(/não é verificado/);
    });

    it('conta por senha nunca verificada: o Google prova a posse e valida o e-mail', async () => {
        const email = EMAIL('pendente');
        const user = await createUserWithPassword({ email, senha: 'Senha123!', email_validado: false });
        ids.push(user.id);
        const r = await GoogleAuthService.encontrarOuCriarUsuario({ sub: 'g-3', email, email_verified: true, nome: 'X' });
        expect(r).toEqual({ usuarioId: user.id, criado: false });
        expect((await prisma.usuario.findUnique({ where: { id: user.id }, select: { email_validado: true } }))?.email_validado).toBe(true);
    });

    it('conta apagada ou banida não entra pelo Google', async () => {
        const email = EMAIL('apagada');
        const user = await createUserWithPassword({ email, senha: 'Senha123!', email_validado: true });
        ids.push(user.id);
        await prisma.usuario.update({ where: { id: user.id }, data: { deleted_at: new Date() } });
        await expect(GoogleAuthService.encontrarOuCriarUsuario({ sub: 'g-4', email, email_verified: true, nome: null }))
            .rejects.toThrow(/desativada/);
        await expect(UserService.loginComProvedor(user.id, DEVICE)).rejects.toThrow(/desativada/);
        const banido = await createUserWithPassword({ email: EMAIL('banida'), senha: 'Senha123!', email_validado: true, banned: true });
        ids.push(banido.id);
        await expect(GoogleAuthService.encontrarOuCriarUsuario({ sub: 'g-5', email: banido.email, email_verified: true, nome: null }))
            .rejects.toThrow(/Conta suspensa pela moderação/);
    });
});
