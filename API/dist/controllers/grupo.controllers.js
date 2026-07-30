"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateGrupo = exports.updateGrupoHorarios = exports.updateGrupoBio = exports.getMinhasPermissoesGrupo = exports.getGrupoPublicoBySlug = exports.getGrupo = exports.listMyGrupos = exports.createGrupo = void 0;
const grupoService_1 = require("../services/grupo/grupoService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const createGrupo = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { nome, slug, cnpj, pix_key, pix_key_type, is_vendedor } = req.body ?? {};
        if (typeof nome !== 'string') {
            res.status(400).json({ error: 'Nome do grupo é obrigatório' });
            return;
        }
        const grupo = await grupoService_1.GrupoService.create(String(req.user.id), {
            nome,
            slug: typeof slug === 'string' ? slug : undefined,
            cnpj: typeof cnpj === 'string' ? cnpj : undefined,
            pix_key: typeof pix_key === 'string' ? pix_key : undefined,
            pix_key_type: typeof pix_key_type === 'string' ? pix_key_type : undefined,
            is_vendedor: typeof is_vendedor === 'boolean' ? is_vendedor : undefined,
        });
        res.status(201).json({ message: 'Grupo criado com sucesso', grupo });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.createGrupo = createGrupo;
const listMyGrupos = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const data = await grupoService_1.GrupoService.listMine(String(req.user.id));
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.listMyGrupos = listMyGrupos;
const getGrupo = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const grupo = await grupoService_1.GrupoService.getById(req.params.grupoId, String(req.user.id));
        res.status(200).json(grupo);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getGrupo = getGrupo;
/** Public grupo profile by slug — unauthenticated, linked from product cards. */
const getGrupoPublicoBySlug = async (req, res) => {
    try {
        res.status(200).json(await grupoService_1.GrupoService.getPublicBySlug(req.params.username_slug));
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getGrupoPublicoBySlug = getGrupoPublicoBySlug;
/** The caller's own grants on the grupo — drives the per-surface access tags. */
const getMinhasPermissoesGrupo = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const data = await grupoService_1.GrupoService.getOwnPermissions(req.params.grupoId, String(req.user.id));
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.getMinhasPermissoesGrupo = getMinhasPermissoesGrupo;
/** Set the grupo's description (append-only GrupoBio history). */
const updateGrupoBio = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const bio = typeof req.body?.bio === 'string' ? req.body.bio : '';
        const data = await grupoService_1.GrupoService.updateBio(req.params.grupoId, String(req.user.id), bio);
        res.status(200).json(data);
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateGrupoBio = updateGrupoBio;
/** Set/clear the grupo's horário dos pedidos / das entregas windows. */
const updateGrupoHorarios = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const data = await grupoService_1.GrupoService.updateHorarios(req.params.grupoId, String(req.user.id), req.body ?? {});
        res.status(200).json({ message: 'Horários atualizados com sucesso', ...data });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateGrupoHorarios = updateGrupoHorarios;
const updateGrupo = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Usuário não autenticado' });
            return;
        }
        const { slug, cnpj, pix_key, pix_key_type, is_vendedor } = req.body ?? {};
        const update = {};
        if (slug !== undefined)
            update.slug = typeof slug === 'string' ? slug : null;
        if (cnpj !== undefined)
            update.cnpj = typeof cnpj === 'string' ? cnpj : null;
        if (pix_key !== undefined)
            update.pix_key = typeof pix_key === 'string' ? pix_key : null;
        if (pix_key_type !== undefined)
            update.pix_key_type = typeof pix_key_type === 'string' ? pix_key_type : null;
        if (typeof is_vendedor === 'boolean')
            update.is_vendedor = is_vendedor;
        const grupo = await grupoService_1.GrupoService.update(req.params.grupoId, String(req.user.id), update);
        res.status(200).json({ message: 'Grupo atualizado', grupo });
    }
    catch (error) {
        (0, errorHandler_1.handleServiceError)(error, res);
    }
};
exports.updateGrupo = updateGrupo;
//# sourceMappingURL=grupo.controllers.js.map