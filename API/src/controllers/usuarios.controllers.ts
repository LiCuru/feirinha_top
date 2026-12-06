// User management controller - handles user CRUD operations
import { Request, Response } from 'express';
import { UserService } from '../services/user/userService';
import { handleServiceError } from '../middleware/errorHandler';
// import { addCepIfNotExists, getCepByCep, getCepsByUsuario } from '../services/cepService'; // DISABLED - CEP table removed
import { sanitizeString, sanitizeSlug } from '../middleware/validation';
import { prisma } from '../prismaClient';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Não autenticado' });
        return null;
    }
    return req.user!.id;
};

/**
 * Create a new user (admin endpoint - includes all fields)
 */
export const createUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, senha, nome, website } = req.body;

        // Convert nome to URL-safe slug
        const username_slug = sanitizeSlug(nome);
        
        // Validate that slug is not empty after sanitization
        if (!username_slug || username_slug.length < 2) {
            res.status(400).json({
                error: 'Nome inválido para criar username',
                details: ['Nome deve conter pelo menos 2 caracteres alfanuméricos']
            });
            return;
        }

        const user = await UserService.createUser({
            email,
            senha,
            username_slug,
            website,
        });

        res.status(201).json({
            message: 'Usuario criado com sucesso',
            usuario: {
                ...user,
                nome: user.username_slug // Map back for response
            }
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Get user by ID
 */
export const getUsuarioById = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        
        const usuario = await UserService.getUsuarioPublicoById(id);
        
        res.status(200).json(usuario);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Get user by username_slug
 */
export const getUsuarioByUsernameSlug = async (req: Request, res: Response): Promise<void> => {
    try {
        const { username_slug } = req.params;
        const usuario = await UserService.getUserByUsernameSlug(username_slug);
        res.status(200).json(usuario);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Owner-only toggle for the public-storefront flag on the caller's own profile.
 * Body: { publico: boolean }.
 */
/** PATCH /usuarios/me/perfil-mostra-grupos — body { mostra: boolean }. */
export const setMeuPerfilMostraGrupos = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const mostra = (req.body ?? {}).mostra;
        if (typeof mostra !== 'boolean') {
            res.status(400).json({ error: 'Campo "mostra" (boolean) é obrigatório' });
            return;
        }
        res.status(200).json(await UserService.setPerfilMostraGrupos(String(req.user.id), mostra));
    } catch (error) {
        handleServiceError(error, res);
    }
};

/** Owner-only (D116): { viajam: boolean } — anúncios pessoais no catálogo federado. */
export const setMeusAnunciosViajam = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const viajam = (req.body ?? {}).viajam;
        if (typeof viajam !== 'boolean') {
            res.status(400).json({ error: 'Campo "viajam" (boolean) é obrigatório' });
            return;
        }
        res.status(200).json(await UserService.setAnunciosViajam(String(req.user.id), viajam));
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const setMeuPerfilPublico = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
        const publico = (req.body ?? {}).publico;
        if (typeof publico !== 'boolean') {
            res.status(400).json({ error: 'Campo "publico" (boolean) é obrigatório' });
            return;
        }
        const updated = await UserService.setPerfilPublico(String(req.user.id), publico);
        res.status(200).json(updated);
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Add CEP (requires authentication)
 */
/* DISABLED - CEP table removed
export const addCep = async (req: Request, res: Response): Promise<void> => {
    try {
        const { cep } = req.body;

        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        if (!cep) {
            res.status(400).json({
                error: 'CEP é obrigatório',
                details: ['CEP deve ser fornecido']
            });
            return;
        }

        const sanitizedCep = sanitizeString(cep);
        const result = await addCepIfNotExists({
            cep: sanitizedCep,
            created_by: String(req.user!.id)
        });

        if (!result.success) {
            res.status(400).json({ error: result.error || 'Erro ao processar CEP' });
            return;
        }

        res.status(result.alreadyExists ? 200 : 201).json({
            message: result.alreadyExists ? 'CEP já existe na base de dados' : 'CEP adicionado com sucesso',
            data: result.data,
            alreadyExists: result.alreadyExists
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};
*/

/**
 * Get CEP by CEP string
 */
/* DISABLED - CEP table removed
export const getCep = async (req: Request, res: Response): Promise<void> => {
    try {
        const { cep } = req.params;

        if (!cep) {
            res.status(400).json({
                error: 'CEP é obrigatório',
                details: ['CEP deve ser fornecido nos parâmetros']
            });
            return;
        }

        const sanitizedCep = sanitizeString(cep);
        const cepData = await getCepByCep(sanitizedCep);

        if (!cepData) {
            res.status(404).json({ error: 'CEP não encontrado na base de dados' });
            return;
        }

        res.status(200).json({
            message: 'CEP encontrado',
            data: cepData
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};
*/

/**
 * Get all CEPs for current user
 */
/* DISABLED - CEP table removed
export const getMyCeps = async (req: Request, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }

        const ceps = await getCepsByUsuario(req.user!.id);

        res.status(200).json({
            message: 'CEPs do usuário recuperados com sucesso',
            data: ceps,
            count: ceps.length
        });
    } catch (error) {
        handleServiceError(error, res);
    }
*/


