// tests/services/revisaoSeguranca2026-12-21b.test.ts — segunda leva de
// consertos da revisão de 2026-12-21 (o que tinha ficado aberto). Cada bloco
// leva o identificador do achado e testa o ABUSO.
import request from 'supertest';
import { randomUUID } from 'crypto';
import speakeasy from 'speakeasy';
import { describe, it, expect, afterAll } from '@jest/globals';
import { app } from '../test-app';
import { TestSetup } from '../setup';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { abrirSemente, cifrarSemente, cifrarSementesAntigas, conferirTotp, sementeEstaCifrada } from '../../src/utils/semente2fa';
import { problemasDeConfiguracao } from '../../src/utils/configGuard';

const SENHA = 'Senha123!';
const DEVICE_HEADER = JSON.stringify({ user_agent: 'Test Agent', device_type: 'test', screen_resolution: '1920x1080', screen_color_depth: 24, pixel_ratio: 1 });
export const auth = (token: string) => ({ Authorization: `Bearer ${token}`, 'x-device-info': DEVICE_HEADER });

export async function novaConta(tag: string) {
    return createUserWithPassword({ email: `revseg1221b-${tag}-${randomUUID()}@example.com`, senha: SENHA, email_validado: true });
}

afterAll(async () => { await TestSetup.clearDatabase(); });

describe('A02-1 — a semente do 2FA não fica em texto puro no banco', () => {
    const CHAVE = 'c1'.repeat(32);
    const antes = process.env.TWO_FACTOR_SECRET_KEY;
    afterAll(() => { if (antes === undefined) delete process.env.TWO_FACTOR_SECRET_KEY; else process.env.TWO_FACTOR_SECRET_KEY = antes; });

    it('com a chave: o que vai ao banco não contém a semente, e abre de volta; chave errada não abre', () => {
        process.env.TWO_FACTOR_SECRET_KEY = CHAVE;
        const semente = speakeasy.generateSecret({ length: 20 }).base32;
        const guardada = cifrarSemente(semente);
        expect(sementeEstaCifrada(guardada)).toBe(true);
        expect(guardada).not.toContain(semente);
        expect(guardada.length).toBeLessThanOrEqual(255);
        expect(abrirSemente(guardada)).toBe(semente);
        process.env.TWO_FACTOR_SECRET_KEY = 'd2'.repeat(32);
        expect(() => abrirSemente(guardada)).toThrow();
    });

    it('sementes antigas em claro são cifradas no boot e continuam valendo', async () => {
        process.env.TWO_FACTOR_SECRET_KEY = CHAVE;
        const u = await novaConta('semente');
        const semente = speakeasy.generateSecret({ length: 20 }).base32;
        await prisma.usuario.update({ where: { id: u.id }, data: { two_factor_secret: semente } });
        expect(await cifrarSementesAntigas()).toBeGreaterThanOrEqual(1);
        const depois = await prisma.usuario.findUnique({ where: { id: u.id }, select: { two_factor_secret: true } });
        expect(sementeEstaCifrada(depois!.two_factor_secret)).toBe(true);
        expect(depois!.two_factor_secret).not.toContain(semente);
        // Segunda rodada não toca em nada desta conta.
        await cifrarSementesAntigas();
        const denovo = await prisma.usuario.findUnique({ where: { id: u.id }, select: { two_factor_secret: true } });
        expect(denovo!.two_factor_secret).toBe(depois!.two_factor_secret);
        const codigo = speakeasy.totp({ secret: semente, encoding: 'base32' });
        expect(await conferirTotp(u.id, denovo!.two_factor_secret, codigo)).toBe(true);
    });

    it('produção não sobe sem a chave', () => {
        const SEG = (c: string) => c.repeat(40);
        const base = { NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'k', FRONTEND_BASE_URL: 'https://x.example', EMAIL_VERIFY_SECRET: SEG('s'), PASSWORD_PEPPER: SEG('p'), SESSION_TOKEN_PEPPER: SEG('t') } as NodeJS.ProcessEnv;
        expect(problemasDeConfiguracao(base).join()).toMatch(/TWO_FACTOR_SECRET_KEY/);
        expect(problemasDeConfiguracao({ ...base, TWO_FACTOR_SECRET_KEY: 'curta' }).join()).toMatch(/TWO_FACTOR_SECRET_KEY/);
        expect(problemasDeConfiguracao({ ...base, TWO_FACTOR_SECRET_KEY: 'ab'.repeat(32) })).toEqual([]);
    });
});

