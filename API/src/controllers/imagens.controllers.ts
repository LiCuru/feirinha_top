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
function rejeitarUpload(mensagem: string, file?: Express.Multer.File): Error {
  // Antes a recusa era muda: a pessoa via "não consegui enviar a imagem" e o
  // log não registrava nada (o multer roda antes do controller). Agora fica
  // o motivo, o nome, o tipo declarado e o tamanho, sem o conteúdo.
  if (file) {
    console.warn(`[Upload] recusado: ${mensagem} — "${file.originalname}" (${file.mimetype}, ${file.size ?? '?'} B)`);
  }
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
    // O que vale é o CONTEÚDO: o ImageService reabre o arquivo no sharp e só
    // guarda a versão reencodada em JPEG — um arquivo que não é imagem cai
    // lá com erro claro. Aqui só se barra o que nem vale a pena receber.
    // HEIC/HEIF (iPhone) entram na lista porque o app transcodifica no
    // navegador antes de enviar; se chegar HEIC cru, o sharp deste servidor
    // não lê e o ImageService explica o que fazer.
    const allowedMimeTypes = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
      'image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence',
    ];
    const mime = (file.mimetype || '').toLowerCase();
    if (!allowedMimeTypes.includes(mime)) {
      return cb(rejeitarUpload('Tipo de arquivo inválido. Apenas imagens são permitidas (JPEG, PNG, GIF, WebP; HEIC do iPhone é convertido pelo app)', file));
    }

    // Nome: só interessa barrar padrão perigoso. A extensão NÃO decide mais —
    // foto transcodificada no navegador pode chegar como "IMG_0001.heic" com
    // tipo image/jpeg, e foto de câmera sem extensão nenhuma; o sharp decide.
    const originalName = file.originalname || '';
    const suspiciousPatterns = [
      /\.php$/i, /\.asp$/i, /\.jsp$/i, /\.js$/i, /\.html$/i, /\.htm$/i,
      /\.exe$/i, /\.bat$/i, /\.cmd$/i, /\.scr$/i, /\.com$/i, /\.pif$/i,
      /\.svg$/i // SVG can contain scripts
    ];
    if (suspiciousPatterns.some(pattern => pattern.test(originalName))) {
      return cb(rejeitarUpload('Tipo de arquivo não permitido por motivos de segurança', file));
    }

    cb(null, true);
  }
});

/**
 * Upload de comprovante de pagamento (modo PAGAMENTO_MANUAL): mesmo perfil do
 * `upload` acima, mais PDF — comprovante de banco costuma sair em PDF. O SVG
 * continua bloqueado (scripts embutidos); as demais checagens são idênticas.
 */
const uploadComPdf = (maxArquivos: number) => multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB — PDFs de banco são maiores que fotos
    files: maxArquivos,
    fieldNameSize: 50,
    fieldSize: 1024 * 1024,
    fields: 10,
  },
  fileFilter: (req, file, cb) => {
    // Mesma régua do `upload`: o conteúdo decide (sharp reencoda a imagem;
    // o PDF é conferido pela assinatura %PDF-), a extensão não; HEIC do
    // iPhone entra porque o app transcodifica antes de enviar.
    const allowedMimeTypes = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
      'image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence',
      'application/pdf',
    ];
    if (!allowedMimeTypes.includes((file.mimetype || '').toLowerCase())) {
      return cb(rejeitarUpload('Tipo de arquivo inválido. Envie uma imagem (JPEG, PNG, GIF, WebP) ou PDF', file));
    }
    const suspiciousPatterns = [
      /\.php$/i, /\.asp$/i, /\.jsp$/i, /\.js$/i, /\.html$/i, /\.htm$/i,
      /\.exe$/i, /\.bat$/i, /\.cmd$/i, /\.scr$/i, /\.com$/i, /\.pif$/i, /\.svg$/i,
    ];
    if (suspiciousPatterns.some((pattern) => pattern.test(file.originalname || ''))) {
      return cb(rejeitarUpload('Tipo de arquivo não permitido por motivos de segurança', file));
    }
    cb(null, true);
  },
});

export const uploadComprovante = uploadComPdf(1);

/** D146 (2026-12-16): documento pedido pela moderação pode ter várias fotos (frente, verso, páginas). */
export const MAX_FOTOS_DOCUMENTO = 5;
export const uploadDocumentoPedido = uploadComPdf(MAX_FOTOS_DOCUMENTO);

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
      userId: req.user!.id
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
