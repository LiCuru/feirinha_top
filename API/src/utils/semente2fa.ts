/**
 * Semente do 2FA de aplicativo (TOTP): cifrada no banco e de uso único por
 * passo de 30 s (revisão de 2026-12-21, A02-1 e A07-9).
 *
 * Por quê: a semente é o segundo fator inteiro. Guardada em texto puro, uma
 * cópia vazada do banco ou do backup entregava o código de todas as contas —
 * as senhas resistiam (Argon2 + pepper), o 2FA não. Cifrada com uma chave que
 * só existe no env do servidor, a cópia do banco sozinha não serve.
 *
 * Formato guardado: `v1:` + base64( iv(12) | tag(16) | texto cifrado ), o
 * mesmo AES-256-GCM dos tokens do Melhor Envio, com chave PRÓPRIA
 * (TWO_FACTOR_SECRET_KEY, 64 hex). Valor sem o prefixo é semente antiga em
 * claro: continua sendo lida, e `cifrarSementesAntigas` (chamada no boot)
 * cifra as que restarem.
 *
 * Sem a chave no env (desenvolvimento), a semente é gravada em claro como
 * antes; em production/staging a trava de boot exige a chave.
 */
import crypto from 'crypto';
import speakeasy from 'speakeasy';
import { prisma } from '../prismaClient';

const PREFIXO = 'v1:';

function chave(): Buffer | null {
    const hex = (process.env.TWO_FACTOR_SECRET_KEY ?? '').trim();
    if (!hex) return null;
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error('TWO_FACTOR_SECRET_KEY inválida (64 caracteres hexadecimais: openssl rand -hex 32)');
    return Buffer.from(hex, 'hex');
}

export function sementeEstaCifrada(guardada: string | null | undefined): boolean {
    return !!guardada && guardada.startsWith(PREFIXO);
}

/** O que vai para a coluna `two_factor_secret`. */
export function cifrarSemente(base32: string): string {
    const k = chave();
    if (!k) return base32;
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', k, iv);
    const ct = Buffer.concat([c.update(base32, 'utf8'), c.final()]);
    return PREFIXO + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

/** A semente base32 a partir do que está na coluna. Lança se cifrada e a chave faltar ou for outra. */
export function abrirSemente(guardada: string): string {
    if (!guardada.startsWith(PREFIXO)) return guardada;
    const k = chave();
    if (!k) throw new Error('TWO_FACTOR_SECRET_KEY ausente: há sementes de 2FA cifradas no banco e não há como abri-las');
    const buf = Buffer.from(guardada.slice(PREFIXO.length), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', k, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
}

/**
 * Confere um código do aplicativo e o CONSOME: o mesmo código (ou um mais
 * antigo) não é aceito de novo para a mesma conta. A janela é de ±1 passo
 * (30 s de folga de relógio). A gravação do passo é condicional no banco, então
 * dois pedidos simultâneos com o mesmo código não passam os dois.
 */
export async function conferirTotp(usuarioId: string, guardada: string | null | undefined, token: string): Promise<boolean> {
    if (!guardada || !/^\d{6}$/.test(String(token ?? '').trim())) return false;
    let semente: string;
    try {
        semente = abrirSemente(guardada);
    } catch (e) {
        console.error('[2fa] semente ilegível:', (e as Error).message);
        return false;
    }
    const r = speakeasy.totp.verifyDelta({ secret: semente, encoding: 'base32', token: String(token).trim(), window: 1 });
    if (!r) return false;
    const passo = Math.floor(Date.now() / 30000) + r.delta;
    const gravou = await prisma.usuario.updateMany({
        where: { id: usuarioId, OR: [{ two_factor_ultimo_passo: null }, { two_factor_ultimo_passo: { lt: passo } }] },
        data: { two_factor_ultimo_passo: passo },
    });
    return gravou.count === 1;
}

/**
 * Cifra as sementes que ainda estão em claro. Chamada no boot; não faz nada
 * sem a chave no env. Roda quantas vezes for: só toca o que não tem o prefixo.
 */
export async function cifrarSementesAntigas(): Promise<number> {
    if (!chave()) return 0;
    const linhas = await prisma.usuario.findMany({
        where: { two_factor_secret: { not: null }, NOT: { two_factor_secret: { startsWith: PREFIXO } } },
        select: { id: true, two_factor_secret: true },
    });
    let feitas = 0;
    for (const l of linhas) {
        if (!l.two_factor_secret) continue;
        // Condicional ao valor lido: se a pessoa refez o 2FA no meio, não é sobrescrito.
        const r = await prisma.usuario.updateMany({
            where: { id: l.id, two_factor_secret: l.two_factor_secret },
            data: { two_factor_secret: cifrarSemente(l.two_factor_secret) },
        });
        feitas += r.count;
    }
    if (feitas > 0) console.log(`[2fa] ${feitas} semente(s) de 2FA cifrada(s) no banco`);
    return feitas;
}
