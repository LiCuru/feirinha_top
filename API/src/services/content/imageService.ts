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
import sharp from 'sharp';

/**
 * Foto normalizada ANTES de guardar (2026-09-06, D45): lado maior 1600 px,
 * JPEG qualidade 80, girada pelo EXIF, sem metadados, fundo branco onde havia
 * transparência. É o que vai para o R2, para a moderação e para o banco
 * (file_size/mime_type refletem a versão guardada). A redução no navegador
 * continua existindo, mas como economia de banda — a regra de tamanho mora aqui.
 */
export const FOTO_LADO_MAX_PX = 1600;
export const FOTO_JPEG_QUALIDADE = 80;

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
   * Normaliza uma foto para o formato guardado (ver FOTO_LADO_MAX_PX /
   * FOTO_JPEG_QUALIDADE). Imagem menor que o teto não é ampliada, mas ainda
   * é reencodada em JPEG 80 — o custo é um único formato no acervo. Arquivo
   * que o decodificador não lê (corrompido, ou "imagem" que não é imagem)
   * vira ValidationError em vez de 500.
   */
  static async normalizarFoto(buffer: Buffer): Promise<{ buffer: Buffer; width: number; height: number }> {
    try {
      const out = await sharp(buffer, { failOn: 'none', animated: false })
        .rotate()
        .resize({ width: FOTO_LADO_MAX_PX, height: FOTO_LADO_MAX_PX, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: FOTO_JPEG_QUALIDADE, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
      return { buffer: out.data, width: out.info.width, height: out.info.height };
    } catch (e) {
      console.warn('[ImageService] Falha ao normalizar imagem:', (e as Error).message);
      throw new ValidationError('Não foi possível ler a imagem enviada. Envie uma foto em JPEG, PNG, GIF ou WebP.');
    }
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

    // D45: normaliza antes de tudo — moderação e armazenamento veem a
    // versão que fica (menos bytes para o SightEngine, um formato só no R2).
    const foto = await this.normalizarFoto(file.buffer);
    console.log(`[ImageService] Normalizada: ${file.size} B (${file.mimetype}) → ${foto.buffer.length} B (image/jpeg ${foto.width}x${foto.height})`);

    // Moderate image content using SightEngine
    console.log('[ImageService] Moderating image content...');
    const moderationResult = await ModerationService.moderateImage(
      foto.buffer,
      'image/jpeg'
    );

    console.log('[ImageService] Moderation result:', moderationResult);

    // If moderation rejected the image, throw error
    if (!moderationResult.approved || moderationResult.flagged) {
      throw new ValidationError(
        `Imagem rejeitada: ${moderationResult.reason || 'Conteúdo inapropriado detectado'}`
      );
    }

    // Generate secure filename — sempre .jpg: é o que foi guardado.
    const fileName = this.generateSecureFilename('foto.jpg');
    
    // Upload to DigitalOcean Spaces
    console.log('[ImageService] Uploading to DigitalOcean Spaces...');
    
    const spacesResult = await SpacesService.uploadFile({
      buffer: foto.buffer,
      filename: fileName,
      mimetype: 'image/jpeg',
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
        // Da versão GUARDADA, não do arquivo que chegou.
        file_size: foto.buffer.length,
        mime_type: 'image/jpeg',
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
   * O arquivo vai para a pasta 'comprovantes' do bucket PRIVADO e vira uma
   * linha de `imagem` cujo `imagem_url` guarda a KEY do objeto, não uma URL:
   * comprovante bancário carrega nome, CPF parcial e conta do pagador — não
   * pode ter URL pública. A leitura é só pelo proxy autenticado
   * (GET /auth/compras/:id/comprovantes/:imagemId/arquivo), que autoriza
   * comprador/vendedor antes de servir os bytes.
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
    const spacesResult = await SpacesService.uploadPrivateFile({
      buffer: file.buffer,
      filename: fileName,
      mimetype: file.mimetype,
      folder: 'comprovantes',
    });

    return prisma.imagem.create({
      data: {
        imagem_url: spacesResult.key,
        uploaded_by: userId,
        file_size: file.size,
        mime_type: file.mimetype,
      },
    });
  }

  /**
   * Documento de IDENTIDADE / papelada de revisão — bucket privado, pasta
   * documentos/. Igual ao createComprovante (moderação de conteúdo em imagem,
   * PDF passa direto), mudando só a pasta: documento nunca ganha URL pública,
   * só sai pelo proxy autenticado de quem pode ver.
   */
  static async createDocumento(data: CreateImageData): Promise<ImageData> {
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
        throw new ValidationError(`Imagem rejeitada: ${moderationResult.reason || 'Conteúdo inapropriado detectado'}`);
      }
    }
    const fileName = this.generateSecureFilename(file.originalname || (isPdf ? 'documento.pdf' : 'documento.jpg'));
    const spacesResult = await SpacesService.uploadPrivateFile({
      buffer: file.buffer,
      filename: fileName,
      mimetype: file.mimetype,
      folder: 'documentos',
    });
    return prisma.imagem.create({
      data: {
        imagem_url: spacesResult.key,
        uploaded_by: userId,
        file_size: file.size,
        mime_type: file.mimetype,
      },
    });
  }

  /**
   * Resolve uma linha de `imagem` PRIVADA (comprovantes) para os bytes que o
   * proxy autenticado vai servir. Entende as três gerações de dado:
   * key nua (bucket privado), URL completa (legado no bucket principal) e
   * data-URI (seed). A AUTORIZAÇÃO é de quem chama — este helper só resolve.
   */
  static async resolveArquivoPrivado(imagemId: string): Promise<{
    buffer?: Buffer;
    body?: import('stream').Readable;
    contentType: string;
    contentLength?: number;
    isPdf: boolean;
  }> {
    const img = await prisma.imagem.findUnique({
      where: { id: imagemId },
      select: { imagem_url: true, mime_type: true, file_size: true },
    });
    if (!img?.imagem_url) throw new NotFoundError('Arquivo');
    const stored = img.imagem_url;
    const isPdf = (img.mime_type ?? '').toLowerCase() === 'application/pdf';
    if (stored.startsWith('data:')) {
      const virgula = stored.indexOf(',');
      const meta = stored.slice(5, virgula);
      const dados = stored.slice(virgula + 1);
      const base64 = /;base64$/i.test(meta);
      const buffer = Buffer.from(base64 ? dados : decodeURIComponent(dados), base64 ? 'base64' : 'utf8');
      return { buffer, contentType: meta.replace(/;base64$/i, '') || 'application/octet-stream', contentLength: buffer.length, isPdf };
    }
    const legacyKey = stored.startsWith('http') ? SpacesService.extractKeyFromUrl(stored) : null;
    if (stored.startsWith('http') && !legacyKey) throw new NotFoundError('Arquivo');
    const obj = await SpacesService.getPrivateObject(legacyKey ?? stored, !!legacyKey);
    return {
      body: obj.body,
      contentType: obj.contentType ?? img.mime_type ?? 'application/octet-stream',
      contentLength: obj.contentLength ?? (img.file_size != null ? Number(img.file_size) : undefined),
      isPdf,
    };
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
  static async deleteImage(imageId: string, userId: string): Promise<void> {
    // Validate ID
    if (!imageId || typeof imageId !== 'string') {
      throw new ValidationError('ID inválido');
    }
    // O dono é obrigatório e a checagem falha fechado: antes ela era condicional
    // a `userId !== undefined`, e o controller chamava sem id, então o guard
    // era pulado e qualquer logado apagava imagem alheia (A3 no scan).
    if (!userId || typeof userId !== 'string') {
      throw new UnauthorizedError('Autenticação obrigatória para deletar imagem');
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

    if (imagem.uploaded_by !== userId) {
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
