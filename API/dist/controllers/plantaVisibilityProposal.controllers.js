"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelPlantaVisibilityProposal = exports.votePlantaVisibility = exports.proposePlantaVisibility = exports.getPlantaVisibilityProposal = void 0;
const plantaVisibilityProposalService_1 = require("../services/planta/plantaVisibilityProposalService");
const errorHandler_1 = require("../middleware/errorHandler");
require("../middleware/sessionAuth");
const requireAuth = (req, res) => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};
const getPlantaVisibilityProposal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantaVisibilityProposalService_1.PlantaVisibilityProposalService.getOpenProposal(userId, req.params.plantaId));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.getPlantaVisibilityProposal = getPlantaVisibilityProposal;
const proposePlantaVisibility = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        const proposal = await plantaVisibilityProposalService_1.PlantaVisibilityProposalService.propose(userId, req.params.plantaId, req.body?.visibility);
        res.status(201).json(proposal);
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.proposePlantaVisibility = proposePlantaVisibility;
const votePlantaVisibility = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        res.json(await plantaVisibilityProposalService_1.PlantaVisibilityProposalService.vote(userId, req.params.proposalId, req.body?.vote));
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.votePlantaVisibility = votePlantaVisibility;
const cancelPlantaVisibilityProposal = async (req, res) => {
    try {
        const userId = requireAuth(req, res);
        if (!userId)
            return;
        await plantaVisibilityProposalService_1.PlantaVisibilityProposalService.cancel(userId, req.params.proposalId);
        res.status(204).end();
    }
    catch (e) {
        (0, errorHandler_1.handleServiceError)(e, res);
    }
};
exports.cancelPlantaVisibilityProposal = cancelPlantaVisibilityProposal;
//# sourceMappingURL=plantaVisibilityProposal.controllers.js.map