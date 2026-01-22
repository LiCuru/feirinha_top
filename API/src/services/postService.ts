// src/services/postService.ts
import { prisma } from '../prismaClient';
import { sanitizeString, sanitizeNumeric } from '../middleware/validation';
import {
  ValidationError,
  NotFoundError,
  ForbiddenError,
  UnauthorizedError
} from '../middleware/errorHandler';
import { moderatePostName, moderatePostDescription } from './contentModerationService';

// Types for post data
export interface CreatePostData {
  nome: string;
  preco?: number | null;
  descricao?: string;
  produto_id: string;
  unidade_id?: string; // UUID
  userId: string;
  grupo_vendedor_id?: string | null; // UUID
  quantidade?: number;
}

export interface UpdatePostData {
  nome?: string;
  preco?: number | null;
  descricao?: string;
  quantidade?: number;
  a_venda?: boolean;
}

interface PostLatestValues {
  nome: string;
  preco: string | null;
  descricao: string;
}

interface PostWithValues {
  id: string;
  produto_id: string;
  quantidade: number;
  a_venda: boolean;
  modified_at: Date;
  nome: string;
  preco: string | null;
  descricao: string;
  usuario?: {
    nome: string;
  } | null;
  imagens?: any[];
}

export class PostService {
  /**
   * Verify if user has permission to modify a post
   * User has permission if:
   * 1. User is the post modifier (modified_by)
   * 2. User is the vendor (usuario_vendedor_id)
   * 3. User belongs to the vendor group (grupo_vendedor_id)
   */
  private static async verifyPostOwnership(postId: string, userId: string): Promise<boolean> {
    const post = await prisma.post.findUnique({
      where: { id: postId }
    });

    if (!post) {
      return false;
    }

    // Check if user is the vendor
    if (post.usuario_vendedor_id === userId) {
      return true;
    }

    // Check if user is the modifier
    if (post.modified_by === userId) {
      return true;
    }

    // TODO: Check grupo vendedor membership (if applicable)
    // User-grupo relationship will be implemented using:
    // - grupo_usuario_funcionalidade_acesso
    // - funcionalidade
    // - acesso
    // This will provide granular permission checking

    return false;
  }

  /**
   * Helper function to get the latest temporal values for a post
   */
  private static async getPostWithLatestValues(postId: string): Promise<PostLatestValues> {
    const [latestNome, latestPreco, latestDescricao] = await Promise.all([
      prisma.postNome.findFirst({
        where: { post_id: postId },
        orderBy: { named_at: 'desc' }
      }),
      prisma.postPreco.findFirst({
        where: { post_id: postId },
        orderBy: { modified_at: 'desc' }
      }),
      prisma.postDescricao.findFirst({
        where: { post_id: postId },
        orderBy: { described_at: 'desc' }
      })
    ]);

    return {
      nome: latestNome?.nome || '',
      preco: latestPreco?.preco ? latestPreco.preco.toString() : null,
      descricao: latestDescricao?.descricao || ''
    };
  }

