import { Request, Response } from 'express';
import { ClimaService } from '../services/geo/climaService';
import { ObservacaoLocalizacaoService } from '../services/geo/observacaoLocalizacaoService';
import { ClimaPrevisaoService } from '../services/geo/climaPrevisaoService';
import { ZarcService } from '../services/geo/zarcService';
import { handleServiceError } from '../middleware/errorHandler';
import { IpLocalidadeService } from '../services/security/ipLocalidadeService';
import { getClientIP } from '../utils/getClientIP';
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
/** Cabeçalho de request como string aparada ('' quando ausente). */
const hdr = (req: Request, nome: string): string => { const v = req.headers[nome]; return typeof v === 'string' ? v.trim() : ''; };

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
    const viewerId = requireAuth(req, res);
    if (!viewerId) return;
    res.json(await ObservacaoLocalizacaoService.getById(req.params.localizacaoId, viewerId));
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
// ── Município do comprador ────────────────────────────────────────────────────
// Cada um dos três endpoints abaixo existe em duas versões: a autenticada
// (/auth/geo/...) e a pública (/geo/...), para a feirinha deslogada escolher a
// cidade como a logada. Nenhum lê ou grava dado de usuário; o que devolvem é
// o município (IBGE), dado público. O risco da versão pública é de ABUSO, não
// de vazamento: a reversão de coordenada consome cota da LocationIQ e a
// consulta de IP vai ao ip-api.com. Por isso, no público: limitador por IP
// (index.ts), coordenada só dentro do Brasil (não gasta chamada externa com
// lixo) e sugestão SÓ pelos cabeçalhos da Cloudflare — o IP de quem não tem
// conta não é mandado a terceiro. Ver docs/ACHADOS_DE_SEGURANCA.md.

// Caixa que cobre o território brasileiro (com folga). Coordenada fora dela
// não pode virar município do IBGE — responde 400 sem consultar ninguém.
const BRASIL = { latMin: -34.5, latMax: 6, lonMin: -74.5, lonMax: -33.5 };
const dentroDoBrasil = (lat: number, lon: number): boolean =>
  lat >= BRASIL.latMin && lat <= BRASIL.latMax && lon >= BRASIL.lonMin && lon <= BRASIL.lonMax;

async function responderMunicipioPorCoordenada(req: Request, res: Response, publico: boolean): Promise<void> {
  const lat = toNum(req.query.lat);
  const lon = toNum(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    res.status(400).json({ error: 'informe lat e lon', code: 'VALIDATION_ERROR' });
    return;
  }
  if (publico && !dentroDoBrasil(lat, lon)) {
    res.status(400).json({ error: 'coordenada fora do Brasil', code: 'VALIDATION_ERROR' });
    return;
  }
  const municipio = await ZarcService.municipioDeCoordenada(lat, lon);
  if (!municipio) {
    res.status(404).json({ error: 'Não foi possível identificar seu município', code: 'MUNICIPIO_NAO_RESOLVIDO' });
    return;
  }
  res.json(municipio);
}

export const getMunicipioPorCoordenada = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    await responderMunicipioPorCoordenada(req, res, false);
  } catch (e) { handleServiceError(e, res); }
};

/** Versão pública (feirinha deslogada): sem login, com limitador por IP e só coordenada no Brasil. */
export const getMunicipioPorCoordenadaPublico = async (req: Request, res: Response): Promise<void> => {
  try {
    await responderMunicipioPorCoordenada(req, res, true);
  } catch (e) { handleServiceError(e, res); }
};

/** Cidade/UF que a Cloudflare anota no request (só Brasil); null sem os cabeçalhos. */
function candidatoCloudflare(req: Request): { cidade: string; uf: string } | null {
  if (hdr(req, 'cf-ipcountry').toUpperCase() !== 'BR') return null;
  const cidade = hdr(req, 'cf-ipcity');
  const uf = hdr(req, 'cf-region-code').toUpperCase();
  return cidade && /^[A-Z]{2}$/.test(uf) ? { cidade, uf } : null;
}

async function responderMunicipioSugerido(res: Response, candidato: { cidade: string; uf: string } | null): Promise<void> {
  const municipio = candidato ? await ZarcService.municipioPorNomeUf(candidato.cidade, candidato.uf) : null;
  if (!municipio) {
    res.status(404).json({ error: 'Não foi possível sugerir um município', code: 'MUNICIPIO_NAO_SUGERIDO' });
    return;
  }
  res.json({ ...municipio, fonte: 'rede' });
}

/**
 * Sugestão de município pela rede: cabeçalhos da Cloudflare primeiro e, sem
 * eles, a localidade do IP (ip-api.com). Não pina nada — a tela oferece
 * "parece que você está em X" e a pessoa confirma.
 */
export const getMunicipioSugerido = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!requireAuth(req, res)) return;
    const candidato = candidatoCloudflare(req) ?? await IpLocalidadeService.cidadeDoIP(getClientIP(req) ?? null);
    await responderMunicipioSugerido(res, candidato);
  } catch (e) { handleServiceError(e, res); }
};

/**
 * Versão pública: SÓ os cabeçalhos da Cloudflare. Sem eles responde 404 em
 * vez de consultar o ip-api.com — o IP de quem não tem conta não sai daqui.
 */
export const getMunicipioSugeridoPublico = async (req: Request, res: Response): Promise<void> => {
  try {
    await responderMunicipioSugerido(res, candidatoCloudflare(req));
  } catch (e) { handleServiceError(e, res); }
};

/** Busca de município por nome (base IBGE local), sem login. Menos de 2 letras → lista vazia, sem consultar o banco. */
export const searchMunicipiosPublico = async (req: Request, res: Response): Promise<void> => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    if (q.length < 2) { res.json([]); return; }
    res.json(await ZarcService.searchMunicipios(q));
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
