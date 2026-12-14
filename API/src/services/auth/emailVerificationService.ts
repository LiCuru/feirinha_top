import crypto from 'crypto';

// Token format: base64url(userId).base64url(expiryEpoch)[.base64url(senhaId)].base64url(HMAC)
// No DB storage required; verification checks signature and expiry.
//
// `senhaId` (opcional) amarra o link à linha de `usuario_password` que foi
// gravada NAQUELE cadastro. Ao confirmar, é essa a senha que fica — as outras
// da conta ainda não verificada são descartadas (ver UserService.confirmarEmail).
// Sem a amarra, quem recadastrasse o e-mail de outra pessoa com a própria senha
// herdava a conta quando a dona clicasse no link.

const b64url = (buf: Buffer | string) =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const fromB64url = (str: string) =>
  Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();

function getSecret() {
  const secret = process.env.EMAIL_VERIFY_SECRET;
  if (!secret) {
    throw new Error('EMAIL_VERIFY_SECRET não está configurado');
  }
  return secret;
}

function assinaturasIguais(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function createEmailVerifyToken(userId: string, ttlSeconds = 60 * 60 * 24, senhaId?: string | null): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const header = senhaId ? `${userId}.${exp}.${senhaId}` : `${userId}.${exp}`;
  const sig = crypto.createHmac('sha256', getSecret()).update(header).digest();
  const partes = [b64url(Buffer.from(String(userId))), b64url(Buffer.from(String(exp)))];
  if (senhaId) partes.push(b64url(Buffer.from(senhaId)));
  partes.push(b64url(sig));
  return partes.join('.');
}

export function verifyEmailVerifyToken(token: string): { valid: boolean; userId?: string; senhaId?: string | null; reason?: string } {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 && parts.length !== 4) return { valid: false, reason: 'Formato de token inválido' };
    const userIdStr = fromB64url(parts[0]);
    const expStr = fromB64url(parts[1]);
    const senhaId = parts.length === 4 ? fromB64url(parts[2]) : null;
    const sigB64 = parts[parts.length - 1];
    const header = senhaId ? `${userIdStr}.${expStr}.${senhaId}` : `${userIdStr}.${expStr}`;
    const expectedSig = b64url(crypto.createHmac('sha256', getSecret()).update(header).digest());
    if (!assinaturasIguais(expectedSig, sigB64)) return { valid: false, reason: 'Assinatura inválida' };
    const exp = parseInt(expStr, 10);
    if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
      return { valid: false, reason: 'Token expirado' };
    }
    // userIdStr is a UUID string
    if (!userIdStr || userIdStr.length !== 36) return { valid: false, reason: 'ID inválido' };
    if (senhaId !== null && senhaId.length !== 36) return { valid: false, reason: 'ID inválido' };
    return { valid: true, userId: userIdStr, senhaId };
  } catch (e: any) {
    return { valid: false, reason: e.message };
  }
}

/**
 * Marca do navegador que fez o cadastro (cookie httpOnly `cadastro`): quem
 * abre o link de verificação NO MESMO navegador onde digitou a senha não
 * precisa digitá-la de novo. Em outro navegador a confirmação pede a senha —
 * é o que impede a dona do e-mail de validar, sem saber, um cadastro feito por
 * outra pessoa com outra senha.
 */
export function marcaDoCadastro(senhaId: string): string {
  return b64url(crypto.createHmac('sha256', getSecret()).update(`cadastro:${senhaId}`).digest());
}

export function marcaDoCadastroConfere(cookie: unknown, senhaId: string): boolean {
  return typeof cookie === 'string' && cookie.length < 128 && assinaturasIguais(cookie, marcaDoCadastro(senhaId));
}

/**
 * Para onde a pessoa vai depois de confirmar o e-mail, entrar e aceitar os
 * termos (2026-12-11, D125). Hoje só o cadastro de entregador usa: quem chega
 * por `/entregador` ou por um link de corrida e cria a conta volta para lá.
 * O destino viaja no link do e-mail, então só entra o que casa EXATAMENTE
 * com um destes dois caminhos do próprio site; qualquer outra coisa é
 * ignorada (o link fica como sempre foi).
 */
const DESTINOS_DO_CADASTRO = [/^\/entregador$/, /^\/corrida\/[0-9a-fA-F-]{36}\.[A-Za-z0-9_-]{43}$/];
export function destinoDoCadastro(v: unknown): string | null {
    return typeof v === 'string' && v.length <= 100 && DESTINOS_DO_CADASTRO.some((r) => r.test(v)) ? v : null;
}

