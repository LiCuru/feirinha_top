"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.baixarDocumentoVendedor = exports.enviarDocumentoVendedor = exports.baixarIdentidadeArquivo = exports.rejeitarIdentidade = exports.getMinhaContaAnterior = exports.getHistoricoExclusaoUsuario = exports.vincularContaAnterior = exports.aprovarIdentidade = exports.listIdentidades = exports.getIdentidade = exports.enviarDocumentoIdentidade = void 0;
const getClientIP_1 = require("../utils/getClientIP");
const contaAnteriorService_1 = require("../services/user/contaAnteriorService");
const contaExclusaoHistoricoService_1 = require("../services/user/contaExclusaoHistoricoService");
const identidadeService_1 = require("../services/user/identidadeService");
const vendedorAutorizacaoService_1 = require("../services/marketplace/vendedorAutorizacaoService");
const imageService_1 = require("../services/content/imageService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    const userId = req.user?.id;
    if (!userId) {
        res.status(401).json({ error: 'Não autenticado' });
        return null;
    }
    return userId;
};
/** Serve um arquivo privado resolvido (mesmo shape dos proxies de comprovante). */
function servirArquivo(res, arquivo, nome) {
    res.setHeader('Content-Type', arquivo.contentType);
    if (arquivo.contentLength)
        res.setHeader('Content-Length', String(arquivo.contentLength));
    res.setHeader('Content-Disposition', `${arquivo.isPdf ? 'attachment' : 'inline'}; filename="${nome}${arquivo.isPdf ? '.pdf' : ''}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (arquivo.buffer) {
        res.end(arquivo.buffer);
        return;
    }
    arquivo.body.on('error', (err) => {
        console.error('[identidade] stream error:', err.message);
        if (!res.headersSent)
            res.status(502).json({ error: 'Falha ao ler o arquivo do armazenamento' });
        else
            res.destroy(err);
    });
    arquivo.body.pipe(res);
}
/**
 * Documento de identidade: upload (bucket privado, pasta documentos/) +
 * vínculo num passo só — o modal da lente chama isto.
 */
const enviarDocumentoIdentidade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo foi enviado' });
            return;
        }
        const imagem = await imageService_1.ImageService.createDocumento({ file: req.file, userId });
        res.json(await imageService_1.ImageService.descartarSeFalhar(imagem.id, () => identidadeService_1.IdentidadeService.enviar(userId, imagem.id)));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.enviarDocumentoIdentidade = enviarDocumentoIdentidade;
/** Estado da própria identidade — o modal da lente decide por aqui. */
const getIdentidade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await identidadeService_1.IdentidadeService.status(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getIdentidade = getIdentidade;
/** Fila da moderação (rota protegida por requireGrant no router). */
const listIdentidades = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const status = typeof req.query.status === 'string' && ['pendente', 'aprovada', 'rejeitada'].includes(req.query.status)
            ? req.query.status : 'pendente';
        res.json(await identidadeService_1.IdentidadeService.listar(status));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listIdentidades = listIdentidades;
const aprovarIdentidade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await identidadeService_1.IdentidadeService.aprovar(req.params.id, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.aprovarIdentidade = aprovarIdentidade;
/** Moderação liga a conta nova à conta apagada com o mesmo CPF/CNPJ (D57). */
const vincularContaAnterior = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await identidadeService_1.IdentidadeService.vincularContaAnterior(req.params.id, userId, (0, getClientIP_1.getClientIP)(req) ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.vincularContaAnterior = vincularContaAnterior;
/** Moderação: trilha de exclusão/recuperação de uma conta (D57). */
const getHistoricoExclusaoUsuario = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await contaExclusaoHistoricoService_1.ContaExclusaoHistoricoService.listar(req.params.usuarioId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getHistoricoExclusaoUsuario = getHistoricoExclusaoUsuario;
/** A própria pessoa: o que foi recuperado da conta anterior (ou null). */
const getMinhaContaAnterior = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await contaAnteriorService_1.ContaAnteriorService.dadosRecuperados(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getMinhaContaAnterior = getMinhaContaAnterior;
const rejeitarIdentidade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await identidadeService_1.IdentidadeService.rejeitar(req.params.id, userId, req.body?.motivo ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.rejeitarIdentidade = rejeitarIdentidade;
/** Arquivo do documento — a autorização (dono ou moderador) é do service. */
const baixarIdentidadeArquivo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        servirArquivo(res, await identidadeService_1.IdentidadeService.arquivo(req.params.id, userId), 'documento-identidade');
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarIdentidadeArquivo = baixarIdentidadeArquivo;
/**
 * Upload de documento da SOLICITAÇÃO de vendedor — mesmo pipeline privado.
 * Substitui o POST /imagens (bucket público) que o fluxo usava: documento de
 * identificação nunca ganha URL pública.
 */
const enviarDocumentoVendedor = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        if (!req.file) {
            res.status(400).json({ error: 'Nenhum arquivo foi enviado' });
            return;
        }
        const imagem = await imageService_1.ImageService.createDocumento({ file: req.file, userId });
        res.status(201).json({ imagem: { id: imagem.id } });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.enviarDocumentoVendedor = enviarDocumentoVendedor;
/** Arquivo de um documento da solicitação (rota já exige moderacao/gerenciar). */
const baixarDocumentoVendedor = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        servirArquivo(res, await vendedorAutorizacaoService_1.VendedorAutorizacaoService.documentoArquivo(req.params.id, req.params.docId), 'documento-vendedor');
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.baixarDocumentoVendedor = baixarDocumentoVendedor;
//# sourceMappingURL=identidade.controllers.js.map