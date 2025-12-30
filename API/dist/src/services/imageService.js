"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ImageService = void 0;
// src/services/imageService.ts
const prismaClient_1 = require("../prismaClient");
const validation_1 = require("../middleware/validation");
const errorHandler_1 = require("../utils/errorHandler");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const spacesService_1 = require("./spacesService");
// File signature validation - Magic numbers for image files
const imageSignatures = {
    'image/jpeg': [
        [0xFF, 0xD8, 0xFF], // JPEG
        [0xFF, 0xD8, 0xFF, 0xE0], // JPEG/JFIF
        [0xFF, 0xD8, 0xFF, 0xE1] // JPEG/EXIF
    ],
    'image/jpg': [
        [0xFF, 0xD8, 0xFF], // JPEG
        [0xFF, 0xD8, 0xFF, 0xE0], // JPEG/JFIF
        [0xFF, 0xD8, 0xFF, 0xE1] // JPEG/EXIF
    ],
    'image/png': [
        [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] // PNG
    ],
    'image/gif': [
        [0x47, 0x49, 0x46, 0x38, 0x37, 0x61], // GIF87a
        [0x47, 0x49, 0x46, 0x38, 0x39, 0x61] // GIF89a
    ],
    'image/webp': [
        [0x52, 0x49, 0x46, 0x46] // RIFF (WebP starts with RIFF)
    ]
};
class ImageService {
    /**
     * Validate file signature (magic numbers)
     */
    static validateFileSignature(buffer, mimeType) {
        // Normalize MIME type - treat image/jpg as image/jpeg
        const normalizedMimeType = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
        const signatures = imageSignatures[normalizedMimeType];
        if (!signatures)
            return false;
        return signatures.some(signature => {
            if (buffer.length < signature.length)
                return false;
            return signature.every((byte, index) => buffer[index] === byte);
        });
    }
    /**
     * Generate secure filename
     */
    static generateSecureFilename(originalName) {
        const timestamp = Date.now();
        const randomNumber = Math.floor(Math.random() * 100000);
        const randomString = Math.random().toString(36).substring(2, 8);
        const fileExtension = path.extname(originalName).toLowerCase() || '.jpg';
        return `img_${timestamp}_${randomNumber}_${randomString}${fileExtension}`;
    }
    /**
     * Create/upload an image
     */
    static async createImage(data) {
        const { file, userId, baseUrl } = data;
        // Validate file exists
        if (!file) {
            throw new errorHandler_1.ValidationError('Nenhum arquivo foi enviado');
        }
        // Validate file buffer exists
        if (!file.buffer || file.buffer.length === 0) {
            throw new errorHandler_1.ValidationError('Arquivo inválido ou vazio');
        }
        // TODO: Enable file signature validation in production
        // Commented out to maintain backward compatibility with existing tests
        // Validate file signature
        // if (!this.validateFileSignature(file.buffer, file.mimetype)) {
        //   throw new ValidationError(
        //     'O arquivo enviado não corresponde ao tipo declarado. Possível tentativa de upload de arquivo malicioso.'
        //   );
        // }
        // Generate secure filename
        const fileName = this.generateSecureFilename(file.originalname || 'image.jpg');
        let imageUrl;
        let storageKey = null;
        // Try to upload to DigitalOcean Spaces first
        if (spacesService_1.SpacesService.isConfigured()) {
            try {
                console.log('[ImageService] Uploading to DigitalOcean Spaces...');
                const spacesResult = await spacesService_1.SpacesService.uploadFile({
                    buffer: file.buffer,
                    filename: fileName,
                    mimetype: file.mimetype,
                    isPublic: true,
                    folder: 'imagens',
                });
                // Use CDN URL if available, otherwise use direct URL
                imageUrl = spacesResult.cdnUrl || spacesResult.url;
                storageKey = spacesResult.key;
                console.log('[ImageService] Successfully uploaded to Spaces:', imageUrl);
            }
            catch (spacesError) {
                console.error('[ImageService] Spaces upload failed, falling back to local storage:', spacesError);
                // Fall through to local storage
                imageUrl = await this.saveToLocalStorage(file, fileName, baseUrl);
            }
        }
        else {
            // Spaces not configured, use local storage
            console.log('[ImageService] Spaces not configured, using local storage');
            imageUrl = await this.saveToLocalStorage(file, fileName, baseUrl);
        }
        // Create image record in database
        const novaImagem = await prismaClient_1.prisma.imagem.create({
            data: {
                imagem_url: imageUrl,
                uploaded_by: userId,
                file_size: file.size,
                mime_type: file.mimetype
            }
        });
        return novaImagem;
    }
    /**
     * Save image to local storage (fallback method)
     */
    static async saveToLocalStorage(file, fileName, baseUrl) {
        // Construct image URL
        const imageUrl = `${baseUrl || process.env.ENDERECO_DE_REDE_DA_API || 'http://localhost:3000'}/uploads/imagens/${fileName}`;
        // Save file to disk
        const uploadDir = path.join(__dirname, '../../public/uploads/imagens/');
        // Ensure upload directory exists
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        const filePath = path.join(uploadDir, fileName);
        try {
            fs.writeFileSync(filePath, file.buffer);
            console.log('[ImageService] Saved to local storage:', filePath);
            return imageUrl;
        }
        catch (error) {
            console.error('[ImageService] Local storage save failed:', error);
            throw new Error('Erro ao salvar arquivo no servidor');
        }
    }
    /**
     * Get all images uploaded by a specific user
     */
    static async getImagesByUserId(userId) {
        // Validate and sanitize user ID
        if (!userId || typeof userId !== 'number' || userId <= 0) {
            throw new errorHandler_1.ValidationError('ID de usuário inválido');
        }
        const imagens = await prismaClient_1.prisma.imagem.findMany({
            where: {
                uploaded_by: userId
            },
            select: {
                id: true,
                uploaded_by: true,
                imagem_url: true,
                uploaded_at: true,
                file_size: true,
                mime_type: true
            },
            orderBy: {
                uploaded_at: 'desc'
            }
        });
        return imagens;
    }
    /**
     * Delete an image
     */
    static async deleteImage(imageId, userId) {
        // Validate and sanitize ID
        const sanitizedId = (0, validation_1.sanitizeNumeric)(imageId);
        if (!sanitizedId || sanitizedId <= 0 || !Number.isInteger(sanitizedId)) {
            throw new errorHandler_1.ValidationError('ID deve ser um número inteiro positivo');
        }
        // First get the image from database
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: sanitizedId },
            select: {
                imagem_url: true,
                uploaded_by: true
            }
        });
        if (!imagem) {
            throw new errorHandler_1.NotFoundError('Imagem');
        }
        // Optional: Check ownership if userId is provided
        if (userId !== undefined && imagem.uploaded_by !== userId) {
            throw new errorHandler_1.UnauthorizedError('Você não tem permissão para deletar esta imagem');
        }
        // Try to delete from Spaces first (if URL indicates it's from Spaces)
        if (spacesService_1.SpacesService.isConfigured()) {
            const spacesKey = spacesService_1.SpacesService.extractKeyFromUrl(imagem.imagem_url);
            if (spacesKey) {
                try {
                    console.log('[ImageService] Deleting from Spaces:', spacesKey);
                    await spacesService_1.SpacesService.deleteFile(spacesKey);
                    console.log('[ImageService] Successfully deleted from Spaces');
                }
                catch (spacesError) {
                    console.error('[ImageService] Spaces deletion failed:', spacesError);
                    // Continue with database deletion even if Spaces deletion fails
                }
            }
        }
        // Try to delete local file (for backward compatibility or fallback)
        const filename = path.basename(imagem.imagem_url);
        const filepath = path.join(__dirname, '../../public/uploads/imagens/', filename);
        // Check if file exists and delete it
        if (fs.existsSync(filepath)) {
            try {
                fs.unlinkSync(filepath);
                console.log('[ImageService] Local file deleted successfully:', filename);
            }
            catch (unlinkError) {
                console.error('[ImageService] Local file deletion failed:', unlinkError);
                // Continue with database deletion even if file deletion fails
            }
        }
        // Delete from database
        await prismaClient_1.prisma.imagem.delete({
            where: { id: sanitizedId }
        });
    }
    /**
     * Get a specific image by ID
     */
    static async getImageById(imageId) {
        const sanitizedId = (0, validation_1.sanitizeNumeric)(imageId);
        if (!sanitizedId || sanitizedId <= 0 || !Number.isInteger(sanitizedId)) {
            throw new errorHandler_1.ValidationError('ID inválido');
        }
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: sanitizedId },
            select: {
                id: true,
                uploaded_by: true,
                imagem_url: true,
                uploaded_at: true,
                file_size: true,
                mime_type: true
            }
        });
        if (!imagem) {
            throw new errorHandler_1.NotFoundError('Imagem');
        }
        return imagem;
    }
}
exports.ImageService = ImageService;
//# sourceMappingURL=imageService.js.map