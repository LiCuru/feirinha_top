// tests/helpers/testHelpers.ts
import { Request } from 'express';
import { prisma } from '../testPrismaClient';
import bcrypt from 'bcrypt';
import { setMobileEnabled, setMobileRequired } from '../../src/services/auth/twoFactorHistoryService';

/**
 * Extract client IP from request headers (test-friendly version)
 */
export function extractClientIp(req: Request): string | null {
  const forwardedFor = req.headers['x-forwarded-for'];
  if (forwardedFor) {
    if (typeof forwardedFor === 'string') {
      return forwardedFor.split(',')[0].trim();
    }
    if (Array.isArray(forwardedFor) && forwardedFor.length > 0) {
      return forwardedFor[0].split(',')[0].trim();
    }
  }

  const realIp = req.headers['x-real-ip'];
  if (realIp && typeof realIp === 'string') {
    return realIp;
  }

  if (req.socket?.remoteAddress) {
    return req.socket.remoteAddress;
  }

  return null;
}

/**
 * Generate consistent device fingerprint for testing
 */
export function generateDeviceFingerprint(userAgent: string | undefined): string | null {
  if (!userAgent) return null;

  let hash = 0;
  for (let i = 0; i < userAgent.length; i++) {
    const char = userAgent.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }

  const hexHash = Math.abs(hash).toString(16).padStart(16, '0');
  return hexHash + hexHash + hexHash + hexHash;
}

/** CPF válido (dígitos verificadores certos) e aleatório, para o índice único. */
export function cpfDeTeste(): string {
  for (;;) {
    const n = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
    if (n.every((d) => d === n[0])) continue;
    const dv = (len: number) => {
      let soma = 0;
      for (let i = 0; i < len; i++) soma += n[i] * (len + 1 - i);
      const r = (soma * 10) % 11;
      return r === 10 ? 0 : r;
    };
    n.push(dv(9));
    n.push(dv(10));
    return n.join('');
  }
}

/**
 * Create a user with password using the new schema
 * Password is stored in separate usuario_password table
 * The latest password by timestamp is always used for authentication
 */
export async function createUserWithPassword(data: {
  email: string;
  senha: string;
  banned?: boolean;
  email_validado?: boolean;
  two_factor_enabled?: boolean;
  two_factor_required?: boolean;
  /** false = sem WhatsApp (para testar a exigência do checkout). Padrão: com. */
  whatsapp?: boolean;
  /** false = sem CPF (para testar a exigência do checkout e o cadastro de
   *  quem vende). Padrão: com um CPF válido e único. */
  cpf?: boolean;
  /** false = sem nome (para testar a exigência do checkout). Padrão: com. */
  nome?: boolean;
}) {
  // Step 1: Create user
  // Comprar exige CPF (2026-11-22): o usuário de teste já nasce com um.
  const user = await prisma.usuario.create({
    data: {
      email: data.email,
      banned: data.banned ?? false,
      email_validado: data.email_validado ?? false,
      ...(data.cpf !== false ? { cpf: cpfDeTeste() } : {}),
    }
  });
  // Comprar exige nome (2026-11-22): o usuário de teste já nasce com um.
  if (data.nome !== false) {
    await prisma.usuarioNome.create({ data: { usuario_id: user.id, nome: 'Pessoa de Teste' } });
  }
  // Comprar exige WhatsApp (2026-10-11): o usuário de teste já nasce com um,
  // como o checkout real garante, para os testes de compra não tropeçarem.
  if (data.whatsapp !== false) {
    await prisma.usuarioWhatsapp.create({
      data: { usuario_id: user.id, whatsapp_number: '5543999990000', publico: false, added_by: user.id },
    });
  }

  // Step 2: Write history rows for two_factor_enabled / two_factor_required if provided
  if (data.two_factor_enabled !== undefined && data.two_factor_enabled !== false) {
    await setMobileEnabled(user.id, data.two_factor_enabled, user.id);
  }
  if (data.two_factor_required !== undefined && data.two_factor_required !== false) {
    await setMobileRequired(user.id, data.two_factor_required, user.id);
  }

  // Step 3: Create password in separate table (latest by timestamp is used)
  const senhaHash = await bcrypt.hash(data.senha, 10);
  await prisma.usuarioPassword.create({
    data: {
      usuario_id: user.id,
      senha_hash: senhaHash,
      created_by: user.id,
    }
  });

  return user;
}

/**
 * Update user password using the new schema
 * Creates a new password record (latest by timestamp is used for authentication)
 */
export async function updateUserPassword(usuarioId: string, newPassword: string) {
  const user = await prisma.usuario.findUnique({
    where: { id: usuarioId }
  });

  if (!user) {
    throw new Error('User not found');
  }

  const senhaHash = await bcrypt.hash(newPassword, 10);

  // Create new password record (latest by timestamp is used)
  const newPasswordRecord = await prisma.usuarioPassword.create({
    data: {
      usuario_id: usuarioId,
      senha_hash: senhaHash,
      created_by: usuarioId,
    }
  });

  return newPasswordRecord;
}

export default { 
  extractClientIp, 
  generateDeviceFingerprint,
  createUserWithPassword,
  updateUserPassword
};

/**
 * 2026-11-29: produção só se vincula a anúncio com foto. Pendura uma foto
 * (direto no banco) na produção recém-criada e a devolve, para os testes que
 * vinculam produção a anúncio.
 */
export async function comFoto<T extends { id: string }>(atividade: T, userId: string): Promise<T> {
    const img = await prisma.imagem.create({ data: { uploaded_by: userId, imagem_url: 'https://cdn.test/producao.jpg' }, select: { id: true } });
    await prisma.atividadeImagem.create({ data: { atividade_id: atividade.id, imagem_id: img.id, principal: true, created_by: userId } });
    return atividade;
}
