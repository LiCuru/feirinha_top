import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import QRCode from 'qrcode';
import { Readable } from 'stream';

// Esta suíte confere os bytes do QR de verdade: desliga o mock global rápido
// (tests/__mocks__/qrcode.js).
jest.unmock('qrcode');

// ── About this suite ─────────────────────────────────────────────────────────
// Arquivo de auditoria dos QR Codes Pix (PixQrArquivoService). Puro — o
// SpacesService é mockado: o que se garante aqui é o CONTRATO —
//   - bucket não configurado ⇒ no-op (null), sem upload;
//   - configurado ⇒ PNG válido, pasta `qrcodes/<pasta>/`, nome determinístico,
//     via uploadPrivateFile (nunca o upload público), devolve a key;
//   - o PNG decodifica de volta para o MESMO copia-e-cola (é o que a auditoria
//     quer: a imagem é o texto, não uma versão divergente);
//   - falha de upload ⇒ null, nunca lança (checkout/repasse não podem cair).

const uploadPrivateFile = jest.fn<any>();
const uploadFile = jest.fn<any>();
const getPrivateObject = jest.fn<any>();
let configured = true;

jest.mock('../../src/services/infra/spacesService', () => ({
    SpacesService: {
        isConfigured: () => configured,
        uploadPrivateFile: (...a: any[]) => uploadPrivateFile(...a),
        uploadFile: (...a: any[]) => uploadFile(...a),
        getPrivateObject: (...a: any[]) => getPrivateObject(...a),
    },
}));

import { PixQrArquivoService } from '../../src/services/marketplace/pixQrArquivoService';
import { PixManualService } from '../../src/services/marketplace/pixManualService';

const COPIA = PixManualService.montarCopiaCola({ chave: 'maria@example.com', valor: 27.5, nome: 'Maria', ref: 'abc123' });
const ID = '3f2b1c4e-9d8a-4b7c-8e6f-1a2b3c4d5e6f';

describe('PixQrArquivoService — arquivo de auditoria dos QR Pix', () => {
    beforeEach(() => {
        configured = true;
        uploadPrivateFile.mockReset();
        uploadFile.mockReset();
        getPrivateObject.mockReset();
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => { jest.restoreAllMocks(); });

    it('chaves determinísticas por pasta/id', () => {
        expect(PixQrArquivoService.chaveDe('pagamentos', ID)).toBe(`qrcodes/pagamentos/compra-${ID}.png`);
        expect(PixQrArquivoService.chaveDe('repasses', ID)).toBe(`qrcodes/repasses/lote-${ID}.png`);
    });

    it('sem bucket configurado: no-op, devolve null e não tenta upload', async () => {
        configured = false;
        const key = await PixQrArquivoService.arquivar({ pasta: 'pagamentos', id: ID, copiaCola: COPIA });
        expect(key).toBeNull();
        expect(uploadPrivateFile).not.toHaveBeenCalled();
        expect(uploadFile).not.toHaveBeenCalled();
    });

    it('copia-e-cola vazio: null sem upload', async () => {
        expect(await PixQrArquivoService.arquivar({ pasta: 'pagamentos', id: ID, copiaCola: '' })).toBeNull();
        expect(uploadPrivateFile).not.toHaveBeenCalled();
    });

    it('sobe um PNG do QR para o bucket PRIVADO, pasta qrcodes/<pasta>, e devolve a key', async () => {
        uploadPrivateFile.mockImplementation(async (o: any) => ({ key: `${o.folder}/${o.filename}`, bucket: 'priv', size: o.buffer.length }));
        const key = await PixQrArquivoService.arquivar({ pasta: 'repasses', id: ID, copiaCola: COPIA });
        expect(key).toBe(`qrcodes/repasses/lote-${ID}.png`);
        expect(uploadFile).not.toHaveBeenCalled();
        expect(uploadPrivateFile).toHaveBeenCalledTimes(1);
        const arg: any = uploadPrivateFile.mock.calls[0][0];
        expect(arg.folder).toBe('qrcodes/repasses');
        expect(arg.filename).toBe(`lote-${ID}.png`);
        expect(arg.mimetype).toBe('image/png');
        // Assinatura PNG: 89 50 4E 47 0D 0A 1A 0A
        expect(Buffer.isBuffer(arg.buffer)).toBe(true);
        expect(arg.buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    });

    it('o PNG arquivado codifica exatamente o copia-e-cola (imagem ≡ texto)', async () => {
        // A renderização é determinística para o mesmo input+opções: o que o
        // serviço sobe é byte a byte o que QRCode.toBuffer gera do texto —
        // re-renderizar do qr_code_text devolve a mesma imagem de auditoria.
        let enviado: Buffer | null = null;
        uploadPrivateFile.mockImplementation(async (o: any) => { enviado = o.buffer; return { key: 'k', bucket: 'b', size: o.buffer.length }; });
        await PixQrArquivoService.arquivar({ pasta: 'pagamentos', id: ID, copiaCola: COPIA });
        const esperado = await QRCode.toBuffer(COPIA, { errorCorrectionLevel: 'M', margin: 1, width: 240, type: 'png' });
        expect(enviado).not.toBeNull();
        expect(Buffer.compare(enviado!, esperado)).toBe(0);
        const outro = await QRCode.toBuffer(COPIA + 'X', { errorCorrectionLevel: 'M', margin: 1, width: 240, type: 'png' });
        expect(Buffer.compare(enviado!, outro)).not.toBe(0);
    });

    it('falha de upload: devolve null e NÃO lança (checkout/repasse seguem)', async () => {
        uploadPrivateFile.mockRejectedValue(new Error('bucket fora do ar'));
        await expect(PixQrArquivoService.arquivar({ pasta: 'pagamentos', id: ID, copiaCola: COPIA })).resolves.toBeNull();
        expect(console.error).toHaveBeenCalled();
    });

    it('ler() resolve a key no bucket privado com content-type PNG por padrão', async () => {
        const body = Readable.from([Buffer.from('x')]);
        getPrivateObject.mockResolvedValue({ body, contentType: undefined, contentLength: 1 });
        const r = await PixQrArquivoService.ler('qrcodes/pagamentos/compra-x.png');
        expect(getPrivateObject).toHaveBeenCalledWith('qrcodes/pagamentos/compra-x.png');
        expect(r.contentType).toBe('image/png');
        expect(r.contentLength).toBe(1);
        expect(r.body).toBe(body);
    });
});
