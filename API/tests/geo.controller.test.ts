// tests/geo.controller.test.ts
// Controller-layer tests for geo.controllers.ts. The geographic services are
// mocked, so these assert only the controller's job: auth gating, request →
// service-argument mapping, status codes, and error translation.
import request from 'supertest';
import express, { Express } from 'express';
import {
  listClimas, classifyClima, getClimaByCode,
  createLocalizacao, getLocalizacao, getPrevisaoTempo,
} from '../src/controllers/geo.controllers';
import { ClimaService } from '../src/services/geo/climaService';
import { ObservacaoLocalizacaoService } from '../src/services/geo/observacaoLocalizacaoService';
import { ClimaPrevisaoService } from '../src/services/geo/climaPrevisaoService';
import { NotFoundError, ValidationError } from '../src/middleware/errorHandler';

jest.mock('../src/services/geo/climaService');
jest.mock('../src/services/geo/observacaoLocalizacaoService');
jest.mock('../src/services/geo/climaPrevisaoService');

const climaSvc = ClimaService as jest.Mocked<typeof ClimaService>;
const localizacaoSvc = ObservacaoLocalizacaoService as jest.Mocked<typeof ObservacaoLocalizacaoService>;
const previsaoSvc = ClimaPrevisaoService as jest.Mocked<typeof ClimaPrevisaoService>;

