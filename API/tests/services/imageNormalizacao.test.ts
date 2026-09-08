import { describe, it, expect } from '@jest/globals';
import sharp from 'sharp';
import { ImageService, FOTO_LADO_MAX_PX } from '../../src/services/content/imageService';

/**
 * D45 (2026-09-06): toda foto é normalizada ANTES de guardar — lado maior
 * 1600 px, JPEG 80, girada pelo EXIF, fundo branco no lugar de transparência.
 * Sem banco: exercita só o sharp.
 */
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

describe('ImageService.normalizarFoto', () => {
    it('reduz uma foto grande de celular para 1600 px no lado maior, em JPEG bem menor', async () => {
        const original = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).png().toBuffer();
        const out = await ImageService.normalizarFoto(original);
        expect(out.width).toBe(FOTO_LADO_MAX_PX);
        expect(out.height).toBe(1200);
        expect([...out.buffer.subarray(0, 3)]).toEqual(JPEG_MAGIC);
        expect(out.buffer.length).toBeLessThan(original.length / 4);
    });

    it('retrato: o lado maior é a altura', async () => {
        const original = await sharp({ create: { width: 1500, height: 3200, channels: 3, background: '#3a7' } }).jpeg().toBuffer();
        const out = await ImageService.normalizarFoto(original);
        expect(out.height).toBe(FOTO_LADO_MAX_PX);
        expect(out.width).toBe(750);
    });

    it('imagem pequena não é ampliada, mas sai em JPEG', async () => {
        const original = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#c33' } }).png().toBuffer();
        const out = await ImageService.normalizarFoto(original);
        expect(out.width).toBe(640);
        expect(out.height).toBe(480);
        expect([...out.buffer.subarray(0, 3)]).toEqual(JPEG_MAGIC);
    });

    it('respeita a orientação EXIF (foto de celular "deitada" no arquivo, em pé na tela)', async () => {
        // 3000x2000 gravada com Orientation=6 (girar 90° no sentido horário) → em pé: 2000x3000.
        const original = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#888' } })
            .withMetadata({ orientation: 6 }).jpeg().toBuffer();
        const out = await ImageService.normalizarFoto(original);
        expect(out.height).toBe(FOTO_LADO_MAX_PX);
        expect(out.width).toBe(1067);
        const meta = await sharp(out.buffer).metadata();
        expect(meta.orientation).toBeUndefined(); // metadados descartados; pixels já girados
    });

    it('transparência vira fundo branco', async () => {
        const original = await sharp({ create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
        const out = await ImageService.normalizarFoto(original);
        const { data } = await sharp(out.buffer).raw().toBuffer({ resolveWithObject: true });
        expect(data[0]).toBeGreaterThan(250);
    });

    it('arquivo que não é imagem vira erro de validação, não 500', async () => {
        await expect(ImageService.normalizarFoto(Buffer.from('isto nao e uma imagem'))).rejects.toThrow(/Não foi possível ler a imagem/);
    });
});
