import sharp from 'sharp';
import { SpacesService } from '../infra/spacesService';

/**
 * Miniatura das fotos públicas (2026-12-07, D120).
 *
 * A foto guardada tem até 1600 px de lado; o cartão do feed a mostra com uns
 * 180 px de largura no celular. Baixar a foto inteira para cada cartão gasta
 * o pacote de dados de quem navega. Cada foto pública ganha uma versão
 * pequena, guardada AO LADO dela, com o mesmo nome e o sufixo `_p`:
 *
 *     imagens/img_123_abc.jpg      a foto (página do anúncio, tela cheia)
 *     imagens/img_123_abc_p.jpg    a miniatura (cartões do feed)
 *
 * O endereço da miniatura é DERIVADO do endereço da foto, sem coluna nova no
 * banco: quem tem um, sabe o outro. O app usa a miniatura nos cartões e, se
 * ela não existir (foto antiga ainda não processada, envio que falhou), cai
 * sozinho na foto inteira. Por isso tudo aqui é "melhor esforço": falha de
 * miniatura nunca derruba o envio nem a remoção de uma foto.
 *
 * Par no app: frontend/src/utils/miniatura.ts (mesma regra de nome e as
 * mesmas pastas). Fotos antigas: scripts/gerar-miniaturas.ts.
 */
export const MINIATURA_LADO_MAX_PX = 640;
export const MINIATURA_JPEG_QUALIDADE = 72;
/** Pastas do acervo público cujas fotos têm miniatura. */
export const PASTAS_COM_MINIATURA = ['imagens', 'federacao'];

const COM_MINIATURA = new RegExp(`^(${PASTAS_COM_MINIATURA.join('|')})/[^/]+\\.(jpe?g|png|webp|gif)$`, 'i');

/** `imagens/a.jpg` → `imagens/a_p.jpg`. null quando a key não é de uma foto que tem miniatura (ou já é uma). */
export function chaveDaMiniatura(key: string): string | null {
    if (!COM_MINIATURA.test(key)) return null;
    const semExtensao = key.replace(/\.[a-z]+$/i, '');
    if (semExtensao.endsWith('_p')) return null;
    return `${semExtensao}_p.jpg`;
}

export async function gerarMiniatura(foto: Buffer): Promise<Buffer> {
    return sharp(foto, { failOn: 'none', animated: false, limitInputPixels: 50_000_000 })
        .rotate()
        .resize({ width: MINIATURA_LADO_MAX_PX, height: MINIATURA_LADO_MAX_PX, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: MINIATURA_JPEG_QUALIDADE, mozjpeg: true })
        .toBuffer();
}

/** Gera e guarda a miniatura da foto que acabou de ser guardada em `key`. Nunca lança. */
export async function guardarMiniatura(key: string, foto: Buffer): Promise<boolean> {
    const destino = chaveDaMiniatura(key);
    if (!destino) return false;
    try {
        const barra = destino.lastIndexOf('/');
        await SpacesService.uploadFile({
            buffer: await gerarMiniatura(foto),
            filename: destino.slice(barra + 1),
            mimetype: 'image/jpeg',
            isPublic: true,
            folder: destino.slice(0, barra),
        });
        return true;
    } catch (e) {
        console.warn('[Miniatura] não guardada (o app usa a foto inteira):', key, (e as Error)?.message);
        return false;
    }
}

/** Apaga a miniatura da foto `key`, se houver. Nunca lança. */
export async function apagarMiniatura(key: string): Promise<void> {
    const alvo = chaveDaMiniatura(key);
    if (!alvo) return;
    try { await SpacesService.deleteFile(alvo); } catch (e) { console.warn('[Miniatura] não apagada:', alvo, (e as Error)?.message); }
}
