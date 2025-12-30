"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteImagem = exports.getImagensByProdutoId = exports.getImagensByUserId = exports.createImagem = exports.upload = void 0;
const imageService_1 = require("../services/imageService");
const errorHandler_1 = require("../utils/errorHandler");
const multer_1 = __importDefault(require("multer"));
// File signature validation is now handled in ImageService
// Set up Multer storage with enhanced security
const storage = multer_1.default.memoryStorage();
exports.upload = (0, multer_1.default)({
    storage: storage,
    limits: {
        fileSize: 3 * 1024 * 1024, // 3MB limit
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
            return cb(new Error('Tipo de arquivo inválido. Apenas imagens são permitidas (JPEG, JPG, PNG, GIF, WebP)'));
        }
        // Sanitize and validate original filename
        const originalName = file.originalname || '';
        const sanitizedName = originalName.replace(/[^a-zA-Z0-9.\-_]/g, '');
        if (!sanitizedName || sanitizedName.length === 0) {
            return cb(new Error('Nome de arquivo inválido'));
        }
        // Check file extension
        const fileExtension = sanitizedName.split('.').pop()?.toLowerCase();
        const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
        if (!fileExtension || !allowedExtensions.includes(fileExtension)) {
            return cb(new Error('Extensão de arquivo inválida. Use: jpg, jpeg, png, gif, webp'));
        }
        // Additional security: check for suspicious patterns in filename
        const suspiciousPatterns = [
            /\.php$/i, /\.asp$/i, /\.jsp$/i, /\.js$/i, /\.html$/i, /\.htm$/i,
            /\.exe$/i, /\.bat$/i, /\.cmd$/i, /\.scr$/i, /\.com$/i, /\.pif$/i,
            /\.svg$/i // SVG can contain scripts
        ];
        if (suspiciousPatterns.some(pattern => pattern.test(originalName))) {
            return cb(new Error('Tipo de arquivo não permitido por motivos de segurança'));
        }
        cb(null, true);
    }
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
            imagem: {
                id: novaImagem.id,
                uploaded_by: novaImagem.uploaded_by,
                imagem_url: novaImagem.imagem_url
            }
        });
    }
    catch (error) {
        console.error('❌ Error:', error);
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.createImagem = createImagem;
/**
 * Get all images uploaded by a specific user
 * GET /imagens/user/:userId
 */
const getImagensByUserId = async (req, res) => {
    try {
        const userId = parseInt(req.params.userId, 10);
        const imagens = await imageService_1.ImageService.getImagesByUserId(userId);
        res.status(200).json(imagens);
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
        const id = parseInt(req.params.id);
        await imageService_1.ImageService.deleteImage(id);
        res.status(200).json({ message: 'Imagem deletada com sucesso' });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.deleteImagem = deleteImagem;
//# sourceMappingURL=imagens.controllers.js.map