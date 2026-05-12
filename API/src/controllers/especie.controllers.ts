import { Request, Response } from 'express';
import { EspecieService } from '../services/especie/especieService';
import { VariedadeService } from '../services/especie/variedadeService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
  if (!req.user) {
    res.status(401).json({ error: 'Usuário não autenticado' });
    return null;
  }
  return String(req.user.id);
};

// ── Espécie ─────────────────────────────────────────────────────────────────

export const searchEspecies = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json(await EspecieService.search(q));
  } catch (e) { handleServiceError(e, res); }
};

export const createEspecie = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const { nome_cientifico, nome_popular, familia, genero } = req.body ?? {};
    const created = await EspecieService.create(userId, {
      nome_cientifico,
      nome_popular,
      familia: typeof familia === 'string' ? familia : null,
      genero:  typeof genero  === 'string' ? genero  : null,
    });
    res.status(201).json(created);
  } catch (e) { handleServiceError(e, res); }
};

// ── Variedade ───────────────────────────────────────────────────────────────

export const listVariedadesForEspecie = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json(await VariedadeService.listForEspecie(req.params.especieId, q));
  } catch (e) { handleServiceError(e, res); }
};

export const createVariedade = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const { nome, is_crioula } = req.body ?? {};
    const created = await VariedadeService.create(userId, {
      especie_id: req.params.especieId,
      nome,
      is_crioula: !!is_crioula,
    });
    res.status(201).json(created);
  } catch (e) { handleServiceError(e, res); }
};
