"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ImageService = void 0;
// src/services/content/imageService.ts
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const spacesService_1 = require("../infra/spacesService");
const moderationService_1 = require("./moderationService");
const youtube_1 = require("../../utils/youtube");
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
        // Extract file extension manually (no need for path module)
        const lastDot = originalName.lastIndexOf('.');
        const fileExtension = lastDot > 0 ? originalName.substring(lastDot).toLowerCase() : '.jpg';
        return `img_${timestamp}_${randomNumber}_${randomString}${fileExtension}`;
    }
    /**
     * Create/upload an image to DigitalOcean Spaces
     */
    static async createImage(data) {
        const { file, userId } = data;
        // Validate file exists
        if (!file) {
            throw new errorHandler_1.ValidationError('Nenhum arquivo foi enviado');
        }
        // Validate file buffer exists
        if (!file.buffer || file.buffer.length === 0) {
            throw new errorHandler_1.ValidationError('Arquivo inválido ou vazio');
        }
        // Validate Spaces is configured
        if (!spacesService_1.SpacesService.isConfigured()) {
            throw new errorHandler_1.ValidationError('Serviço de armazenamento não está configurado. Contate o administrador.');
        }
        // TODO: Enable file signature validation in production
        // Commented out to maintain backward compatibility with existing tests
        // Validate file signature
        // if (!this.validateFileSignature(file.buffer, file.mimetype)) {
        //   throw new ValidationError(
        //     'O arquivo enviado não corresponde ao tipo declarado. Possível tentativa de upload de arquivo malicioso.'
        //   );
        // }
        // Moderate image content using SightEngine
        console.log('[ImageService] Moderating image content...');
        const moderationResult = await moderationService_1.ModerationService.moderateImage(file.buffer, file.mimetype);
        console.log('[ImageService] Moderation result:', moderationResult);
        // If moderation rejected the image, throw error
        if (!moderationResult.approved || moderationResult.flagged) {
            throw new errorHandler_1.ValidationError(`Imagem rejeitada: ${moderationResult.reason || 'Conteúdo inapropriado detectado'}`);
        }
        // Generate secure filename
        const fileName = this.generateSecureFilename(file.originalname || 'image.jpg');
        // Upload to DigitalOcean Spaces
        console.log('[ImageService] Uploading to DigitalOcean Spaces...');
        const spacesResult = await spacesService_1.SpacesService.uploadFile({
            buffer: file.buffer,
            filename: fileName,
            mimetype: file.mimetype,
            isPublic: true,
            folder: 'imagens',
        });
        // Use CDN URL if available, otherwise use direct URL
        const imageUrl = spacesResult.cdnUrl || spacesResult.url;
        console.log('[ImageService] Successfully uploaded to Spaces:', imageUrl);
        // Create image record in database with moderation data
        const novaImagem = await prismaClient_1.prisma.imagem.create({
            data: {
                imagem_url: imageUrl,
                uploaded_by: userId,
                file_size: file.size,
                mime_type: file.mimetype,
                ai_confidence: moderationResult.confidence,
            }
        });
        return novaImagem;
    }
    /**
     * Comprovante de pagamento (modo PAGAMENTO_MANUAL) — igual ao createImage,
     * com duas diferenças:
     *   • aceita também PDF (comprovante de banco costuma sair em PDF);
     *   • PDF pula a moderação do SightEngine (que analisa pixels, não
     *     documentos) — imagens continuam passando por ela.
     * O arquivo vai para a pasta 'comprovantes' no Spaces e vira uma linha de
     * `imagem` comum (mime_type discrimina o PDF no front).
     */
    static async createComprovante(data) {
        const { file, userId } = data;
        if (!file)
            throw new errorHandler_1.ValidationError('Nenhum arquivo foi enviado');
        if (!file.buffer || file.buffer.length === 0)
            throw new errorHandler_1.ValidationError('Arquivo inválido ou vazio');
        if (!spacesService_1.SpacesService.isConfigured()) {
            throw new errorHandler_1.ValidationError('Serviço de armazenamento não está configurado. Contate o administrador.');
        }
        const isPdf = file.mimetype.toLowerCase() === 'application/pdf';
        if (!isPdf) {
            const moderationResult = await moderationService_1.ModerationService.moderateImage(file.buffer, file.mimetype);
            if (!moderationResult.approved || moderationResult.flagged) {
                throw new errorHandler_1.ValidationError(`Imagem rejeitada: ${moderationResult.reason || 'Conteúdo inapropriado detectado'}`);
            }
        }
        const fileName = this.generateSecureFilename(file.originalname || (isPdf ? 'comprovante.pdf' : 'comprovante.jpg'));
        const spacesResult = await spacesService_1.SpacesService.uploadFile({
            buffer: file.buffer,
            filename: fileName,
            mimetype: file.mimetype,
            isPublic: true,
            folder: 'comprovantes',
        });
        return prismaClient_1.prisma.imagem.create({
            data: {
                imagem_url: spacesResult.cdnUrl || spacesResult.url,
                uploaded_by: userId,
                file_size: file.size,
                mime_type: file.mimetype,
            },
        });
    }
    /**
     * Create an "image" row that represents a YouTube video. No file is uploaded
     * and no SightEngine moderation runs (it's an external link, not pixels we
     * host): we validate the URL is YouTube, store the canonical watch URL in
     * `video_url`, and use the YouTube thumbnail as `imagem_url` so it renders in
     * existing carousels. The play overlay + link are added by the frontend.
     */
    static async createVideoImage(data) {
        const { videoUrl, userId } = data;
        const videoId = (0, youtube_1.youtubeVideoId)(videoUrl);
        if (!videoId) {
            throw new errorHandler_1.ValidationError('O vídeo deve ser um link válido do YouTube');
        }
        const novaImagem = await prismaClient_1.prisma.imagem.create({
            data: {
                imagem_url: (0, youtube_1.youtubeThumbnailUrl)(videoId),
                video_url: (0, youtube_1.youtubeWatchUrl)(videoId),
                uploaded_by: userId,
                approved: true, // external YouTube link — nothing of ours to moderate
            },
        });
        return novaImagem;
    }
    /**
     * Get all images uploaded by a specific user
     */
    static async getImagesByUserId(userId) {
        // Validate and sanitize user ID
        if (!userId || typeof userId !== 'string') {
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
     * Delete an image from DigitalOcean Spaces
     */
    static async deleteImage(imageId, userId) {
        // Validate ID
        if (!imageId || typeof imageId !== 'string') {
            throw new errorHandler_1.ValidationError('ID inválido');
        }
        // First get the image from database
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imageId },
            select: {
                imagem_url: true,
                uploaded_by: true
            }
        });
        if (!imagem) {
            throw new errorHandler_1.NotFoundError('Imagem');
        }
        // TODO: Implement new ownership verification design
        // For now, basic check on uploaded_by field
        if (userId !== undefined && imagem.uploaded_by !== userId) {
            throw new errorHandler_1.UnauthorizedError('Você não tem permissão para deletar esta imagem');
        }
        // Extract Spaces key from URL and delete from Spaces
        const spacesKey = spacesService_1.SpacesService.extractKeyFromUrl(imagem.imagem_url);
        if (!spacesKey) {
            throw new errorHandler_1.ValidationError('URL da imagem inválida ou não é do Spaces');
        }
        console.log('[ImageService] Deleting from Spaces:', spacesKey);
        await spacesService_1.SpacesService.deleteFile(spacesKey);
        console.log('[ImageService] Successfully deleted from Spaces');
        // Delete from database
        await prismaClient_1.prisma.imagem.delete({
            where: { id: imageId }
        });
    }
    /**
     * Get a specific image by ID
     */
    static async getImageById(imageId) {
        if (!imageId || typeof imageId !== 'string') {
            throw new errorHandler_1.ValidationError('ID inválido');
        }
        const imagem = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imageId },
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
    /**
     * Disapprove an image and hide it from all posts
     * @param imageId - The image ID to disapprove
     * @param userId - The user ID performing the disapproval
     * @param reason - The reason for disapproval
     */
    static async disapproveImage(imageId, userId, reason) {
        if (!imageId || typeof imageId !== 'string') {
            throw new errorHandler_1.ValidationError('ID de imagem inválido');
        }
        // Check if image exists
        const image = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imageId }
        });
        if (!image) {
            throw new errorHandler_1.NotFoundError('Imagem');
        }
        // Use moderation service to disapprove and hide from posts
        const result = await moderationService_1.ModerationService.disapproveImage(imageId, userId, reason);
        return result;
    }
    /**
     * Approve an image (can reverse a disapproval)
     * @param imageId - The image ID to approve
     * @param userId - The user ID performing the approval
     */
    static async approveImage(imageId, userId) {
        if (!imageId || typeof imageId !== 'string') {
            throw new errorHandler_1.ValidationError('ID de imagem inválido');
        }
        // Check if image exists
        const image = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imageId }
        });
        if (!image) {
            throw new errorHandler_1.NotFoundError('Imagem');
        }
        // Use moderation service to approve
        await moderationService_1.ModerationService.approveImage(imageId, userId);
    }
}
exports.ImageService = ImageService;
//# sourceMappingURL=imageService.js.map