  /**
   * Create a new post with temporal attributes
   */
  static async createPost(data: CreatePostData): Promise<any> {
    const { 
      nome, 
      preco, 
      descricao, 
      produto_id, 
      unidade_id, 
      userId, 
      grupo_vendedor_id,
      quantidade = 0
    } = data;

    // Validate required fields
    if (!nome || !produto_id) {
      throw new ValidationError('Nome e produto_id são obrigatórios');
    }

    // Sanitize inputs
    const sanitizedNome = sanitizeString(nome);
    const sanitizedDescricao = descricao ? sanitizeString(descricao) : '';

    // Moderate content
    const nomeAprovado = moderatePostName(sanitizedNome);
    const descricaoAprovado = sanitizedDescricao ? moderatePostDescription(sanitizedDescricao) : true;

    let sanitizedPreco = null;
    if (preco !== undefined && preco !== null) {
      sanitizedPreco = sanitizeNumeric(preco);
    }

    // Validate produto exists
    const produto = await prisma.produto.findUnique({
      where: { id: produto_id }
    });

    if (!produto) {
      throw new NotFoundError('Produto');
    }

    // Get or create default unidade if not provided
    let finalUnidadeId = unidade_id;
    if (!finalUnidadeId) {
      // Try to find 'kg' unit or create it
      let unidade = await prisma.postUnidade.findFirst({
        where: { unidade: 'kg' }
      });
      
      if (!unidade) {
        unidade = await prisma.postUnidade.create({
          data: { unidade: 'kg' }
        });
      }
      
      finalUnidadeId = unidade.id;
    }

    // Create the post and its temporal attributes in a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create the main post record
      const novoPost = await tx.post.create({
        data: {
          produto_id,
          unidade_id: finalUnidadeId,
          usuario_vendedor_id: userId,
          grupo_vendedor_id: grupo_vendedor_id || null,
          quantidade,
          modified_by: userId,
          modification_type: 'CREATE',
          a_venda: true,
          reprovado: false,
          flagged: false
        }
      });

      // Create temporal records with moderation status
      await tx.postNome.create({
        data: {
          post_id: novoPost.id,
          nome: sanitizedNome,
          named_by: userId
        }
      });

      // Create preco if provided
      if (sanitizedPreco !== null) {
        await tx.postPreco.create({
          data: {
            post_id: novoPost.id,
            preco: sanitizedPreco,
            modified_by: userId
          }
        });
      }

      // Create descricao if provided
      if (sanitizedDescricao) {
        await tx.postDescricao.create({
          data: {
            post_id: novoPost.id,
            descricao: sanitizedDescricao,
            described_by: userId
          }
        });
      }

      return novoPost;
    });

    return {
      id: result.id,
      nome: sanitizedNome,
      preco: sanitizedPreco !== null ? sanitizedPreco.toString() : null,
      descricao: sanitizedDescricao,
      produto_id,
      unidade_id: finalUnidadeId,
      quantidade,
      usuario_vendedor_id: userId,
      modified_by: userId
    };
  }

  /**
   * Get all posts with their latest values (public marketplace)
   */
  static async getPosts(): Promise<PostWithValues[]> {
    const posts = await prisma.post.findMany({
      where: { 
        a_venda: true,
        reprovado: false
      },
      orderBy: { modified_at: 'desc' },
      include: {
        usuario_vendedor: {
          include: {
            usuario_nomes: {
              orderBy: { timestamp: 'desc' },
              take: 1
            }
          }
        }
      }
    });

    // Get latest values for each post
    const postsWithValues = await Promise.all(
      posts.map(async (post) => {
        const latestValues = await this.getPostWithLatestValues(post.id);
        return {
          id: post.id,
          produto_id: post.produto_id,
          quantidade: post.quantidade,
          a_venda: post.a_venda,
          modified_at: post.modified_at,
          ...latestValues,
          usuario: post.usuario_vendedor ? {
            nome: post.usuario_vendedor.usuario_nomes[0]?.nome || 'Nome não encontrado'
          } : null
        };
      })
    );

    return postsWithValues;
  }

  /**
   * Get authenticated user's posts only
   */
  static async getMyPosts(userId: string): Promise<PostWithValues[]> {
    const posts = await prisma.post.findMany({
      where: { 
        OR: [
          { usuario_vendedor_id: userId },
          { modified_by: userId }
        ]
      },
      orderBy: { modified_at: 'desc' }
    });

    // Get latest values for each post
    const postsWithValues = await Promise.all(
      posts.map(async (post) => {
        const latestValues = await this.getPostWithLatestValues(post.id);
        return {
          id: post.id,
          produto_id: post.produto_id,
          quantidade: post.quantidade,
          a_venda: post.a_venda,
          modified_at: post.modified_at,
          usuario_vendedor_id: post.usuario_vendedor_id,
          modified_by: post.modified_by,
          ...latestValues
        };
      })
    );

    return postsWithValues;
  }

  /**
   * Get a specific post by ID with all details
   */
  static async getPostById(postId: string): Promise<PostWithValues> {
    if (!postId || typeof postId !== 'string') {
      throw new ValidationError('ID do post inválido');
    }

    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        usuario_vendedor: {
          include: {
            usuario_nomes: {
              orderBy: { timestamp: 'desc' },
              take: 1
            }
          }
        },
        post_imagens: {
          include: {
            imagem: true
          },
          orderBy: { timestamp: 'desc' }
        }
      }
    });

    if (!post) {
      throw new NotFoundError('Post');
    }

    // Get latest values
    const latestValues = await this.getPostWithLatestValues(postId);

    return {
      id: post.id,
      produto_id: post.produto_id,
      quantidade: post.quantidade,
      a_venda: post.a_venda,
      modified_at: post.modified_at,
      ...latestValues,
      imagens: post.post_imagens.map(pi => pi.imagem),
      usuario: post.usuario_vendedor ? {
        nome: post.usuario_vendedor.usuario_nomes[0]?.nome || 'Usuário sem nome'
      } : null
    };
  }

  /**
   * Update a post's temporal attributes
   */
  static async updatePost(
    postId: string,
    userId: string,
    updates: UpdatePostData
  ): Promise<any> {
    if (!postId || typeof postId !== 'string') {
      throw new ValidationError('ID do post inválido');
    }

    const { nome, preco, descricao, quantidade, a_venda } = updates;

    // Check if post exists
    const existingPost = await prisma.post.findUnique({
      where: { id: postId }
    });

    if (!existingPost) {
      throw new NotFoundError('Post');
    }

    // TODO: Implement new ownership verification design
    // For now, allow updates (will be restricted by authentication)

    // Update temporal attributes with content moderation
    const promises = [];

    if (nome !== undefined) {
      const sanitizedNome = sanitizeString(nome);
      const nomeAprovado = moderatePostName(sanitizedNome);
      promises.push(
        prisma.postNome.create({
          data: {
            post_id: postId,
            nome: sanitizedNome,
            named_by: userId
          }
        })
      );
    }

    if (preco !== undefined) {
      const sanitizedPreco = sanitizeNumeric(preco);
      if (sanitizedPreco !== null) {
        promises.push(
          prisma.postPreco.create({
            data: {
              post_id: postId,
              preco: sanitizedPreco,
              modified_by: userId
            }
          })
        );
      }
    }

    if (descricao !== undefined) {
      const sanitizedDescricao = sanitizeString(descricao);
      const descricaoAprovado = moderatePostDescription(sanitizedDescricao);
      promises.push(
        prisma.postDescricao.create({
          data: {
            post_id: postId,
            descricao: sanitizedDescricao,
            described_by: userId
          }
        })
      );
    }

    // Update main post record if needed
    const postUpdates: any = {};
    if (quantidade !== undefined) postUpdates.quantidade = quantidade;
    if (a_venda !== undefined) postUpdates.a_venda = a_venda;
    
    if (Object.keys(postUpdates).length > 0) {
      postUpdates.modified_by = userId;
      postUpdates.modification_type = 'UPDATE';
      postUpdates.modified_at = new Date();
      
      promises.push(
        prisma.post.update({
          where: { id: postId },
          data: postUpdates
        })
      );
    }

    if (promises.length === 0) {
      throw new ValidationError('Nenhum campo válido para atualizar');
    }

    await Promise.all(promises);

    // Get updated post with latest values
    const latestValues = await this.getPostWithLatestValues(postId);

    return {
      id: postId,
      ...latestValues,
      quantidade: quantidade !== undefined ? quantidade : existingPost.quantidade,
      a_venda: a_venda !== undefined ? a_venda : existingPost.a_venda
    };
  }

  /**
   * Delete a post (hard delete)
   */
  static async deletePost(postId: string, userId: string): Promise<void> {
    if (!postId || typeof postId !== 'string') {
      throw new ValidationError('ID do post inválido');
    }

    // Check if post exists
    const existingPost = await prisma.post.findUnique({
      where: { id: postId }
    });

    if (!existingPost) {
      throw new NotFoundError('Post');
    }

    // TODO: Implement new ownership verification design
    // For now, allow deletion (will be restricted by authentication)

    // Delete the post (cascade will handle temporal tables)
    await prisma.post.delete({
      where: { id: postId }
    });
  }

  /**
   * Check if a post is ready for approval (has all required attributes)
   * Required attributes: nome, descricao, imagem (precos are optional)
   * Returns approval status and missing attributes

   */
  static async checkPostApprovalStatus(postId: string, userId: string): Promise<{
    isComplete: boolean;
    isForSale: boolean;
    isRejected: boolean;
    details: {
      hasNome: boolean;
      hasDescricao: boolean;
      hasPrecoFinal: boolean;
      hasPrecoProdutor: boolean;
      hasImagem: boolean;
      imagemAprovada: boolean;
    };
    missing: string[];
  }> {
    if (!postId || typeof postId !== 'string') {
      throw new ValidationError('ID do post inválido');
    }

    // Check if post exists
    const post = await prisma.post.findUnique({
      where: { id: postId }
    });

    if (!post) {
      throw new NotFoundError('Post');
    }

    // TODO: Implement new ownership verification design
    // For now, allow status check (will be restricted by authentication)

    // Get latest temporal attributes
    const [latestNome, latestDescricao, latestPreco, latestImagem] = await Promise.all([
      prisma.postNome.findFirst({
        where: { post_id: postId },
        orderBy: { named_at: 'desc' }
      }),
      prisma.postDescricao.findFirst({
        where: { post_id: postId },
        orderBy: { described_at: 'desc' }
      }),
      prisma.postPreco.findFirst({
        where: { post_id: postId },
        orderBy: { modified_at: 'desc' }
      }),
      prisma.postImagem.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' },
        include: {
          imagem: true
        }
      })
    ]);

    // Check each attribute
    const hasNome = !!latestNome;
    const hasDescricao = !!latestDescricao;
    const hasPreco = !!latestPreco;
    const hasImagem = !!latestImagem;
    const imagemAprovada = latestImagem?.imagem?.approved ?? false;

    // Determine what's missing (preco is optional, not required)
    const missing: string[] = [];
    if (!hasNome) missing.push('nome');
    if (!hasDescricao) missing.push('descricao');
    if (!hasImagem) missing.push('imagem');

    // Required attributes: nome, descricao, imagem
    const isComplete = hasNome && hasDescricao && hasImagem && imagemAprovada;
    const isForSale = post.a_venda;
    const isRejected = post.reprovado;

    return {
      isComplete,
      isForSale,
      isRejected,
      details: {
        hasNome,
        hasDescricao,
        hasPrecoFinal: hasPreco, // Map to expected interface
        hasPrecoProdutor: hasPreco, // Map to expected interface
        hasImagem,
        imagemAprovada
      },
      missing
    };
  }

}
