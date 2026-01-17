// src/services/cooperativaService.ts
import { prisma } from '../prismaClient';
import { ImageService } from './imageService';
import { Prisma } from '@prisma/client';

interface CreateCooperativaData {
    nome: string;
    descricao?: string;
    imagem?: Express.Multer.File;
    userId: string;
    baseUrl?: string;
}

export class CooperativaService {
    /**
     * Create a new cooperativa with nome, descricao, and optional imagem
     */
    static async createCooperativa(data: CreateCooperativaData) {
        const { nome, descricao, imagem, userId, baseUrl } = data;

        // Validate required fields
        if (!nome || nome.trim().length === 0) {
            throw new Error('Nome da cooperativa é obrigatório');
        }

        // Generate username slug from nome (basic implementation)
        const usernameSlug = nome
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '') // Remove accents
            .replace(/[^a-z0-9]+/g, '-') // Replace non-alphanumeric with hyphens
            .replace(/^-+|-+$/g, ''); // Remove leading/trailing hyphens

        // Check if username_slug already exists
        const existingCooperativa = await prisma.cooperativa.findUnique({
            where: { username_slug: usernameSlug }
        });

        if (existingCooperativa) {
            throw new Error('Já existe uma cooperativa com este nome');
        }

        // Start transaction
        return await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
            // Create cooperativa
            const cooperativa = await tx.cooperativa.create({
                data: {
                    username_slug: usernameSlug,
                    created_by: userId
                }
            });

            // Add nome to temporal table
            await tx.cooperativaNome.create({
                data: {
                    cooperativa_id: cooperativa.id,
                    modified_by: userId,
                    nome: nome,
                    modification_type: 'create'
                }
            });

            // Add descricao if provided
            if (descricao) {
                await tx.cooperativaDescricao.create({
                    data: {
                        cooperativa_id: cooperativa.id,
                        modified_by: userId,
                        descricao: descricao,
                        modification_type: 'create'
                    }
                });
            }

            // Handle image upload if provided
            let imagemData = null;
            if (imagem) {
                // Upload image using existing ImageService
                imagemData = await ImageService.createImage({
                    file: imagem,
                    userId: userId,
                    baseUrl: baseUrl
                });

                // Link image to cooperativa
                await tx.cooperativaImagem.create({
                    data: {
                        cooperativa_id: cooperativa.id,
                        imagem_id: imagemData.id,
                        modified_by: userId,
                        modification_type: 'link'
                    }
                });
            }

