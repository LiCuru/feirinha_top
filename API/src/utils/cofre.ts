import crypto from 'crypto';

/**
 * Cofre — cifragem em repouso para segredos de TERCEIROS que a plataforma
 * guarda em nome de quem vende (2026-10-21: credenciais da API Pix do banco
 * da vendedora/do grupo — client id, client secret, certificado).
 *
 * Por que existe: um dump do banco de dados não pode virar acesso à conta
 * bancária de ninguém. A chave mora SÓ no ambiente (`COFRE_CHAVE`, 32 bytes
 * em base64 ou hex, gerada com `openssl rand -base64 32`), como o pepper das
 * senhas: banco sem a chave = blobs opacos.
 *
 * Esquema: AES-256-GCM, IV aleatório de 12 bytes por valor, tag de 16 bytes.
 * O `aad` (dado autenticado adicional) amarra o blob ao registro dono — um
 * blob copiado de uma linha para outra não decifra. Formato do blob:
 *   v1.<iv b64>.<tag b64>.<cifrado b64>
 * O prefixo de versão permite trocar algoritmo ou chave no futuro sem
 * adivinhar o que cada linha usa.
 */
const PREFIXO = 'v1';

function chaveDoAmbiente(): Buffer | null {
    const bruto = (process.env.COFRE_CHAVE ?? '').trim();
    if (!bruto) return null;
    let buf: Buffer;
    if (/^[0-9a-fA-F]{64}$/.test(bruto)) buf = Buffer.from(bruto, 'hex');
    else buf = Buffer.from(bruto, 'base64');
    return buf.length === 32 ? buf : null;
}

export class Cofre {
    /** Há chave utilizável no ambiente? (sem ela a função que depende do cofre fica desligada) */
    static disponivel(): boolean {
        return chaveDoAmbiente() !== null;
    }

    /** Diagnóstico para o boot: o que está errado com COFRE_CHAVE, ou null. */
    static problema(env: NodeJS.ProcessEnv = process.env): string | null {
        const bruto = (env.COFRE_CHAVE ?? '').trim();
        if (!bruto) return 'COFRE_CHAVE ausente';
        if (/^troque/i.test(bruto)) return 'COFRE_CHAVE igual ao texto de exemplo';
        const buf = /^[0-9a-fA-F]{64}$/.test(bruto) ? Buffer.from(bruto, 'hex') : Buffer.from(bruto, 'base64');
        if (buf.length !== 32) return 'COFRE_CHAVE não tem 32 bytes (gere com openssl rand -base64 32)';
        return null;
    }

    static cifrar(texto: string, aad: string): string {
        const chave = chaveDoAmbiente();
        if (!chave) throw new Error('Cofre indisponível: COFRE_CHAVE ausente ou inválida');
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', chave, iv);
        cipher.setAAD(Buffer.from(aad, 'utf8'));
        const cifrado = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()]);
        const tag = cipher.getAuthTag();
        return [PREFIXO, iv.toString('base64'), tag.toString('base64'), cifrado.toString('base64')].join('.');
    }

    static decifrar(blob: string, aad: string): string {
        const chave = chaveDoAmbiente();
        if (!chave) throw new Error('Cofre indisponível: COFRE_CHAVE ausente ou inválida');
        const partes = blob.split('.');
        if (partes.length !== 4 || partes[0] !== PREFIXO) throw new Error('Cofre: blob em formato desconhecido');
        const [, ivB64, tagB64, ctB64] = partes;
        const decipher = crypto.createDecipheriv('aes-256-gcm', chave, Buffer.from(ivB64, 'base64'));
        decipher.setAAD(Buffer.from(aad, 'utf8'));
        decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
        return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]).toString('utf8');
    }
}
