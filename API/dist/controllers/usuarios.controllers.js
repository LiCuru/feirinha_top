"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setMeuPerfilPublico = exports.setMeuPerfilMostraGrupos = exports.getUsuarioByUsernameSlug = exports.getUsuarioById = exports.getUsuariosPublicos = exports.getUsuarios = exports.createUsuario = void 0;
const userService_1 = require("../services/user/userService");
const errorHandler_1 = require("../middleware/errorHandler");
// import { addCepIfNotExists, getCepByCep, getCepsByUsuario } from '../services/cepService'; // DISABLED - CEP table removed
const validation_1 = require("../middleware/validation");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Não autenticado' });
        return null;
    }
    return req.user.id;
};
/**
 * Create a new user (admin endpoint - includes all fields)
 */
const createUsuario = async (req, res) => {
    try {
        const { email, senha, nome, website } = req.body;
        // Convert nome to URL-safe slug
        const username_slug = (0, validation_1.sanitizeSlug)(nome);
        // Validate that slug is not empty after sanitization
        if (!username_slug || username_slug.length < 2) {
            res.status(400).json({
                error: 'Nome inválido para criar username',
                details: ['Nome deve conter pelo menos 2 caracteres alfanuméricos']
            });
            return;
        }
        const user = await userService_1.UserService.createUser({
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
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.createUsuario = createUsuario;
/**
 * Get all users (exclude deleted and banned)
 */
const getUsuarios = async (req, res) => {
    try {
        const parseBoolean = (value) => {
            if (Array.isArray(value)) {
                if (value.length === 0)
                    return undefined;
                return parseBoolean(value[0]);
            }
            if (typeof value !== 'string')
                return undefined;
            const normalized = value.trim().toLowerCase();
            if (['true', '1', 'yes', 'y'].includes(normalized))
                return true;
            if (['false', '0', 'no', 'n'].includes(normalized))
                return false;
            return undefined;
        };
        // Rota sem login: só quem tornou o perfil PÚBLICO aparece, e nunca um
        // pedaço do e-mail (o "nome" caía no prefixo do e-mail de quem não
        // tinha @ — um vazamento parcial de e-mail de perfis privados).
        const usuarios = await userService_1.UserService.getAllUsers(0, 50, { apenasPublicos: true });
        const publicUsuarios = usuarios.map(user => ({
            nome: user.username_slug,
            username_slug: user.username_slug,
            email_validado: user.email_validado,
            created_at: user.created_at
        }));
        res.status(200).json(publicUsuarios);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getUsuarios = getUsuarios;
/**
 * Public directory of users who made their profile/storefront public.
 * Unauthenticated — feeds the logged-out "Usuários" tab on the login screen.
 */
const getUsuariosPublicos = async (req, res) => {
    try {
        const rawQ = typeof req.query.q === 'string' ? (0, validation_1.sanitizeString)(req.query.q).trim() : '';
        const usuarios = await userService_1.UserService.getPublicUsers(0, 50, rawQ || undefined);
        res.status(200).json(usuarios);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getUsuariosPublicos = getUsuariosPublicos;
/**
 * Get user by ID
 */
const getUsuarioById = async (req, res) => {
    try {
        const { id } = req.params;
        const usuario = await userService_1.UserService.getUsuarioPublicoById(id);
        res.status(200).json(usuario);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getUsuarioById = getUsuarioById;
/**
 * Get user by username_slug
 */
const getUsuarioByUsernameSlug = async (req, res) => {
    try {
        const { username_slug } = req.params;
        const usuario = await userService_1.UserService.getUserByUsernameSlug(username_slug);
        res.status(200).json(usuario);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getUsuarioByUsernameSlug = getUsuarioByUsernameSlug;
/**
 * Owner-only toggle for the public-storefront flag on the caller's own profile.
 * Body: { publico: boolean }.
 */
/** PATCH /usuarios/me/perfil-mostra-grupos — body { mostra: boolean }. */
const setMeuPerfilMostraGrupos = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const mostra = (req.body ?? {}).mostra;
        if (typeof mostra !== 'boolean') {
            res.status(400).json({ error: 'Campo "mostra" (boolean) é obrigatório' });
            return;
        }
        res.status(200).json(await userService_1.UserService.setPerfilMostraGrupos(String(req.user.id), mostra));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.setMeuPerfilMostraGrupos = setMeuPerfilMostraGrupos;
const setMeuPerfilPublico = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const publico = (req.body ?? {}).publico;
        if (typeof publico !== 'boolean') {
            res.status(400).json({ error: 'Campo "publico" (boolean) é obrigatório' });
            return;
        }
        const updated = await userService_1.UserService.setPerfilPublico(String(req.user.id), publico);
        res.status(200).json(updated);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.setMeuPerfilPublico = setMeuPerfilPublico;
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
//# sourceMappingURL=usuarios.controllers.js.map