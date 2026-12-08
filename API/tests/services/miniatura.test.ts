import { describe, it, expect, jest } from '@jest/globals';
import sharp from 'sharp';
import { chaveDaMiniatura, gerarMiniatura, guardarMiniatura, apagarMiniatura, MINIATURA_LADO_MAX_PX } from '../../src/services/content/miniatura';
import { SpacesService } from '../../src/services/infra/spacesService';

// Miniatura das fotos públicas (D120, 2026-12-07): a versão pequena que os
// cartões do feed usam, guardada ao lado da foto com o sufixo `_p`.

describe('Miniatura: o nome', () => {
    it('é o da foto com _p, sempre .jpg, só nas pastas de fotos públicas', () => {
        expect(chaveDaMiniatura('imagens/img_1_2_abc.jpg')).toBe('imagens/img_1_2_abc_p.jpg');
        expect(chaveDaMiniatura('federacao/uuid-uuid.jpg')).toBe('federacao/uuid-uuid_p.jpg');
        expect(chaveDaMiniatura('imagens/antiga.PNG')).toBe('imagens/antiga_p.jpg');
        expect(chaveDaMiniatura('imagens/antiga.webp')).toBe('imagens/antiga_p.jpg');
    });

    it('não existe para o que não é foto pública, nem para a própria miniatura', () => {
        for (const key of ['comprovantes/c.jpg', 'documentos/d.jpg', 'seed-enfeite/x.jpg', 'imagens/sub/x.jpg', 'imagens/x.pdf', 'imagens/x', 'x.jpg', 'imagens/img_1_p.jpg', '']) {
            expect([key, chaveDaMiniatura(key)]).toEqual([key, null]);
        }
    });
});

describe('Miniatura: o arquivo', () => {
    it('cabe em 640 px, mantém a proporção e é bem menor que a foto', async () => {
        const foto = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#557733', noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).jpeg({ quality: 80 }).toBuffer();
        const mini = await gerarMiniatura(foto);
        const meta = await sharp(mini).metadata();
        expect(meta.format).toBe('jpeg');
        expect(meta.width).toBe(MINIATURA_LADO_MAX_PX);
        expect(meta.height).toBe(480);
        expect(mini.length).toBeLessThan(foto.length / 3);
    });

    it('foto já pequena não é ampliada', async () => {
        const foto = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#aa0000' } }).jpeg().toBuffer();
        const meta = await sharp(await gerarMiniatura(foto)).metadata();
        expect([meta.width, meta.height]).toEqual([300, 200]);
    });
});

describe('Miniatura: guardar e apagar são melhor esforço', () => {
    it('guarda ao lado da foto, na mesma pasta', async () => {
        const subir = jest.spyOn(SpacesService, 'uploadFile').mockResolvedValue({ url: 'u', key: 'k', bucket: 'b', size: 1 } as any);
        const foto = await sharp({ create: { width: 800, height: 800, channels: 3, background: '#0000aa' } }).jpeg().toBuffer();
        expect(await guardarMiniatura('imagens/img_9_9_zz.jpg', foto)).toBe(true);
        expect(subir).toHaveBeenCalledTimes(1);
        expect(subir.mock.calls[0]![0]).toMatchObject({ folder: 'imagens', filename: 'img_9_9_zz_p.jpg', mimetype: 'image/jpeg' });
    });

    it('falha do acervo, ou arquivo que não é imagem, não lança: só não há miniatura', async () => {
        jest.spyOn(SpacesService, 'uploadFile').mockRejectedValue(new Error('acervo fora do ar'));
        const foto = await sharp({ create: { width: 800, height: 800, channels: 3, background: '#0000aa' } }).jpeg().toBuffer();
        expect(await guardarMiniatura('imagens/a.jpg', foto)).toBe(false);
        expect(await guardarMiniatura('imagens/a.jpg', Buffer.from('não é imagem'))).toBe(false);
        expect(await guardarMiniatura('comprovantes/a.jpg', foto)).toBe(false);
    });

    it('apagar a foto apaga a miniatura; erro ao apagar não lança', async () => {
        const apagar = jest.spyOn(SpacesService, 'deleteFile').mockRejectedValue(new Error('x'));
        await expect(apagarMiniatura('imagens/a.jpg')).resolves.toBeUndefined();
        expect(apagar).toHaveBeenCalledWith('imagens/a_p.jpg');
        apagar.mockClear();
        await apagarMiniatura('comprovantes/a.jpg');
        expect(apagar).not.toHaveBeenCalled();
    });
});