            // Return cooperativa with its attributes
            return {
                id: cooperativa.id,
                username_slug: cooperativa.username_slug,
                created_by: cooperativa.created_by,
                created_at: cooperativa.created_at,
                nome: nome,
                descricao: descricao || null,
                imagem: imagemData
            };
        });
    }

    /**
     * Get cooperativa with latest nome, descricao, and imagem
     */
    static async getCooperativaById(cooperativaId: number) {
        const cooperativa = await prisma.cooperativa.findUnique({
            where: { id: cooperativaId }
        });

        if (!cooperativa) {
            throw new Error('Cooperativa não encontrada');
        }

        // Get latest nome
        const latestNome = await prisma.cooperativaNome.findFirst({
            where: { cooperativa_id: cooperativaId },
            orderBy: { timestamp: 'desc' }
        });

        // Get latest descricao
        const latestDescricao = await prisma.cooperativaDescricao.findFirst({
            where: { cooperativa_id: cooperativaId },
            orderBy: { timestamp: 'desc' }
        });

        // Get latest image (where modification_type = 'link')
        const latestImageLink = await prisma.cooperativaImagem.findFirst({
            where: { 
                cooperativa_id: cooperativaId,
                modification_type: 'link'
            },
            orderBy: { timestamp: 'desc' },
            include: {
                imagem: true
            }
        });

        return {
            id: cooperativa.id,
            username_slug: cooperativa.username_slug,
            created_by: cooperativa.created_by,
            created_at: cooperativa.created_at,
            nome: latestNome?.nome || null,
            descricao: latestDescricao?.descricao || null,
            imagem: latestImageLink?.imagem || null
        };
    }

    /**
     * Check if user can manage cooperativa
     * Returns true if user is global admin OR cooperativa admin
     */
    static async canManageCooperativa(
        userId: string,
        cooperativaId: number,
        userRole?: string
    ): Promise<boolean> {
        // Global admins can manage any cooperativa
        if (userRole === 'admin') {
            return true;
        }

        // Get the absolute latest link/unlink for this user-cooperativa relationship
        const latestRelationship = await prisma.cooperativaUsuario.findFirst({
            where: {
                cooperativa_id: cooperativaId,
                usuario_id: userId
            },
            orderBy: { timestamp: 'desc' }
        });

        // User is admin if:
        // 1. Latest entry is a 'link' (not unlinked)
        // 2. AND is_admin is true
        return latestRelationship?.modification_type === 'link' && 
               latestRelationship?.is_admin === true;
    }

    /**
     * Update cooperativa (nome, descricao, and/or imagem)
     * Creates new entries in temporal tables
     */
    static async updateCooperativa({
        cooperativaId,
        nome,
        descricao,
        imagem,
        userId,
        baseUrl
    }: {
        cooperativaId: number;
        nome?: string;
        descricao?: string;
        imagem?: Express.Multer.File;
        userId: string;
        baseUrl?: string;
    }) {
        // Check if cooperativa exists
        const cooperativa = await prisma.cooperativa.findUnique({
            where: { id: cooperativaId }
        });

        if (!cooperativa) {
            throw new Error('Cooperativa não encontrada');
        }

        return await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
            let updatedNome: string | undefined = nome;
            let updatedDescricao: string | undefined = descricao;
            let updatedImagem: any = null;

            // Update nome if provided
            if (nome) {
                await tx.cooperativaNome.create({
                    data: {
                        cooperativa_id: cooperativaId,
                        modified_by: userId,
                        nome: nome,
                        modification_type: 'update'
                    }
                });
            } else {
                // Get current nome if not updating
                const currentNome = await tx.cooperativaNome.findFirst({
                    where: { cooperativa_id: cooperativaId },
                    orderBy: { timestamp: 'desc' }
                });
                updatedNome = currentNome?.nome || undefined;
            }

            // Update descricao if provided
            if (descricao !== undefined) {
                await tx.cooperativaDescricao.create({
                    data: {
                        cooperativa_id: cooperativaId,
                        modified_by: userId,
                        descricao: descricao,
                        modification_type: 'update'
                    }
                });
                updatedDescricao = descricao;
            } else {
                // Get current descricao if not updating
                const currentDescricao = await tx.cooperativaDescricao.findFirst({
                    where: { cooperativa_id: cooperativaId },
                    orderBy: { timestamp: 'desc' }
                });
                updatedDescricao = currentDescricao?.descricao || undefined;
            }

            // Update image if provided
            if (imagem) {
                // Upload new image
                updatedImagem = await ImageService.createImage({
                    file: imagem,
                    userId: userId,
                    baseUrl: baseUrl
                });

                // Link new image
                await tx.cooperativaImagem.create({
                    data: {
                        cooperativa_id: cooperativaId,
                        imagem_id: updatedImagem.id,
                        modified_by: userId,
                        modification_type: 'link'
                    }
                });
            } else {
                // Get current image if not updating
                const currentImage = await tx.cooperativaImagem.findFirst({
                    where: {
                        cooperativa_id: cooperativaId,
                        modification_type: 'link'
                    },
                    orderBy: { timestamp: 'desc' },
                    include: { imagem: true }
                });
                updatedImagem = currentImage?.imagem || null;
            }

            return {
                id: cooperativa.id,
                username_slug: cooperativa.username_slug,
                created_by: cooperativa.created_by,
                created_at: cooperativa.created_at,
                nome: updatedNome,
                descricao: updatedDescricao,
                imagem: updatedImagem
            };
        });
    }
}
