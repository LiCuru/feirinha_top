// src/services/marketplace/pixQrArquivoService.ts
//
// Arquivo de AUDITORIA dos QR Codes Pix gerados pelo sistema.
//
// O copia-e-cola (BR Code) sempre foi persistido em texto — é o artefato
// canônico, determinístico, de onde o QR se regenera. Este serviço guarda
// TAMBÉM a imagem exatamente como foi gerada na hora em que o dinheiro pediu
// para andar (cobrança da compra, lote de repasse do grupo), no bucket
// PRIVADO (`SPACES_PRIVATE_BUCKET`, pasta `qrcodes/`), com pointer no banco.
// Serve para auditoria: "o que foi mostrado para pagar" fica congelado e
// recuperável, mesmo que a biblioteca de QR, a chave do favorecido ou o
// código mudem depois.
//
// Best-effort POR DESENHO: falha de armazenamento nunca derruba o checkout
// nem o registro de repasse — o copia-e-cola em texto já está no banco e a
// imagem é regenerável dele. A falha é logada com destaque para o operador.
// Sem bucket configurado (testes, dev sem chaves) é no-op e devolve null.
//
// Leitura: SEMPRE via proxy autenticado da API (ler) — objeto privado não tem
// URL. Quem pode ver é decisão de quem chama (CompraService/GrupoRepasse).
import QRCode from 'qrcode';
import { Readable } from 'stream';
import { SpacesService } from '../infra/spacesService';

export type PastaQr = 'pagamentos' | 'repasses';

const PASTA_RAIZ = 'qrcodes';
// Mesmo nível de correção/margem do QR exibido ao comprador (PixManualService)
// — o arquivo de auditoria é o que a pessoa viu, não uma versão "melhor".
const RENDER = { errorCorrectionLevel: 'M' as const, margin: 1, width: 240, type: 'png' as const };

export class PixQrArquivoService {
    /** Chave determinística: re-arquivar a mesma compra/lote sobrescreve, não duplica. */
    static chaveDe(pasta: PastaQr, id: string): string {
        return `${PASTA_RAIZ}/${pasta}/${pasta === 'pagamentos' ? 'compra' : 'lote'}-${id}.png`;
    }

    /**
     * Renderiza o BR Code como PNG e sobe para o bucket privado. Devolve a KEY
     * gravada (para o chamador persistir como pointer) ou null quando não há
     * bucket configurado ou o upload falhou — nunca lança.
     */
    static async arquivar(args: { pasta: PastaQr; id: string; copiaCola: string }): Promise<string | null> {
        const { pasta, id, copiaCola } = args;
        if (!copiaCola) return null;
        if (!SpacesService.isConfigured()) {
            console.warn(`[PixQrArquivo] armazenamento não configurado — QR de ${pasta}/${id} não arquivado (copia-e-cola segue no banco)`);
            return null;
        }
        try {
            const buffer = await QRCode.toBuffer(copiaCola, RENDER);
            const res = await SpacesService.uploadPrivateFile({
                buffer,
                filename: `${pasta === 'pagamentos' ? 'compra' : 'lote'}-${id}.png`,
                mimetype: 'image/png',
                folder: `${PASTA_RAIZ}/${pasta}`,
            });
            console.log(`[PixQrArquivo] QR arquivado para auditoria: ${pasta}=${id} key=${res.key} bucket=${res.bucket} bytes=${res.size}`);
            return res.key;
        } catch (err: any) {
            console.error(`[PixQrArquivo] FALHA ao arquivar QR de ${pasta}/${id}: ${err?.message ?? err}`);
            return null;
        }
    }

    /**
     * Bytes de um QR arquivado, para o proxy autenticado. A autorização é de
     * quem chama; aqui só se resolve a key no bucket privado.
     */
    static async ler(key: string): Promise<{ body: Readable; contentType: string; contentLength?: number }> {
        const obj = await SpacesService.getPrivateObject(key);
        return { body: obj.body, contentType: obj.contentType ?? 'image/png', contentLength: obj.contentLength };
    }

    /**
     * O QR REGENERADO do copia-e-cola guardado no banco, para quando a imagem
     * não foi arquivada (bucket ausente na hora, falha de upload, registro
     * anterior ao arquivo). O BR Code é determinístico: o mesmo texto dá o
     * mesmo QR, com o mesmo RENDER do arquivo. Assim a tela de auditoria
     * sempre tem o que mostrar enquanto o texto existir.
     */
    static async regenerar(copiaCola: string): Promise<{ body: Readable; contentType: string; contentLength?: number }> {
        const buffer = await QRCode.toBuffer(copiaCola, RENDER);
        return { body: Readable.from(buffer), contentType: 'image/png', contentLength: buffer.length };
    }
}
