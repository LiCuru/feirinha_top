"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PixQrArquivoService = void 0;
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
const qrcode_1 = __importDefault(require("qrcode"));
const spacesService_1 = require("../infra/spacesService");
const PASTA_RAIZ = 'qrcodes';
// Mesmo nível de correção/margem do QR exibido ao comprador (PixManualService)
// — o arquivo de auditoria é o que a pessoa viu, não uma versão "melhor".
const RENDER = { errorCorrectionLevel: 'M', margin: 1, width: 240, type: 'png' };
class PixQrArquivoService {
    /** Chave determinística: re-arquivar a mesma compra/lote sobrescreve, não duplica. */
    static chaveDe(pasta, id) {
        return `${PASTA_RAIZ}/${pasta}/${pasta === 'pagamentos' ? 'compra' : 'lote'}-${id}.png`;
    }
    /**
     * Renderiza o BR Code como PNG e sobe para o bucket privado. Devolve a KEY
     * gravada (para o chamador persistir como pointer) ou null quando não há
     * bucket configurado ou o upload falhou — nunca lança.
     */
    static async arquivar(args) {
        const { pasta, id, copiaCola } = args;
        if (!copiaCola)
            return null;
        if (!spacesService_1.SpacesService.isConfigured()) {
            console.warn(`[PixQrArquivo] armazenamento não configurado — QR de ${pasta}/${id} não arquivado (copia-e-cola segue no banco)`);
            return null;
        }
        try {
            const buffer = await qrcode_1.default.toBuffer(copiaCola, RENDER);
            const res = await spacesService_1.SpacesService.uploadPrivateFile({
                buffer,
                filename: `${pasta === 'pagamentos' ? 'compra' : 'lote'}-${id}.png`,
                mimetype: 'image/png',
                folder: `${PASTA_RAIZ}/${pasta}`,
            });
            console.log(`[PixQrArquivo] QR arquivado para auditoria: ${pasta}=${id} key=${res.key} bucket=${res.bucket} bytes=${res.size}`);
            return res.key;
        }
        catch (err) {
            console.error(`[PixQrArquivo] FALHA ao arquivar QR de ${pasta}/${id}: ${err?.message ?? err}`);
            return null;
        }
    }
    /**
     * Bytes de um QR arquivado, para o proxy autenticado. A autorização é de
     * quem chama; aqui só se resolve a key no bucket privado.
     */
    static async ler(key) {
        const obj = await spacesService_1.SpacesService.getPrivateObject(key);
        return { body: obj.body, contentType: obj.contentType ?? 'image/png', contentLength: obj.contentLength };
    }
}
exports.PixQrArquivoService = PixQrArquivoService;
//# sourceMappingURL=pixQrArquivoService.js.map