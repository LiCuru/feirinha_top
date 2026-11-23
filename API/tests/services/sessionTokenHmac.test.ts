import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import argon2 from 'argon2';
import crypto from 'crypto';
import { prisma } from '../../src/prismaClient';
import { SecureSessionService } from '../../src/services/auth/sessionServiceSecure';

// ── Token de sessão guardado em HMAC (2026-11-22) ────────────────────────────
// Antes: Argon2id (32 MB) refeito a cada requisição autenticada, sem ganho de
// segurança para um token de 32 bytes aleatórios. Agora HMAC-SHA-256; sessões
// abertas antes da troca são aceitas uma vez pelo caminho antigo e regravadas,
// para ninguém precisar entrar de novo.

const device = {
  ip: '192.168.1.100',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  deviceType: 'desktop' as const,
  screenResolution: '1920x1080',
  screenColorDepth: 24,
  pixelRatio: 1,
};

describe('SecureSessionService — token em HMAC', () => {
  let userId: string;

  beforeEach(async () => {
    const user = await prisma.usuario.create({
      data: { email: `test-hmac-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, email_validado: true },
    });
    userId = user.id;
  });

  afterEach(async () => {
    await prisma.sessao.deleteMany({ where: { usuario_id: userId } });
    await prisma.usuario.deleteMany({ where: { id: userId } });
  });

  const linhaDaSessao = () => prisma.sessao.findFirstOrThrow({ where: { usuario_id: userId } });

  it('sessão nova nasce com HMAC em `token`, nunca Argon2 nem o token em claro', async () => {
    const { sessionToken } = await SecureSessionService.createSession(userId, device);
    const linha = await linhaDaSessao();
    expect(linha.token).toMatch(/^hmac256\$[0-9a-f]{64}$/);
    expect(linha.token).not.toContain(sessionToken);
    // O valor gravado não é a própria chave de busca.
    expect(linha.token).not.toBe(`hmac256$${linha.token_lookup}`);
  });

  it('sessão antiga (Argon2) continua valendo e é regravada em HMAC no primeiro uso', async () => {
    const { sessionToken } = await SecureSessionService.createSession(userId, device);
    const pepper = process.env.SESSION_TOKEN_PEPPER || process.env.ARGON2_PEPPER || '';
    const apimentado = pepper ? crypto.createHmac('sha256', pepper).update(sessionToken).digest('hex') : sessionToken;
    const legado = await argon2.hash(apimentado, { type: argon2.argon2id, memoryCost: 32768, timeCost: 2, parallelism: 2 });
    const antes = await linhaDaSessao();
    await prisma.sessao.update({ where: { id: antes.id }, data: { token: legado } });

    expect((await SecureSessionService.validateSession(sessionToken, device)).valid).toBe(true);
    const depois = await prisma.sessao.findUniqueOrThrow({ where: { id: antes.id } });
    expect(depois.token).toBe(antes.token); // o mesmo HMAC de uma sessão nova
    // E segue valendo pelo caminho novo.
    expect((await SecureSessionService.validateSession(sessionToken, device)).valid).toBe(true);
  });

  it('sessão antiga (Argon2) com token errado não entra nem é regravada', async () => {
    const { sessionToken } = await SecureSessionService.createSession(userId, device);
    const outro = await argon2.hash('outro-token', { type: argon2.argon2id, memoryCost: 32768, timeCost: 2, parallelism: 2 });
    const antes = await linhaDaSessao();
    await prisma.sessao.update({ where: { id: antes.id }, data: { token: outro } });
    expect((await SecureSessionService.validateSession(sessionToken, device)).valid).toBe(false);
    expect((await prisma.sessao.findUniqueOrThrow({ where: { id: antes.id } })).token).toBe(outro);
  });

  it('`token` adulterado no banco derruba a sessão, mesmo com a chave de busca certa', async () => {
    const { sessionToken } = await SecureSessionService.createSession(userId, device);
    const linha = await linhaDaSessao();
    await prisma.sessao.update({ where: { id: linha.id }, data: { token: `hmac256$${'0'.repeat(64)}` } });
    expect((await SecureSessionService.validateSession(sessionToken, device)).valid).toBe(false);
    await prisma.sessao.update({ where: { id: linha.id }, data: { token: 'qualquer-coisa' } });
    expect((await SecureSessionService.validateSession(sessionToken, device)).valid).toBe(false);
  });

  it('rotateToken grava o novo token em HMAC e o antigo deixa de valer', async () => {
    const { sessionToken } = await SecureSessionService.createSession(userId, device);
    const novo = await SecureSessionService.rotateToken(sessionToken);
    expect(novo).toBeTruthy();
    expect((await linhaDaSessao()).token).toMatch(/^hmac256\$/);
    expect((await SecureSessionService.validateSession(sessionToken, device)).valid).toBe(false);
    expect((await SecureSessionService.validateSession(novo!, device)).valid).toBe(true);
  });
});
