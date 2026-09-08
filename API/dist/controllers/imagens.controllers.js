"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.approveImagem = exports.disapproveImagem = exports.deleteImagem = exports.getImagensByProdutoId = exports.getImagensByUserId = exports.createVideoImagem = exports.createImagem = exports.uploadComprovante = exports.upload = void 0;
const imageService_1 = require("../services/content/imageService");
const errorHandler_1 = require("../middleware/errorHandler");
const jsonSerializer_1 = require("../utils/jsonSerializer");
const multer_1 = __importDefault(require("multer"));
// File signature validation is now handled in ImageService
// Set up Multer storage with enhanced security
const storage = multer_1.default.memoryStorage();
/**
 * Rejeição do fileFilter como 400 com o motivo no campo `error`: o handler
 * final de erros honra `status` e só expõe `err.message` quando não é 500.
 * Sem isto a rejeição virava "Erro interno do servidor" para quem envia.
 */
function rejeitarUpload(mensagem) {
    const err = new Error(mensagem);
    err.status = 400;
    return err;
}
exports.upload = (0, multer_1.default)({
    storage: storage,
    limits: {
        // 10 MB: teto de segurança para o ORIGINAL em trânsito. O que fica guardado
        // é a versão normalizada pelo ImageService (1600 px, JPEG 80), bem menor.
        fileSize: 10 * 1024 * 1024,
        files: 1, // Only allow 1 file at a time
        fieldNameSize: 50, // Limit field name size
        fieldSize: 1024 * 1024, // 1MB limit for field values
        fields: 10 // Limit number of fields
    },
    fileFilter: (req, file, cb) => {
        // Strict MIME type validation
        const allowedMimeTypes = [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/gif',
            'image/webp'
        ];
        // Check MIME type
        if (!allowedMimeTypes.includes(file.mimetype.toLowerCase())) {
            return cb(rejeitarUpload('Tipo de arquivo inválido. Apenas imagens são permitidas (JPEG, JPG, PNG, GIF, WebP)'));
        }
        // Sanitize and validate original filename
        const originalName = file.originalname || '';
        const sanitizedName = originalName.replace(/[^a-zA-Z0-9.\-_]/g, '');
        if (!sanitizedName || sanitizedName.length === 0) {
            return cb(rejeitarUpload('Nome de arquivo inválido'));
        }
        // Check file extension
        const fileExtension = sanitizedName.split('.').pop()?.toLowerCase();
        const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
        if (!fileExtension || !allowedExtensions.includes(fileExtension)) {
            return cb(rejeitarUpload('Extensão de arquivo inválida. Use: jpg, jpeg, png, gif, webp'));
        }
        // Additional security: check for suspicious patterns in filename
        const suspiciousPatterns = [
            /\.php$/i, /\.asp$/i, /\.jsp$/i, /\.js$/i, /\.html$/i, /\.htm$/i,
            /\.exe$/i, /\.bat$/i, /\.cmd$/i, /\.scr$/i, /\.com$/i, /\.pif$/i,
            /\.svg$/i // SVG can contain scripts
        ];
        if (suspiciousPatterns.some(pattern => pattern.test(originalName))) {
            return cb(rejeitarUpload('Tipo de arquivo não permitido por motivos de segurança'));
        }
        cb(null, true);
    }
});
/**
 * Upload de comprovante de pagamento (modo PAGAMENTO_MANUAL): mesmo perfil do
 * `upload` acima, mais PDF — comprovante de banco costuma sair em PDF. O SVG
 * continua bloqueado (scripts embutidos); as demais checagens são idênticas.
 */
exports.uploadComprovante = (0, multer_1.default)({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024, // 5MB — PDFs de banco são maiores que fotos
        files: 1,
        fieldNameSize: 50,
        fieldSize: 1024 * 1024,
        fields: 10,
    },
    fileFilter: (req, file, cb) => {
        const allowedMimeTypes = [
            'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf',
        ];
        if (!allowedMimeTypes.includes(file.mimetype.toLowerCase())) {
            return cb(rejeitarUpload('Tipo de arquivo inválido. Envie uma imagem (JPEG, PNG, GIF, WebP) ou PDF'));
        }
        const sanitizedName = (file.originalname || '').replace(/[^a-zA-Z0-9.\-_]/g, '');
        if (!sanitizedName)
            return cb(rejeitarUpload('Nome de arquivo inválido'));
        const fileExtension = sanitizedName.split('.').pop()?.toLowerCase();
        if (!fileExtension || !['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf'].includes(fileExtension)) {
            return cb(rejeitarUpload('Extensão de arquivo inválida. Use: jpg, jpeg, png, gif, webp, pdf'));
        }
        const suspiciousPatterns = [
            /\.php$/i, /\.asp$/i, /\.jsp$/i, /\.js$/i, /\.html$/i, /\.htm$/i,
            /\.exe$/i, /\.bat$/i, /\.cmd$/i, /\.scr$/i, /\.com$/i, /\.pif$/i, /\.svg$/i,
        ];
        if (suspiciousPatterns.some((pattern) => pattern.test(file.originalname || ''))) {
            return cb(rejeitarUpload('Tipo de arquivo não permitido por motivos de segurança'));
        }
        cb(null, true);
    },
});
/**
 * Upload/create a new image
 * POST /imagens
 */
