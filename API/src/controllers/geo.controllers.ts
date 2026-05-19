import { Request, Response } from 'express';
import { ClimaService } from '../services/geo/climaService';
import { ObservacaoLocalizacaoService } from '../services/geo/observacaoLocalizacaoService';
import { ClimaPrevisaoService } from '../services/geo/climaPrevisaoService';
import { handleServiceError } from '../middleware/errorHandler';
import '../middleware/sessionAuth';

const requireAuth = (req: Request, res: Response): string | null => {
  if (!req.user) {
    res.status(401).json({ error: 'Usuário não autenticado' });
    return null;
  }
  return String(req.user.id);
};

// Coerce a query-string value to a number; NaN when absent or invalid. The
// services' parseCoords does the real range validation and throws ValidationError.
const toNum = (v: unknown): number => (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

// ── Clima (Köppen reference + classification) ───────────────────────────────

export const listClimas = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await ClimaService.listAll());
  } catch (e) { handleServiceError(e, res); }
};

export const getClimaByCode = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await ClimaService.getByCode(req.params.koppenCode));
  } catch (e) { handleServiceError(e, res); }
};

export const classifyClima = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await ClimaService.classify(toNum(req.query.lat), toNum(req.query.lon)));
  } catch (e) { handleServiceError(e, res); }
};

// ── Localização (geographic context for observations) ───────────────────────

export const createLocalizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    const { city, state, country, latitude, longitude, solo_id, solo_source, koppen_code } =
      req.body ?? {};
    const created = await ObservacaoLocalizacaoService.create({
      city, state, country, latitude, longitude, solo_id, solo_source, koppen_code,
    });
    res.status(201).json(created);
  } catch (e) { handleServiceError(e, res); }
};

export const getLocalizacao = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await ObservacaoLocalizacaoService.getById(req.params.localizacaoId));
  } catch (e) { handleServiceError(e, res); }
};

// ── Previsão do tempo (short-range ClimAPI forecast) ────────────────────────

export const getPrevisaoTempo = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    const forecast = await ClimaPrevisaoService.getForecast(toNum(req.query.lat), toNum(req.query.lon));
    if (!forecast) {
      res.status(503).json({ error: 'Previsão do tempo indisponível no momento' });
      return;
    }
    res.json(forecast);
  } catch (e) { handleServiceError(e, res); }
};
