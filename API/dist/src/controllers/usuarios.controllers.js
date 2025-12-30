"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unmuteUsuario = exports.muteUsuario = exports.unblockUsuario = exports.blockUsuario = exports.unfollowUsuario = exports.followUsuario = exports.getMyCeps = exports.getCep = exports.addCep = exports.getUsuarioByUsernameSlug = exports.getUsuarioById = exports.getUsuarios = exports.createUsuario = void 0;
const userService_1 = require("../services/userService");
const errorHandler_1 = require("../utils/errorHandler");
const cepService_1 = require("../services/cepService");
const validation_1 = require("../middleware/validation");
const prismaClient_1 = require("../prismaClient");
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
        const { nome, email, senha, whatsapp, instagram, facebook, cep } = req.body;
        const user = await userService_1.UserService.createUser({
            nome,
            email,
            senha,
            whatsapp,
            instagram,
            facebook,
            cep
        });
        // Handle CEP if provided
        let cepResult = null;
        if (cep) {
            try {
                const sanitizedCep = (0, validation_1.sanitizeString)(cep);
                cepResult = await (0, cepService_1.addCepIfNotExists)({
                    cep: sanitizedCep,
                    created_by: user.id
                });
                if (cepResult.success && cepResult.data) {
                    // Link user to CEP
                    await prismaClient_1.prisma.$executeRaw `
                        INSERT INTO cep_usuario (cep_id, usuario_id, modified_by, modification_type, timestamp)
                        VALUES (${cepResult.data.id}, ${user.id}, 1, 'creation', NOW())
                    `;
                }
            }
            catch (cepError) {
                console.error('Error processing CEP:', cepError);
            }
        }
        res.status(201).json({
            message: 'Usuario criado com sucesso',
            usuario: user,
            cep: cepResult?.success ? cepResult.data : null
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
        const excludeDireitaParam = parseBoolean((req.query.excludeDireita ?? req.query.exclude_direita ?? req.query.semDireita ?? req.query.sem_direita));
        const usuarios = await userService_1.UserService.getAllUsers({
            excludeRightWing: excludeDireitaParam === true
        });
        res.status(200).json(usuarios);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getUsuarios = getUsuarios;
/**
 * Get user by ID
 */
const getUsuarioById = async (req, res) => {
    try {
        const { id } = req.params;
        const usuario = await userService_1.UserService.getUserById(parseInt(id, 10));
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
 * Add CEP (requires authentication)
 */
const addCep = async (req, res) => {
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
        const sanitizedCep = (0, validation_1.sanitizeString)(cep);
        const result = await (0, cepService_1.addCepIfNotExists)({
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
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.addCep = addCep;
/**
 * Get CEP by CEP string
 */
const getCep = async (req, res) => {
    try {
        const { cep } = req.params;
        if (!cep) {
            res.status(400).json({
                error: 'CEP é obrigatório',
                details: ['CEP deve ser fornecido nos parâmetros']
            });
            return;
        }
        const sanitizedCep = (0, validation_1.sanitizeString)(cep);
        const cepData = await (0, cepService_1.getCepByCep)(sanitizedCep);
        if (!cepData) {
            res.status(404).json({ error: 'CEP não encontrado na base de dados' });
            return;
        }
        res.status(200).json({
            message: 'CEP encontrado',
            data: cepData
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getCep = getCep;
/**
 * Get all CEPs for current user
 */
const getMyCeps = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Não autenticado' });
            return;
        }
        const ceps = await (0, cepService_1.getCepsByUsuario)(req.user.id);
        res.status(200).json({
            message: 'CEPs do usuário recuperados com sucesso',
            data: ceps,
            count: ceps.length
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getMyCeps = getMyCeps;
const followUsuario = async (req, res) => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null)
        return;
    try {
        const targetId = parseInt(req.params.id, 10);
        const result = await userService_1.UserService.followUser(currentUserId, targetId);
        res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Usuário seguido com sucesso.' : 'Você já segue este usuário.',
            created: result.created
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.followUsuario = followUsuario;
const unfollowUsuario = async (req, res) => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null)
        return;
    try {
        const targetId = parseInt(req.params.id, 10);
        const result = await userService_1.UserService.unfollowUser(currentUserId, targetId);
        res.status(200).json({
            message: result.removed ? 'Você deixou de seguir este usuário.' : 'Você não seguia este usuário.',
            removed: result.removed
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.unfollowUsuario = unfollowUsuario;
const blockUsuario = async (req, res) => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null)
        return;
    try {
        const targetId = parseInt(req.params.id, 10);
        const result = await userService_1.UserService.blockUser(currentUserId, targetId);
        res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Usuário bloqueado com sucesso.' : 'Usuário já estava bloqueado.',
            created: result.created
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.blockUsuario = blockUsuario;
const unblockUsuario = async (req, res) => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null)
        return;
    try {
        const targetId = parseInt(req.params.id, 10);
        const result = await userService_1.UserService.unblockUser(currentUserId, targetId);
        res.status(200).json({
            message: result.removed ? 'Usuário desbloqueado com sucesso.' : 'Não havia bloqueio para este usuário.',
            removed: result.removed
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.unblockUsuario = unblockUsuario;
const muteUsuario = async (req, res) => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null)
        return;
    try {
        const targetId = parseInt(req.params.id, 10);
        const result = await userService_1.UserService.muteUser(currentUserId, targetId);
        res.status(result.created ? 201 : 200).json({
            message: result.created ? 'Usuário silenciado com sucesso.' : 'Usuário já estava silenciado.',
            created: result.created
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.muteUsuario = muteUsuario;
const unmuteUsuario = async (req, res) => {
    const currentUserId = requireAuth(req, res);
    if (currentUserId === null)
        return;
    try {
        const targetId = parseInt(req.params.id, 10);
        const result = await userService_1.UserService.unmuteUser(currentUserId, targetId);
        res.status(200).json({
            message: result.removed ? 'Usuário reativado com sucesso.' : 'Usuário não estava silenciado.',
            removed: result.removed
        });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.unmuteUsuario = unmuteUsuario;
//# sourceMappingURL=usuarios.controllers.js.map