// src/controllers/imagens.controllers.ts
import { Request, Response } from 'express';
import { ImageService } from '../services/content/imageService';
import { handleServiceError } from '../middleware/errorHandler';
import { serializeForJson } from '../utils/jsonSerializer';
import multer from 'multer';

// File signature validation is now handled in ImageService

// Set up Multer storage with enhanced security
const storage = multer.memoryStorage();

/**
 * Rejeição do fileFilter como 400 com o motivo no campo `error`: o handler
 * final de erros honra `status` e só expõe `err.message` quando não é 500.
 * Sem isto a rejeição virava "Erro interno do servidor" para quem envia.
 */
function rejeitarUpload(mensagem: string): Error {
  const err = new Error(mensagem) as Error & { status: number };
  err.status = 400;
  return err;
}

export const upload = multer({ 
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
export const uploadComprovante = multer({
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
    if (!sanitizedName) return cb(rejeitarUpload('Nome de arquivo inválido'));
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
export const createImagem = async (req: Request, res: Response): Promise<void> => {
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

    const novaImagem = await ImageService.createImage({
      file: req.file,
      userId: req.user!.id,
      baseUrl: process.env.ENDERECO_DE_REDE_DA_API
    });

    console.log('✅ Image created successfully:', novaImagem);
    
    res.status(201).json({
      message: 'Imagem criada com sucesso',
      imagem: serializeForJson(novaImagem)
    });
  } catch (error: any) {
    console.error('❌ Error:', error);
    handleServiceError(error, res);
  }
};

/**
 * Create an image row from a YouTube link (no file upload).
 * POST /imagens/video   body: { video_url }
 * Returns the same { imagem } shape as createImagem so callers can reuse the
 * existing "attach imagem_id to a post" flow.
 */
export const createVideoImagem = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Não autenticado', details: ['É necessário estar logado'] });
      return;
    }

    const videoUrl = typeof req.body?.video_url === 'string' ? req.body.video_url : '';
    const novaImagem = await ImageService.createVideoImage({
      videoUrl,
      userId: req.user!.id,
    });

    res.status(201).json({
      message: 'Vídeo adicionado com sucesso',
      imagem: serializeForJson(novaImagem),
    });
  } catch (error: any) {
    handleServiceError(error, res);
  }
};

/**
 * Get all images uploaded by a specific user
 * GET /imagens/user/:userId
 */
export const getImagensByUserId = async (req: Request, res: Response): Promise<void> => {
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

    const imagens = await ImageService.getImagesByUserId(String(req.user.id));
    res.status(200).json(serializeForJson(imagens));
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Keep old function name for backward compatibility (deprecated)
 */
export const getImagensByProdutoId = getImagensByUserId;

/**
 * Delete an image
 * DELETE /imagens/:id
 */
export const deleteImagem = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Não autenticado', details: ['É necessário estar logado'] });
      return;
    }
    const id = req.params.id; // Already a string (UUID)

    // Passar o dono do token é obrigatório: sem ele o guard de propriedade no
    // serviço era pulado e qualquer logado apagava imagem de qualquer um
    // (A3 no scan de segurança).
    await ImageService.deleteImage(id, String(req.user.id));

    res.status(200).json({ message: 'Imagem deletada com sucesso' });
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Disapprove an image (Admin only)
 * POST /imagens/:id/disapprove
 * Sets image as disapproved and hides it from all posts (on_display: false)
 */
export const disapproveImagem = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Usuário não autenticado' });
      return;
    }

    const id = req.params.id; // Already a string (UUID)
    const { reason } = req.body;

    const result = await ImageService.disapproveImage(id, String(req.user!.id), reason);

    res.status(200).json({ 
      message: 'Imagem reprovada com sucesso',
      imagem_id: id,
      hidden_from_posts: result.hiddenFromPosts,
      reason: reason || 'Content policy violation'
    });
  } catch (error) {
    handleServiceError(error, res);
  }
};

/**
 * Approve an image (Admin only)
 * POST /imagens/:id/approve
 * Marks image as approved (reverses disapproval, but doesn't restore on_display)
 */
export const approveImagem = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Usuário não autenticado' });
      return;
    }

    const id = req.params.id; // Already a string (UUID)

    await ImageService.approveImage(id, String(req.user!.id));

    res.status(200).json({ 
      message: 'Imagem aprovada com sucesso',
      imagem_id: id,
      note: 'Posts must re-link the image to display it again'
    });
  } catch (error) {
    handleServiceError(error, res);
  }
};
