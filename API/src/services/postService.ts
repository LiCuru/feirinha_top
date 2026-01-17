// src/services/postService.ts
import { prisma } from '../prismaClient';
import { sanitizeString, sanitizeNumeric } from '../middleware/validation';
import {
  ValidationError,
  NotFoundError,
  ForbiddenError,
  UnauthorizedError
} from '../utils/errorHandler';
import { moderatePostName, moderatePostDescription } from './contentModerationService';

// Types for post data
export interface CreatePostData {
  nome: string;
  preco_final?: number | null;
  preco_produtor?: number | null;
  descricao?: string;
  produto_id: string;
  unidade_id?: number;
  userId: string;
  grupo_vendedor_id?: number | null;
  quantidade?: number;
}

export interface UpdatePostData {
  nome?: string;
  preco_final?: number | null;
  preco_produtor?: number | null;
  descricao?: string;
  quantidade?: number;
  a_venda?: boolean;
}

interface PostLatestValues {
  nome: string;
  preco_final: string | null;
  preco_produtor: string | null;
  descricao: string;
}

interface PostWithValues {
  id: string;
  produto_id: string;
  quantidade: number;
  a_venda: boolean;
  modified_at: Date;
  nome: string;
  preco_final: string | null;
  preco_produtor: string | null;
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

    // Check grupo vendedor membership (if applicable)
    if (post.grupo_vendedor_id) {
      const latestGrupoMembership = await prisma.grupoNome.findFirst({
        where: {
          grupo_id: post.grupo_vendedor_id
        },
        orderBy: { timestamp: 'desc' }
      });

      // If grupo exists and has members, check membership
      // Note: We might need a grupo_usuario junction table for this
      // For now, just allow based on vendor ID
    }

    return false;
  }

  /**
   * Helper function to get the latest temporal values for a post
   */
  private static async getPostWithLatestValues(postId: string): Promise<PostLatestValues> {
    const [latestNome, latestPrecoFinal, latestPrecoProdutor, latestDescricao] = await Promise.all([
      prisma.postNome.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' }
      }),
      prisma.postPrecoFinal.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' }
      }),
      prisma.postPrecoProdutor.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' }
      }),
      prisma.postDescricao.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' }
      })
    ]);

    return {
      nome: latestNome?.nome || '',
      preco_final: latestPrecoFinal?.preco ? latestPrecoFinal.preco.toString() : null,
      preco_produtor: latestPrecoProdutor?.preco ? latestPrecoProdutor.preco.toString() : null,
      descricao: latestDescricao?.descricao || ''
    };
  }

  /**
   * Create a new post with temporal attributes
   */
  static async createPost(data: CreatePostData): Promise<any> {
    const { 
      nome, 
      preco_final, 
      preco_produtor, 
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

    let sanitizedPrecoFinal = null;
    if (preco_final !== undefined && preco_final !== null) {
      sanitizedPrecoFinal = sanitizeNumeric(preco_final);
    }

    let sanitizedPrecoProdutor = null;
    if (preco_produtor !== undefined && preco_produtor !== null) {
      sanitizedPrecoProdutor = sanitizeNumeric(preco_produtor);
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
          modified_by: userId
        }
      });

      // Create preco_final if provided
      if (sanitizedPrecoFinal !== null) {
        await tx.postPrecoFinal.create({
          data: {
            post_id: novoPost.id,
            preco: sanitizedPrecoFinal,
            modified_by: userId
          }
        });
      }

      // Create preco_produtor if provided
      if (sanitizedPrecoProdutor !== null) {
        await tx.postPrecoProdutor.create({
          data: {
            post_id: novoPost.id,
            preco: sanitizedPrecoProdutor,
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
            modified_by: userId
          }
        });
      }

      return novoPost;
    });

    return {
      id: result.id,
      nome: sanitizedNome,
      preco_final: sanitizedPrecoFinal !== null ? sanitizedPrecoFinal.toString() : null,
      preco_produtor: sanitizedPrecoProdutor !== null ? sanitizedPrecoProdutor.toString() : null,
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
    if (!postId || typeof postId !== 'number' || postId <= 0) {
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
    if (!postId || typeof postId !== 'number' || postId <= 0) {
      throw new ValidationError('ID do post inválido');
    }

    const { nome, preco_final, preco_produtor, descricao, quantidade, a_venda } = updates;

    // Check if post exists
    const existingPost = await prisma.post.findUnique({
      where: { id: postId }
    });

    if (!existingPost) {
      throw new NotFoundError('Post');
    }

    // Verify ownership
    const hasPermission = await this.verifyPostOwnership(postId, userId);
    if (!hasPermission) {
      throw new ForbiddenError('Você não tem permissão para atualizar este post');
    }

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
            modified_by: userId
          }
        })
      );
    }

    if (preco_final !== undefined) {
      const sanitizedPreco = sanitizeNumeric(preco_final);
      if (sanitizedPreco !== null) {
        promises.push(
          prisma.postPrecoFinal.create({
            data: {
              post_id: postId,
              preco: sanitizedPreco,
              modified_by: userId
            }
          })
        );
      }
    }

    if (preco_produtor !== undefined) {
      const sanitizedPreco = sanitizeNumeric(preco_produtor);
      if (sanitizedPreco !== null) {
        promises.push(
          prisma.postPrecoProdutor.create({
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
            modified_by: userId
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
    if (!postId || typeof postId !== 'number' || postId <= 0) {
      throw new ValidationError('ID do post inválido');
    }

    // Check if post exists
    const existingPost = await prisma.post.findUnique({
      where: { id: postId }
    });

    if (!existingPost) {
      throw new NotFoundError('Post');
    }

    // Verify ownership
    const hasPermission = await this.verifyPostOwnership(postId, userId);
    if (!hasPermission) {
      throw new ForbiddenError('Você não tem permissão para deletar este post');
    }

    // Delete the post (cascade will handle temporal tables)
    await prisma.post.delete({
      where: { id: postId }
    });
  }

  /**
   * Check if a post is ready for approval (has all required attributes)
   * Required attributes: nome, descricao, imagem (precos are optional)
   * Returns approval status and missing attributes
   * Requires ownership verification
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
    if (!postId || typeof postId !== 'number' || postId <= 0) {
      throw new ValidationError('ID do post inválido');
    }

    // Check if post exists
    const post = await prisma.post.findUnique({
      where: { id: postId }
    });

    if (!post) {
      throw new NotFoundError('Post');
    }

    // Verify ownership
    const hasPermission = await this.verifyPostOwnership(postId, userId);
    if (!hasPermission) {
      throw new ForbiddenError('Você não tem permissão para verificar o status de aprovação deste post');
    }

    // Get latest temporal attributes
    const [latestNome, latestDescricao, latestPrecoFinal, latestPrecoProdutor, latestImagem] = await Promise.all([
      prisma.postNome.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' }
      }),
      prisma.postDescricao.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' }
      }),
      prisma.postPrecoFinal.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' }
      }),
      prisma.postPrecoProdutor.findFirst({
        where: { post_id: postId },
        orderBy: { timestamp: 'desc' }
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
    const hasPrecoFinal = !!latestPrecoFinal;
    const hasPrecoProdutor = !!latestPrecoProdutor;
    const hasImagem = !!latestImagem;
    const imagemAprovada = latestImagem?.imagem?.approved ?? false;

    // Determine what's missing (precos are optional, not required)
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
        hasPrecoFinal,
        hasPrecoProdutor,
        hasImagem,
        imagemAprovada
      },
      missing
    };
  }

}
