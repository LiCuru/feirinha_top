import { Request, Response } from 'express';
import { ClimaService } from '../services/geo/climaService';
import { ObservacaoLocalizacaoService } from '../services/geo/observacaoLocalizacaoService';
import { ClimaPrevisaoService } from '../services/geo/climaPrevisaoService';
import { ZarcService } from '../services/geo/zarcService';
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

// ── ZARC (zoneamento agrícola de risco climático) ───────────────────────────

// Parse an optional ISO date query param; throws nothing — returns null when
// absent, and the caller rejects an unparseable value.
const toDate = (v: unknown): Date | null => {
  if (typeof v !== 'string' || v.trim() === '') return null;
  const d = new Date(v.trim());
  return Number.isNaN(d.getTime()) ? new Date(NaN) : d;
};

export const assessZarc = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;

    const especieId = typeof req.query.especie_id === 'string' ? req.query.especie_id.trim() : '';
    if (!especieId) {
      res.status(400).json({ error: 'especie_id é obrigatório', code: 'VALIDATION_ERROR' });
      return;
    }
    const dataPlantio = toDate(req.query.data);
    if (dataPlantio && Number.isNaN(dataPlantio.getTime())) {
      res.status(400).json({ error: 'data inválida (use YYYY-MM-DD)', code: 'VALIDATION_ERROR' });
      return;
    }
    const soloTipo = toNum(req.query.solo_tipo);

    res.json(await ZarcService.assessByEspecie({
      especieId,
      latitude: toNum(req.query.lat),
      longitude: toNum(req.query.lon),
      soloTextural: Number.isFinite(soloTipo) ? soloTipo : null,
      dataPlantio,
      cicloGrupo: typeof req.query.ciclo_grupo === 'string' ? req.query.ciclo_grupo : null,
      manejo: typeof req.query.manejo === 'string' ? req.query.manejo : null,
      safra: typeof req.query.safra === 'string' ? req.query.safra : null,
    }));
  } catch (e) { handleServiceError(e, res); }
};

// "What to plant" — given a place (coords or município code) and a date, the
// crops whose ZARC window is open now. The inverse of assessZarc.
export const recommendZarcCrops = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;

    const dataPlantio = toDate(req.query.data);
    if (!dataPlantio || Number.isNaN(dataPlantio.getTime())) {
      res.status(400).json({ error: 'data é obrigatória (use YYYY-MM-DD)', code: 'VALIDATION_ERROR' });
      return;
    }
    const lat = toNum(req.query.lat);
    const lon = toNum(req.query.lon);
    const soloTipo = toNum(req.query.solo_tipo);

    res.json(await ZarcService.recommendCrops({
      latitude: Number.isFinite(lat) ? lat : undefined,
      longitude: Number.isFinite(lon) ? lon : undefined,
      municipioIbge: typeof req.query.municipio === 'string' ? req.query.municipio : null,
      dataPlantio,
      soloTextural: Number.isFinite(soloTipo) ? soloTipo : null,
      manejo: typeof req.query.manejo === 'string' ? req.query.manejo : null,
      safra: typeof req.query.safra === 'string' ? req.query.safra : null,
    }));
  } catch (e) { handleServiceError(e, res); }
};

export const listZarcRecomendacoes = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    res.json(await ZarcService.listRecomendacoes({
      latitude: toNum(req.query.lat),
      longitude: toNum(req.query.lon),
      zarcCropCode: typeof req.query.crop === 'string' ? req.query.crop : null,
      safra: typeof req.query.safra === 'string' ? req.query.safra : null,
    }));
  } catch (e) { handleServiceError(e, res); }
};

// Coordenada do device → município IBGE. É como o Mercado "pina" a
// localização do comprador antes de mostrar os produtos: o navegador entrega
// lat/lon (navigator.geolocation), aqui viram {geocodigo, nome, uf}, e o
// frontend repassa isso na busca da vitrine (loc_ibge/loc_cidade/loc_uf) para
// os selos de entrega local e retirada no local refletirem quem realmente
// atende aquele endereço.
//
// 404 quando a coordenada não resolve (sem LOCATIONIQ_API_KEY, ou município
// sem linha de referência) — o frontend cai no seletor manual de município.
export const getMunicipioPorCoordenada = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    const lat = toNum(req.query.lat);
    const lon = toNum(req.query.lon);
    if (!Number.isFinite(lat as number) || !Number.isFinite(lon as number)) {
      res.status(400).json({ error: 'informe lat e lon', code: 'VALIDATION_ERROR' });
      return;
    }
    const municipio = await ZarcService.municipioDeCoordenada(lat as number, lon as number);
    if (!municipio) {
      res.status(404).json({ error: 'Não foi possível identificar seu município', code: 'MUNICIPIO_NAO_RESOLVIDO' });
      return;
    }
    res.json(municipio);
  } catch (e) { handleServiceError(e, res); }
};

// Município reference search — powers the município picker in the
// "risco ZARC ao longo do ano" graph.
export const searchZarcMunicipios = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json(await ZarcService.searchMunicipios(q));
  } catch (e) { handleServiceError(e, res); }
};

// Culture (ZARC `cultura_nome`) search — powers the culture picker in the
// "risco ZARC ao longo do ano" graph. Returns distinct
// `{ zarc_crop_code, cultura_nome }` pairs from the imported ZARC data, so
// the dropdown can pass `zarc_crop_code` straight to `risco-anual` without
// going through the `especie` table.
export const searchZarcCulturas = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json(await ZarcService.searchCulturas(q));
  } catch (e) { handleServiceError(e, res); }
};

// Risk-over-the-year curve(s) for one espécie (or crop code) — one line per
// soil×management combo. Location is either an explicit município IBGE code or a
// coordinate (the "use my location" path, reverse-geocoded to a município).
export const getZarcRiscoAnual = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;

    const municipio = typeof req.query.municipio === 'string' ? req.query.municipio.trim() : '';
    const lat = toNum(req.query.lat);
    const lon = toNum(req.query.lon);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
    if (!municipio && !hasCoords) {
      res.status(400).json({ error: 'informe municipio ou lat/lon', code: 'VALIDATION_ERROR' });
      return;
    }
    const especieId = typeof req.query.especie_id === 'string' ? req.query.especie_id.trim() : '';

    res.json(await ZarcService.riskOverYear({
      especieId: especieId || null,
      zarcCropCode: typeof req.query.crop === 'string' ? req.query.crop : null,
      municipioIbge: municipio || null,
      latitude: hasCoords ? lat : null,
      longitude: hasCoords ? lon : null,
      safra: typeof req.query.safra === 'string' ? req.query.safra : null,
    }));
  } catch (e) { handleServiceError(e, res); }
};
