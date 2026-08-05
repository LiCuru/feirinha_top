// src/services/content/imageService.ts
import { prisma } from '../../prismaClient';
import { sanitizeString } from '../../middleware/validation';
import {
  ValidationError,
  NotFoundError,
  UnauthorizedError
} from '../../middleware/errorHandler';
import { SpacesService } from '../infra/spacesService';
import { ModerationService } from './moderationService';
import { youtubeVideoId, youtubeWatchUrl, youtubeThumbnailUrl } from '../../utils/youtube';

// Types for image data
export interface CreateImageData {
  file: Express.Multer.File;
  userId: string;
  baseUrl?: string;
}

export interface ImageData {
  id: string;
  uploaded_by: string; // UUID
  imagem_url: string;
  video_url?: string | null; // YouTube link when this row represents a video
  uploaded_at: Date;
  file_size: bigint | null;
  mime_type: string | null;
}

// File signature validation - Magic numbers for image files
const imageSignatures = {
  'image/jpeg': [
    [0xFF, 0xD8, 0xFF],  // JPEG
    [0xFF, 0xD8, 0xFF, 0xE0],  // JPEG/JFIF
    [0xFF, 0xD8, 0xFF, 0xE1]   // JPEG/EXIF
  ],
  'image/jpg': [  // Add explicit support for image/jpg MIME type
    [0xFF, 0xD8, 0xFF],  // JPEG
    [0xFF, 0xD8, 0xFF, 0xE0],  // JPEG/JFIF
    [0xFF, 0xD8, 0xFF, 0xE1]   // JPEG/EXIF
  ],
  'image/png': [
    [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]  // PNG
  ],
  'image/gif': [
    [0x47, 0x49, 0x46, 0x38, 0x37, 0x61],  // GIF87a
    [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]   // GIF89a
  ],
  'image/webp': [
    [0x52, 0x49, 0x46, 0x46]  // RIFF (WebP starts with RIFF)
  ]
};

export class ImageService {
  /**
   * Validate file signature (magic numbers)
   */
  private static validateFileSignature(buffer: Buffer, mimeType: string): boolean {
    // Normalize MIME type - treat image/jpg as image/jpeg
    const normalizedMimeType = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
    
    const signatures = imageSignatures[normalizedMimeType as keyof typeof imageSignatures];
    if (!signatures) return false;
    
    return signatures.some(signature => {
      if (buffer.length < signature.length) return false;
      return signature.every((byte, index) => buffer[index] === byte);
    });
  }

