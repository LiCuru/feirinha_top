import { Request, Response } from 'express';
import { EspecieService } from '../services/especie/especieService';
import { VariedadeService } from '../services/especie/variedadeService';
import { EspecieUnificacaoService } from '../services/especie/especieUnificacaoService';
import { handleServiceError, ForbiddenError } from '../middleware/errorHandler';
import { prisma } from '../prismaClient';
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

// ── Planta admin: species deduplication ─────────────────────────────────────

export const mergeEspecies = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const { especie_duplicada_id, especie_canonica_id, motivo } = req.body ?? {};
    const result = await EspecieUnificacaoService.merge(
      userId,
      typeof especie_duplicada_id === 'string' ? especie_duplicada_id : '',
      typeof especie_canonica_id === 'string' ? especie_canonica_id : '',
      typeof motivo === 'string' ? motivo : null,
    );
    res.status(201).json({ message: 'Espécies unificadas com sucesso', unificacao: result });
  } catch (e) { handleServiceError(e, res); }
};

export const listEspecieUnificacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    // Teto (2026-10-21): ?limit=1e9 por quem tem o grant não pode varrer a tabela.
    const limit = Math.min(Math.max(Math.floor(Number(req.query.limit)) || 50, 1), 200);
    const offset = Math.max(Math.floor(Number(req.query.offset)) || 0, 0);
    res.json(await EspecieUnificacaoService.listHistory(limit, offset));
  } catch (e) { handleServiceError(e, res); }
};

export const desfazerUnificacao = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = requireAuth(req, res);
    if (!userId) return;
    const result = await EspecieUnificacaoService.unmerge(userId, req.params.unificacaoId);
    res.json({ message: 'Unificação desfeita com sucesso', unificacao: result });
  } catch (e) { handleServiceError(e, res); }
};