const createImagem = async (req, res) => {
    console.log('=== IMAGE UPLOAD DEBUG START ===');
    console.log('Upload working directory:', process.cwd());
    console.log('Request file:', req.file ? {
        fieldname: req.file.fieldname,
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        buffer_length: req.file.buffer?.length
    } : 'NO FILE');
    console.log('Request body:', req.body);
    // Validate file upload
    if (!req.file) {
        console.log('❌ No file uploaded');
        res.status(400).json({
            error: 'Nenhum arquivo foi enviado.',
            details: ['Nenhum arquivo foi enviado para upload']
        });
        return;
    }
    try {
        // Require authenticated user (route uses authenticateSession)
        if (!req.user) {
            res.status(401).json({
                error: 'Não autenticado',
                details: ['É necessário estar logado para enviar imagens']
            });
            return;
        }
        const novaImagem = await imageService_1.ImageService.createImage({
            file: req.file,
            userId: req.user.id,
            baseUrl: process.env.ENDERECO_DE_REDE_DA_API
        });
        console.log('✅ Image created successfully:', novaImagem);
        res.status(201).json({
            message: 'Imagem criada com sucesso',
            imagem: (0, jsonSerializer_1.serializeForJson)(novaImagem)
        });
    }
    catch (error) {
        console.error('❌ Error:', error);
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.createImagem = createImagem;
/**
 * Create an image row from a YouTube link (no file upload).
 * POST /imagens/video   body: { video_url }
 * Returns the same { imagem } shape as createImagem so callers can reuse the
 * existing "attach imagem_id to a post" flow.
 */
const createVideoImagem = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado', details: ['É necessário estar logado'] });
            return;
        }
        const videoUrl = typeof req.body?.video_url === 'string' ? req.body.video_url : '';
        const novaImagem = await imageService_1.ImageService.createVideoImage({
            videoUrl,
            userId: req.user.id,
        });
        res.status(201).json({
            message: 'Vídeo adicionado com sucesso',
            imagem: (0, jsonSerializer_1.serializeForJson)(novaImagem),
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.createVideoImagem = createVideoImagem;
/**
 * Get all images uploaded by a specific user
 * GET /imagens/user/:userId
 */
const getImagensByUserId = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado', details: ['É necessário estar logado'] });
            return;
        }
        // Só as próprias imagens: o :userId da rota tem de ser o do token. Isto
        // impede que um logado liste os uploads (inclusive as keys de comprovante
        // e documento privados) de outra pessoa. Ver A2 no scan de segurança.
        if (req.params.userId !== String(req.user.id)) {
            res.status(403).json({ error: 'Acesso negado', details: ['Você só pode listar as próprias imagens'] });
            return;
        }
        const imagens = await imageService_1.ImageService.getImagesByUserId(String(req.user.id));
        res.status(200).json((0, jsonSerializer_1.serializeForJson)(imagens));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getImagensByUserId = getImagensByUserId;
/**
 * Keep old function name for backward compatibility (deprecated)
 */
exports.getImagensByProdutoId = exports.getImagensByUserId;
/**
 * Delete an image
 * DELETE /imagens/:id
 */
const deleteImagem = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado', details: ['É necessário estar logado'] });
            return;
        }
        const id = req.params.id; // Already a string (UUID)
        // Passar o dono do token é obrigatório: sem ele o guard de propriedade no
        // serviço era pulado e qualquer logado apagava imagem de qualquer um
        // (A3 no scan de segurança).
        await imageService_1.ImageService.deleteImage(id, String(req.user.id));
        res.status(200).json({ message: 'Imagem deletada com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.deleteImagem = deleteImagem;
/**
 * Disapprove an image (Admin only)
 * POST /imagens/:id/disapprove
 * Sets image as disapproved and hides it from all posts (on_display: false)
 */
const disapproveImagem = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const id = req.params.id; // Already a string (UUID)
        const { reason } = req.body;
        const result = await imageService_1.ImageService.disapproveImage(id, String(req.user.id), reason);
        res.status(200).json({
            message: 'Imagem reprovada com sucesso',
            imagem_id: id,
            hidden_from_posts: result.hiddenFromPosts,
            reason: reason || 'Content policy violation'
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.disapproveImagem = disapproveImagem;
/**
 * Approve an image (Admin only)
 * POST /imagens/:id/approve
 * Marks image as approved (reverses disapproval, but doesn't restore on_display)
 */
const approveImagem = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const id = req.params.id; // Already a string (UUID)
        await imageService_1.ImageService.approveImage(id, String(req.user.id));
        res.status(200).json({
            message: 'Imagem aprovada com sucesso',
            imagem_id: id,
            note: 'Posts must re-link the image to display it again'
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.approveImagem = approveImagem;
//# sourceMappingURL=imagens.controllers.js.map