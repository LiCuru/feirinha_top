// User management controller - handles user CRUD operations
import { Request, Response } from 'express';
import { UserService } from '../services/userService';
import { handleServiceError } from '../utils/errorHandler';
// import { addCepIfNotExists, getCepByCep, getCepsByUsuario } from '../services/cepService'; // DISABLED - CEP table removed
import { sanitizeString } from '../middleware/validation';
import { prisma } from '../prismaClient';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Não autenticado' });
        return null;
    }
    return req.user.id;
};

/**
 * Create a new user (admin endpoint - includes all fields)
 */
export const createUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, senha, whatsapp, website, social_profile_1, social_profile_2, social_profile_3, social_profile_4 } = req.body;

        const user = await UserService.createUser({
            email,
            senha,
            whatsapp,
            website,
            social_profile_1,
            social_profile_2,
            social_profile_3,
            social_profile_4
        });

        res.status(201).json({
            message: 'Usuario criado com sucesso',
            usuario: user
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

/**
 * Get all users (exclude deleted and banned)
 */
export const getUsuarios = async (req: Request, res: Response): Promise<void> => {
    try {
        const parseBoolean = (value: string | string[] | undefined): boolean | undefined => {
            if (Array.isArray(value)) {
                if (value.length === 0) return undefined;
                return parseBoolean(value[0]);
            }
            if (typeof value !== 'string') return undefined;
            const normalized = value.trim().toLowerCase();
            if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
            if (['false', '0', 'no', 'n'].includes(normalized)) return false;
            return undefined;
        };

        const usuarios = await UserService.getAllUsers();
        res.status(200).json(usuarios);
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
        const usuario = await UserService.getUsuarioById(id);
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
            created_by: req.user.id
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

        const ceps = await getCepsByUsuario(req.user.id);

        res.status(200).json({
            message: 'CEPs do usuário recuperados com sucesso',
            data: ceps,
            count: ceps.length
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};
*/

export const followUsuario = async (req: Request, res: Response): Promise<void> => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null) return;

    try {
        const targetId = req.params.id; // UUID string
        const result = await UserService.followUsuario(currentUserId, targetId);

        res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Usuário seguido com sucesso.' : 'Você já segue este usuário.',
            created: result.created
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const unfollowUsuario = async (req: Request, res: Response): Promise<void> => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null) return;

    try {
        const targetId = req.params.id; // UUID string
        const result = await UserService.unfollowUsuario(currentUserId, targetId);

        res.status(200).json({
            message: result.removed ? 'Você deixou de seguir este usuário.' : 'Você não seguia este usuário.',
            removed: result.removed
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const blockUsuario = async (req: Request, res: Response): Promise<void> => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null) return;

    try {
        const targetId = req.params.id; // UUID string
        const result = await UserService.blockUsuario(currentUserId, targetId);

        res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Usuário bloqueado com sucesso.' : 'Usuário já estava bloqueado.',
            created: result.created
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const unblockUsuario = async (req: Request, res: Response): Promise<void> => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null) return;

    try {
        const targetId = req.params.id; // UUID string
        const result = await UserService.unblockUsuario(currentUserId, targetId);

        res.status(200).json({
            message: result.removed ? 'Usuário desbloqueado com sucesso.' : 'Não havia bloqueio para este usuário.',
            removed: result.removed
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const muteUsuario = async (req: Request, res: Response): Promise<void> => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null) return;

    try {
        const targetId = req.params.id; // UUID string
        const result = await UserService.muteUsuario(currentUserId, targetId);

        res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Usuário silenciado com sucesso.' : 'Usuário já estava silenciado.',
            created: result.created
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};

export const unmuteUsuario = async (req: Request, res: Response): Promise<void> => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null) return;

    try {
        const targetId = req.params.id; // UUID string
        const result = await UserService.unmuteUsuario(currentUserId, targetId);

        res.status(200).json({
            message: result.removed ? 'Usuário reativado com sucesso.' : 'Usuário não estava silenciado.',
            removed: result.removed
        });
    } catch (error) {
        handleServiceError(error, res);
    }
};
