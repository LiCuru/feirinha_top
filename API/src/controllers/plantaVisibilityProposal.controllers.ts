import { Request, Response } from 'express';
import { PlantaVisibilityProposalService } from '../services/planta/plantaVisibilityProposalService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
    if (!req.user) {
        res.status(401).json({ error: 'Usuário não autenticado' });
        return null;
    }
    return String(req.user.id);
};

export const getPlantaVisibilityProposal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantaVisibilityProposalService.getOpenProposal(userId, req.params.plantaId));
    } catch (e) { handleServiceError(e, res); }
};

export const proposePlantaVisibility = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        const proposal = await PlantaVisibilityProposalService.propose(
            userId, req.params.plantaId, req.body?.visibility,
        );
        res.status(201).json(proposal);
    } catch (e) { handleServiceError(e, res); }
};

export const votePlantaVisibility = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        res.json(await PlantaVisibilityProposalService.vote(
            userId, req.params.proposalId, req.body?.vote,
        ));
    } catch (e) { handleServiceError(e, res); }
};

export const cancelPlantaVisibilityProposal = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = requireAuth(req, res);
        if (!userId) return;
        await PlantaVisibilityProposalService.cancel(userId, req.params.proposalId);
        res.status(204).end();
    } catch (e) { handleServiceError(e, res); }
};
