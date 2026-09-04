"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removePlantaImagem = exports.setPlantaImagemPrincipal = exports.addPlantaImagem = exports.listPlantaImagens = exports.updatePlantaVariedade = exports.updatePlantaEspecie = exports.updatePlantaDescricao = exports.updatePlantaNome = exports.setPlantaResponsavel = exports.restorePlanta = exports.devolverPlantaDoGrupo = exports.compartilharPlantaComGrupo = exports.listDeletedPlantas = exports.removePlanta = exports.setPlantaVisibility = exports.setPlantaPublic = exports.getPlanta = exports.listPublicPlantas = exports.listMyPlantas = exports.createPlanta = void 0;
const plantaService_1 = require("../services/planta/plantaService");
const grupoPessoaService_1 = require("../services/grupo/grupoPessoaService");
const plantaNomeService_1 = require("../services/planta/plantaNomeService");
const plantaDescricaoService_1 = require("../services/planta/plantaDescricaoService");
const plantaImagemService_1 = require("../services/planta/plantaImagemService");
const errorHandler_1 = require("../middleware/errorHandler");
const grupoContexto_1 = require("../middleware/grupoContexto");
const producaoGrupoService_1 = require("../services/producao/producaoGrupoService");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
// ── Plant CRUD ───────────────────────────────────────────────────────────────
const createPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { especie_id, variedade_id, especie_nome_cientifico, nome, descricao, imagem_id, imagem_ids } = req.body ?? {};
        // Lens: creating while in grupo context attaches the planta to the
        // grupo (requires a `producao / gerenciar` grant). O pertencimento vem
        // SÓ do header autorizado — body grupo_id deixava carimbar grupo
        // alheio sem grant nenhum.
        const contextoGrupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        const planta = await plantaService_1.PlantaService.create(userId, {
            especie_id: typeof especie_id === 'string' ? especie_id : undefined,
            variedade_id: typeof variedade_id === 'string' ? variedade_id : undefined,
            especie_nome_cientifico: typeof especie_nome_cientifico === 'string' ? especie_nome_cientifico : undefined,
            grupo_id: contextoGrupoId,
            // D42: "de quem é" — só com lente, só pessoa do grupo do header.
            responsavel_pessoa_id: await grupoPessoaService_1.GrupoPessoaService.resolverResponsavel(contextoGrupoId, req.body?.responsavel_pessoa_id),
            nome,
            descricao: typeof descricao === 'string' ? descricao : null,
            imagem_id: typeof imagem_id === 'string' ? imagem_id : undefined,
            imagem_ids: Array.isArray(imagem_ids) ? imagem_ids : undefined,
        });
        res.status(201).json({ message: 'Planta criada com sucesso', planta });
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.createPlanta = createPlanta;
const listMyPlantas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        // Lens: with an x-grupo-contexto header the same route serves the
        // grupo's plantas (requires an accepted `plantas` grant).
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'visualizar');
        res.json(grupoId ? await plantaService_1.PlantaService.listForGrupo(grupoId) : await plantaService_1.PlantaService.listMine(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listMyPlantas = listMyPlantas;
const listPublicPlantas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantaService_1.PlantaService.listPublic(userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPublicPlantas = listPublicPlantas;
const getPlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantaService_1.PlantaService.getById(req.params.plantaId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getPlanta = getPlanta;
const setPlantaPublic = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const isPublic = !!req.body?.public;
        res.json(await plantaService_1.PlantaService.setPublic(req.params.plantaId, userId, isPublic));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setPlantaPublic = setPlantaPublic;
const setPlantaVisibility = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantaService_1.PlantaService.setVisibility(req.params.plantaId, userId, req.body?.visibility));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setPlantaVisibility = setPlantaVisibility;
const removePlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantaService_1.PlantaService.remove(req.params.plantaId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removePlanta = removePlanta;
// Soft-deleted plants — the recovery list. Lente: com x-grupo-contexto lista
// as excluídas do grupo (restaurar é gerência, então o grant é `gerenciar`).
const listDeletedPlantas = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        res.json(await plantaService_1.PlantaService.listDeleted(userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listDeletedPlantas = listDeletedPlantas;
// Compartilhar com o grupo: move a planta pessoal (e o histórico dela) para a
// partição do grupo do header — que precisa vir e ser autorizado com
// `producao / gerenciar`. Só quem cadastrou move (regra no serviço).
const compartilharPlantaComGrupo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoId = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        if (!grupoId) {
            res.status(400).json({ error: 'Escolha o grupo com que compartilhar' });
            return;
        }
        res.json(await producaoGrupoService_1.ProducaoGrupoService.compartilhar('planta', req.params.plantaId, userId, grupoId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.compartilharPlantaComGrupo = compartilharPlantaComGrupo;
// Devolver para a conta pessoal de quem cadastrou (caminho inverso, mesmo cascateamento).
const devolverPlantaDoGrupo = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await producaoGrupoService_1.ProducaoGrupoService.devolver('planta', req.params.plantaId, userId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.devolverPlantaDoGrupo = devolverPlantaDoGrupo;
// Restore a soft-deleted plant back into the owner's listing.
const restorePlanta = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantaService_1.PlantaService.restore(req.params.plantaId, userId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.restorePlanta = restorePlanta;
// ── Sub-resources ────────────────────────────────────────────────────────────
/** D42: PUT /plantas/:id/responsavel — troca "de quem é" (lente do grupo dono). */
const setPlantaResponsavel = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const grupoLente = await (0, grupoContexto_1.resolveGrupoContexto)(req, userId, 'producao', 'gerenciar');
        res.json(await plantaService_1.PlantaService.setResponsavel(req.params.plantaId, userId, grupoLente, req.body?.responsavel_pessoa_id ?? null));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setPlantaResponsavel = setPlantaResponsavel;
const updatePlantaNome = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantaNomeService_1.PlantaNomeService.update(req.params.plantaId, userId, req.body?.nome ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updatePlantaNome = updatePlantaNome;
const updatePlantaDescricao = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantaDescricaoService_1.PlantaDescricaoService.update(req.params.plantaId, userId, req.body?.descricao ?? ''));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updatePlantaDescricao = updatePlantaDescricao;
const updatePlantaEspecie = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const nomeCientifico = typeof req.body?.especie_nome_cientifico === 'string'
            ? req.body.especie_nome_cientifico
            : '';
        res.json(await plantaService_1.PlantaService.setEspecieByName(req.params.plantaId, userId, nomeCientifico));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updatePlantaEspecie = updatePlantaEspecie;
const updatePlantaVariedade = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const raw = req.body?.variedade_id;
        const variedadeId = typeof raw === 'string' ? raw : null;
        res.json(await plantaService_1.PlantaService.setVariedade(req.params.plantaId, userId, variedadeId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.updatePlantaVariedade = updatePlantaVariedade;
const listPlantaImagens = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantaImagemService_1.PlantaImagemService.list(userId, req.params.plantaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.listPlantaImagens = listPlantaImagens;
const addPlantaImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const { imagem_id, principal } = req.body ?? {};
        const img = await plantaImagemService_1.PlantaImagemService.add(userId, req.params.plantaId, imagem_id, !!principal);
        res.status(201).json(img);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.addPlantaImagem = addPlantaImagem;
const setPlantaImagemPrincipal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantaImagemService_1.PlantaImagemService.setPrincipal(userId, req.params.plantaId, req.params.plantaImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.setPlantaImagemPrincipal = setPlantaImagemPrincipal;
const removePlantaImagem = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantaImagemService_1.PlantaImagemService.remove(userId, req.params.plantaId, req.params.plantaImagemId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.removePlantaImagem = removePlantaImagem;
//# sourceMappingURL=planta.controllers.js.map