describe('Geo Controllers', () => {
  let app: Express;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    // Stub the auth layer: populate req.user unless a request opts out via the
    // x-no-auth header — that header lets a test exercise the 401 path.
    app.use((req, _res, next) => {
      if (req.headers['x-no-auth'] !== '1') {
        (req as any).user = { id: 'user-1', email: 'u@test.com' };
      }
      next();
    });
    app.get('/auth/clima', listClimas);
    app.get('/auth/clima/classificar', classifyClima);
    app.get('/auth/clima/codigo/:koppenCode', getClimaByCode);
    app.post('/auth/localizacoes', createLocalizacao);
    app.get('/auth/localizacoes/:localizacaoId', getLocalizacao);
    app.get('/auth/previsao-tempo', getPrevisaoTempo);
  });

  beforeEach(() => jest.clearAllMocks());

  // ── GET /auth/clima ───────────────────────────────────────────────────────
  describe('GET /auth/clima', () => {
    it('returns the Köppen reference list', async () => {
      const rows = [{ id: 'c1', koppen_code: 'Af', koppen_label: 'Tropical rainforest' }];
      climaSvc.listAll.mockResolvedValue(rows as any);

      const res = await request(app).get('/auth/clima');

      expect(res.status).toBe(200);
      expect(res.body).toEqual(rows);
      expect(climaSvc.listAll).toHaveBeenCalledTimes(1);
    });

    it('rejects an unauthenticated request with 401', async () => {
      const res = await request(app).get('/auth/clima').set('x-no-auth', '1');

      expect(res.status).toBe(401);
      expect(climaSvc.listAll).not.toHaveBeenCalled();
    });

    it('translates an unexpected service error to 500', async () => {
      climaSvc.listAll.mockRejectedValue(new Error('db down'));

      const res = await request(app).get('/auth/clima');

      expect(res.status).toBe(500);
      expect(res.body.code).toBe('INTERNAL_ERROR');
    });
  });

  // ── GET /auth/clima/classificar ───────────────────────────────────────────
  describe('GET /auth/clima/classificar', () => {
    it('classifies the lat/lon query pair', async () => {
      climaSvc.classify.mockResolvedValue({
        clima_id: 'c1', koppen_code: 'Cfa', from_cache: false,
      });

      const res = await request(app).get('/auth/clima/classificar?lat=-23.5&lon=-46.6');

      expect(res.status).toBe(200);
      expect(res.body.koppen_code).toBe('Cfa');
      expect(climaSvc.classify).toHaveBeenCalledWith(-23.5, -46.6);
    });

    it('returns 400 when the service rejects the coordinates', async () => {
      climaSvc.classify.mockRejectedValue(new ValidationError('Coordenadas inválidas'));

      const res = await request(app).get('/auth/clima/classificar?lat=999&lon=0');

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });
  });

  // ── GET /auth/clima/codigo/:koppenCode ────────────────────────────────────
  describe('GET /auth/clima/codigo/:koppenCode', () => {
    it('returns the reference row for a code', async () => {
      climaSvc.getByCode.mockResolvedValue({ id: 'c1', koppen_code: 'Af' } as any);

      const res = await request(app).get('/auth/clima/codigo/Af');

      expect(res.status).toBe(200);
      expect(climaSvc.getByCode).toHaveBeenCalledWith('Af');
    });

    it('returns 404 for an unknown code', async () => {
      climaSvc.getByCode.mockRejectedValue(new NotFoundError('Classificação climática'));

      const res = await request(app).get('/auth/clima/codigo/ZZ');

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  // ── POST /auth/localizacoes ───────────────────────────────────────────────
  describe('POST /auth/localizacoes', () => {
    it('creates a location and returns 201', async () => {
      const created = { id: 'loc-1', city: 'São Paulo', clima_id: 'c1' };
      localizacaoSvc.create.mockResolvedValue(created as any);
      const body = {
        city: 'São Paulo', state: 'SP', country: 'Brasil',
        latitude: -23.5, longitude: -46.6,
      };

      const res = await request(app).post('/auth/localizacoes').send(body);

      expect(res.status).toBe(201);
      expect(res.body).toEqual(created);
      expect(localizacaoSvc.create).toHaveBeenCalledWith(
        expect.objectContaining({ city: 'São Paulo', latitude: -23.5, longitude: -46.6 }),
      );
    });

    it('returns 400 when the service rejects a lone coordinate', async () => {
      localizacaoSvc.create.mockRejectedValue(
        new ValidationError('Informe latitude e longitude juntas, ou nenhuma das duas'),
      );

      const res = await request(app).post('/auth/localizacoes').send({ latitude: -23.5 });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('returns 404 when a manual solo_id does not exist', async () => {
      localizacaoSvc.create.mockRejectedValue(new NotFoundError('Solo'));

      const res = await request(app)
        .post('/auth/localizacoes')
        .send({ solo_id: '00000000-0000-0000-0000-000000000000' });

      expect(res.status).toBe(404);
    });
  });

  // ── GET /auth/localizacoes/:localizacaoId ─────────────────────────────────
  describe('GET /auth/localizacoes/:localizacaoId', () => {
    it('returns a location by id', async () => {
      localizacaoSvc.getById.mockResolvedValue({ id: 'loc-1' } as any);

      const res = await request(app).get('/auth/localizacoes/loc-1');

      expect(res.status).toBe(200);
      expect(localizacaoSvc.getById).toHaveBeenCalledWith('loc-1');
    });

    it('returns 404 for an unknown location', async () => {
      localizacaoSvc.getById.mockRejectedValue(new NotFoundError('Localização'));

      const res = await request(app).get('/auth/localizacoes/missing');

      expect(res.status).toBe(404);
    });
  });

  // ── GET /auth/previsao-tempo ──────────────────────────────────────────────
  describe('GET /auth/previsao-tempo', () => {
    it('returns the forecast for a coordinate', async () => {
      previsaoSvc.getForecast.mockResolvedValue({
        latitude: -23.5, longitude: -46.6,
        data_execucao: new Date('2026-05-16'),
        previsao: { temp: [20, 22] },
        expires_at: new Date('2026-05-17'),
        from_cache: false, stale: false,
      });

      const res = await request(app).get('/auth/previsao-tempo?lat=-23.5&lon=-46.6');

      expect(res.status).toBe(200);
      expect(res.body.from_cache).toBe(false);
      expect(previsaoSvc.getForecast).toHaveBeenCalledWith(-23.5, -46.6);
    });

    it('returns 503 when no forecast is available', async () => {
      previsaoSvc.getForecast.mockResolvedValue(null);

      const res = await request(app).get('/auth/previsao-tempo?lat=-23.5&lon=-46.6');

      expect(res.status).toBe(503);
      expect(res.body.error).toMatch(/indisponível/i);
    });

    it('returns 400 when the service rejects the coordinates', async () => {
      previsaoSvc.getForecast.mockRejectedValue(new ValidationError('Coordenadas inválidas'));

      const res = await request(app).get('/auth/previsao-tempo?lat=abc&lon=abc');

      expect(res.status).toBe(400);
    });
  });
});