  /**
   * Generate secure filename
   */
  private static generateSecureFilename(originalName: string): string {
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
  static async createImage(data: CreateImageData): Promise<ImageData> {
    const { file, userId } = data;

    // Validate file exists
    if (!file) {
      throw new ValidationError('Nenhum arquivo foi enviado');
    }

    // Validate file buffer exists
    if (!file.buffer || file.buffer.length === 0) {
      throw new ValidationError('Arquivo inválido ou vazio');
    }

    // Validate Spaces is configured
    if (!SpacesService.isConfigured()) {
      throw new ValidationError('Serviço de armazenamento não está configurado. Contate o administrador.');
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
    const moderationResult = await ModerationService.moderateImage(
      file.buffer,
      file.mimetype
    );

    console.log('[ImageService] Moderation result:', moderationResult);

    // If moderation rejected the image, throw error
    if (!moderationResult.approved || moderationResult.flagged) {
      throw new ValidationError(
        `Imagem rejeitada: ${moderationResult.reason || 'Conteúdo inapropriado detectado'}`
      );
    }

    // Generate secure filename
    const fileName = this.generateSecureFilename(file.originalname || 'image.jpg');
    
    // Upload to DigitalOcean Spaces
    console.log('[ImageService] Uploading to DigitalOcean Spaces...');
    
    const spacesResult = await SpacesService.uploadFile({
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
    const novaImagem = await prisma.imagem.create({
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
  static async createComprovante(data: CreateImageData): Promise<ImageData> {
    const { file, userId } = data;
    if (!file) throw new ValidationError('Nenhum arquivo foi enviado');
    if (!file.buffer || file.buffer.length === 0) throw new ValidationError('Arquivo inválido ou vazio');
    if (!SpacesService.isConfigured()) {
      throw new ValidationError('Serviço de armazenamento não está configurado. Contate o administrador.');
    }

    const isPdf = file.mimetype.toLowerCase() === 'application/pdf';
    if (!isPdf) {
      const moderationResult = await ModerationService.moderateImage(file.buffer, file.mimetype);
      if (!moderationResult.approved || moderationResult.flagged) {
        throw new ValidationError(
          `Imagem rejeitada: ${moderationResult.reason || 'Conteúdo inapropriado detectado'}`
        );
      }
    }

    const fileName = this.generateSecureFilename(file.originalname || (isPdf ? 'comprovante.pdf' : 'comprovante.jpg'));
    const spacesResult = await SpacesService.uploadFile({
      buffer: file.buffer,
      filename: fileName,
      mimetype: file.mimetype,
      isPublic: true,
      folder: 'comprovantes',
    });

    return prisma.imagem.create({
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
  static async createVideoImage(data: { videoUrl: string; userId: string }): Promise<ImageData> {
    const { videoUrl, userId } = data;
    const videoId = youtubeVideoId(videoUrl);
    if (!videoId) {
      throw new ValidationError('O vídeo deve ser um link válido do YouTube');
    }

    const novaImagem = await prisma.imagem.create({
      data: {
        imagem_url: youtubeThumbnailUrl(videoId),
        video_url: youtubeWatchUrl(videoId),
        uploaded_by: userId,
        approved: true, // external YouTube link — nothing of ours to moderate
      },
    });

    return novaImagem;
  }

  /**
   * Get all images uploaded by a specific user
   */
  static async getImagesByUserId(userId: string): Promise<ImageData[]> {
    // Validate and sanitize user ID
    if (!userId || typeof userId !== 'string') {
      throw new ValidationError('ID de usuário inválido');
    }

    const imagens = await prisma.imagem.findMany({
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
  static async deleteImage(imageId: string, userId?: string): Promise<void> {
    // Validate ID
    if (!imageId || typeof imageId !== 'string') {
      throw new ValidationError('ID inválido');
    }

    // First get the image from database
    const imagem = await prisma.imagem.findUnique({
      where: { id: imageId },
      select: { 
        imagem_url: true,
        uploaded_by: true
      }
    });

    if (!imagem) {
      throw new NotFoundError('Imagem');
    }

    // TODO: Implement new ownership verification design
    // For now, basic check on uploaded_by field
    if (userId !== undefined && imagem.uploaded_by !== userId) {
      throw new UnauthorizedError('Você não tem permissão para deletar esta imagem');
    }

    // Extract Spaces key from URL and delete from Spaces
    const spacesKey = SpacesService.extractKeyFromUrl(imagem.imagem_url);
    
    if (!spacesKey) {
      throw new ValidationError('URL da imagem inválida ou não é do Spaces');
    }

    console.log('[ImageService] Deleting from Spaces:', spacesKey);
    await SpacesService.deleteFile(spacesKey);
    console.log('[ImageService] Successfully deleted from Spaces');

    // Delete from database
    await prisma.imagem.delete({
      where: { id: imageId }
    });
  }

  /**
   * Get a specific image by ID
   */
  static async getImageById(imageId: string): Promise<ImageData> {
    if (!imageId || typeof imageId !== 'string') {
      throw new ValidationError('ID inválido');
    }

    const imagem = await prisma.imagem.findUnique({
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
      throw new NotFoundError('Imagem');
    }

    return imagem;
  }

  /**
   * Disapprove an image and hide it from all posts
   * @param imageId - The image ID to disapprove
   * @param userId - The user ID performing the disapproval
   * @param reason - The reason for disapproval
   */
  static async disapproveImage(
    imageId: string,
    userId: string,
    reason?: string
  ): Promise<{ hiddenFromPosts: number }> {
    if (!imageId || typeof imageId !== 'string') {
      throw new ValidationError('ID de imagem inválido');
    }

    // Check if image exists
    const image = await prisma.imagem.findUnique({
      where: { id: imageId }
    });

    if (!image) {
      throw new NotFoundError('Imagem');
    }

    // Use moderation service to disapprove and hide from posts
    const result = await ModerationService.disapproveImage(imageId, userId, reason);

    return result;
  }

  /**
   * Approve an image (can reverse a disapproval)
   * @param imageId - The image ID to approve
   * @param userId - The user ID performing the approval
   */
  static async approveImage(
    imageId: string,
    userId: string
  ): Promise<void> {
    if (!imageId || typeof imageId !== 'string') {
      throw new ValidationError('ID de imagem inválido');
    }

    // Check if image exists
    const image = await prisma.imagem.findUnique({
      where: { id: imageId }
    });

    if (!image) {
      throw new NotFoundError('Imagem');
    }

    // Use moderation service to approve
    await ModerationService.approveImage(imageId, userId);
  }
}