describe('A07-9 — o mesmo código do aplicativo não vale duas vezes', () => {
    it('o primeiro uso passa; o segundo, e dois simultâneos, não', async () => {
        const u = await novaConta('totp');
        const semente = speakeasy.generateSecret({ length: 20 }).base32;
        const guardada = cifrarSemente(semente);
        await prisma.usuario.update({ where: { id: u.id }, data: { two_factor_secret: guardada } });
        const codigo = speakeasy.totp({ secret: semente, encoding: 'base32' });
        expect(await conferirTotp(u.id, guardada, '000000')).toBe(false);
        expect(await conferirTotp(u.id, guardada, codigo)).toBe(true);
        expect(await conferirTotp(u.id, guardada, codigo)).toBe(false);

        const v = await novaConta('totp2');
        await prisma.usuario.update({ where: { id: v.id }, data: { two_factor_secret: guardada } });
        const juntos = await Promise.all([conferirTotp(v.id, guardada, codigo), conferirTotp(v.id, guardada, codigo), conferirTotp(v.id, guardada, codigo)]);
        expect(juntos.filter(Boolean)).toHaveLength(1);
    });
});

describe('A04-1 — trocar a chave Pix que já recebe pede a senha de novo', () => {
    const { UserProfileService } = require('../../src/services/user/userProfileService');
    const { GrupoService } = require('../../src/services/grupo/grupoService');
    const { esquecerErrosDeSenha } = require('../../src/services/security/confirmacaoDeSenha');

    it('pessoa: a primeira chave entra sem senha; trocar ou tirar, só com a senha certa', async () => {
        esquecerErrosDeSenha();
        const u = await novaConta('pix');
        await UserProfileService.updateRecebimento(u.id, { pix_key: 'primeira@example.com', pix_key_type: 'email' });
        await expect(UserProfileService.updateRecebimento(u.id, { pix_key: 'ladra@example.com', pix_key_type: 'email' }))
            .rejects.toMatchObject({ code: 'SENHA_EXIGIDA' });
        await expect(UserProfileService.updateRecebimento(u.id, { pix_key: null, senhaAtual: 'Errada123!' }))
            .rejects.toMatchObject({ code: 'SENHA_INCORRETA' });
        expect((await prisma.usuario.findUnique({ where: { id: u.id }, select: { pix_key: true } }))?.pix_key).toBe('primeira@example.com');
        // Regravar a mesma chave não é troca.
        await UserProfileService.updateRecebimento(u.id, { pix_key: 'primeira@example.com', pix_key_type: 'email' });
        await UserProfileService.updateRecebimento(u.id, { pix_key: 'nova@example.com', pix_key_type: 'email', senhaAtual: SENHA });
        expect((await prisma.usuario.findUnique({ where: { id: u.id }, select: { pix_key: true } }))?.pix_key).toBe('nova@example.com');
    });

    it('cinco senhas erradas travam a confirmação, mesmo com a certa depois', async () => {
        esquecerErrosDeSenha();
        const u = await novaConta('pixtrava');
        await UserProfileService.updateRecebimento(u.id, { pix_key: 'a@example.com', pix_key_type: 'email' });
        for (let i = 0; i < 5; i++) {
            await expect(UserProfileService.updateRecebimento(u.id, { pix_key: null, senhaAtual: `Errada${i}!` }))
                .rejects.toMatchObject({ code: 'SENHA_INCORRETA' });
        }
        await expect(UserProfileService.updateRecebimento(u.id, { pix_key: null, senhaAtual: SENHA }))
            .rejects.toMatchObject({ code: 'SENHA_BLOQUEADA' });
        esquecerErrosDeSenha();
    });

    it('grupo: a gestora que troca a chave confirma a própria senha', async () => {
        esquecerErrosDeSenha();
        const u = await novaConta('pixgrupo');
        const g = await GrupoService.create(u.id, { nome: `Grupo Pix ${randomUUID().slice(0, 8)}`, pix_key: 'grupo@example.com', pix_key_type: 'email' });
        const grupoId = g.id ?? g.grupo?.id;
        await expect(GrupoService.update(grupoId, u.id, { pix_key: null })).rejects.toMatchObject({ code: 'SENHA_EXIGIDA' });
        expect((await prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true } }))?.pix_key).toBe('grupo@example.com');
        await GrupoService.update(grupoId, u.id, { pix_key: null, senhaAtual: SENHA });
        expect((await prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true } }))?.pix_key).toBeNull();
    });

    it('pela rota: a senha com símbolos chega inteira ao servidor', async () => {
        esquecerErrosDeSenha();
        const u = await novaConta('pixrota');
        await UserProfileService.updateRecebimento(u.id, { pix_key: 'rota@example.com', pix_key_type: 'email' });
        const login = await request(app).post('/auth/login').set('x-device-info', DEVICE_HEADER).send({ email: u.email, senha: SENHA });
        const token = login.body.sessionToken ?? login.body.token ?? login.body.session_token;
        expect(token).toBeTruthy();
        const sem = await request(app).put('/auth/profile/recebimento').set(auth(token)).send({ pix_key: null });
        expect(sem.status).toBe(400);
        expect(sem.body.code).toBe('SENHA_EXIGIDA');
        const com = await request(app).put('/auth/profile/recebimento').set(auth(token)).send({ pix_key: null, senhaAtual: SENHA });
        expect(com.status).toBe(200);
    });
});
