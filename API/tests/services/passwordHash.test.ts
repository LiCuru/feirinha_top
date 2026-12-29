import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import * as bcrypt from 'bcrypt';
import { prisma } from '../../src/prismaClient';
import { PasswordService } from '../../src/services/auth/passwordService';
import { UserService } from '../../src/services/user/userService';

/**
 * Senhas (2026-09-10): Argon2id + pepper do ambiente (a2p$), Argon2id sem
 * pepper (a2$) e bcrypt legado ($2b$) — todos verificam; o legado é
 * re-hasheado em lugar no primeiro login válido.
 */
const PEPPER = 'pepper-de-teste-nao-usar-em-producao';

describe('PasswordService — hash, pepper e migração', () => {
    const envAntes = process.env.PASSWORD_PEPPER;
    afterAll(() => { if (envAntes === undefined) delete process.env.PASSWORD_PEPPER; else process.env.PASSWORD_PEPPER = envAntes; });

    it('com pepper: grava a2p$ (Argon2id sobre HMAC) e verifica; sem o pepper no ambiente, não verifica e não lança', async () => {
        process.env.PASSWORD_PEPPER = PEPPER;
        const h = await PasswordService.hashPassword('Senha-Forte-123');
        expect(h.startsWith('a2p$$argon2id$')).toBe(true);
        expect(h.length).toBeLessThanOrEqual(128);
        expect(await PasswordService.verifyPassword('Senha-Forte-123', h)).toBe(true);
        expect(await PasswordService.verifyPassword('senha-forte-123', h)).toBe(false);
        expect(PasswordService.hashAtualizado(h)).toBe(true);
        // Pepper diferente = outra senha efetiva.
        process.env.PASSWORD_PEPPER = 'outro';
        expect(await PasswordService.verifyPassword('Senha-Forte-123', h)).toBe(false);
        delete process.env.PASSWORD_PEPPER;
        expect(await PasswordService.verifyPassword('Senha-Forte-123', h)).toBe(false);
    });

    it('sem pepper: grava a2$ e verifica; senha longa (> 72 bytes) não é truncada', async () => {
        delete process.env.PASSWORD_PEPPER;
        const longa = 'x'.repeat(80) + 'A';
        const h = await PasswordService.hashPassword(longa);
        expect(h.startsWith('a2$$argon2id$')).toBe(true);
        expect(await PasswordService.verifyPassword(longa, h)).toBe(true);
        expect(await PasswordService.verifyPassword('x'.repeat(80) + 'B', h)).toBe(false);
        expect(PasswordService.hashAtualizado(h)).toBe(true);
        process.env.PASSWORD_PEPPER = PEPPER;
        // Com pepper configurado, a2$ passa a ser "desatualizado" (vira a2p$ no próximo login).
        expect(PasswordService.hashAtualizado(h)).toBe(false);
        expect(await PasswordService.verifyPassword(longa, h)).toBe(true);
    });

    it('bcrypt legado verifica e é migrado em lugar no login válido, sem linha nova no histórico', async () => {
        process.env.PASSWORD_PEPPER = PEPPER;
        const email = `test-pwdhash-${Date.now()}@example.com`;
        const u = await prisma.usuario.create({ data: { email, email_validado: true } });
        try {
            const legado = await bcrypt.hash('Antiga-123', 10);
            const row = await prisma.usuarioPassword.create({ data: { usuario_id: u.id, senha_hash: legado, created_by: u.id } });
            expect(await PasswordService.verifyPassword('Antiga-123', legado)).toBe(true);
            expect(PasswordService.hashAtualizado(legado)).toBe(false);

            expect(await PasswordService.verifyCredentials(email, 'errada')).toBeNull();
            expect(await prisma.usuarioPassword.findUnique({ where: { id: row.id } }).then((r) => r!.senha_hash)).toBe(legado);

            const ok = await PasswordService.verifyCredentials(email, 'Antiga-123');
            expect(ok?.id).toBe(u.id);
            const depois = await prisma.usuarioPassword.findUnique({ where: { id: row.id } });
            expect(depois!.senha_hash.startsWith('a2p$')).toBe(true);
            expect(await prisma.usuarioPassword.count({ where: { usuario_id: u.id } })).toBe(1);
            // Segundo login: já atualizado, nada muda; e a senha continua valendo.
            expect((await PasswordService.verifyCredentials(email, 'Antiga-123'))?.id).toBe(u.id);
            expect((await prisma.usuarioPassword.findUnique({ where: { id: row.id } }))!.senha_hash).toBe(depois!.senha_hash);
            // Reuso: a senha antiga (agora em a2p$) ainda é reconhecida no histórico.
            expect(await PasswordService.isPasswordReused(u.id, 'Antiga-123')).toBe(true);
            expect(await PasswordService.isPasswordReused(u.id, 'Nova-456')).toBe(false);
        } finally {
            await prisma.usuarioPassword.deleteMany({ where: { usuario_id: u.id } });
            await prisma.usuario.delete({ where: { id: u.id } });
        }
    });

    // 2026-12-26: a conversão só acontecia em verifyCredentials, que o login
    // de verdade (UserService.login) não usa. Quem só entrava ficava em bcrypt.
    it('o login de verdade converte o bcrypt legado; senha errada não converte', async () => {
        process.env.PASSWORD_PEPPER = PEPPER;
        const email = `test-pwdlogin-${Date.now()}@example.com`;
        const u = await prisma.usuario.create({ data: { email, email_validado: true } });
        try {
            const legado = await bcrypt.hash('Antiga-123', 10);
            const row = await prisma.usuarioPassword.create({ data: { usuario_id: u.id, senha_hash: legado, created_by: u.id } });
            const hash = async () => (await prisma.usuarioPassword.findUnique({ where: { id: row.id } }))!.senha_hash;

            await UserService.login(email, 'errada').catch(() => undefined);
            expect(await hash()).toBe(legado);

            // O que vem depois da senha (aceite de termos, 2FA) pode barrar a
            // entrada no teste; a conversão acontece antes disso.
            await UserService.login(email, 'Antiga-123').catch(() => undefined);
            expect((await hash()).startsWith('a2p$')).toBe(true);
            expect(await prisma.usuarioPassword.count({ where: { usuario_id: u.id } })).toBe(1);
            expect(await PasswordService.verifyPassword('Antiga-123', await hash())).toBe(true);
        } finally {
            await prisma.sessao.deleteMany({ where: { usuario_id: u.id } }).catch(() => undefined);
            await prisma.loginAttempt.deleteMany({ where: { usuario_id: u.id } }).catch(() => undefined);
            await prisma.usuarioPassword.deleteMany({ where: { usuario_id: u.id } });
            await prisma.usuario.delete({ where: { id: u.id } }).catch(() => undefined);
        }
    });
});
