// Controller-layer tests for vitrineVisita.controllers.ts — the service is
// mocked; here only auth gating, status codes and argument mapping.
import request from 'supertest';
import express, { Express } from 'express';
import { registrarVisitaVitrine, getVisitasDaMinhaVitrine } from '../src/controllers/vitrineVisita.controllers';
import { VitrineVisitaService } from '../src/services/marketplace/vitrineVisitaService';

jest.mock('../src/services/marketplace/vitrineVisitaService');
const svc = VitrineVisitaService as jest.Mocked<typeof VitrineVisitaService>;

describe('VitrineVisita controllers', () => {
  let app: Express;
  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      if (req.headers['x-no-auth'] !== '1') (req as any).user = { id: 'user-1', email: 'u@test.com' };
      next();
    });
    app.post('/vitrines/visita', registrarVisitaVitrine);
    app.get('/auth/vitrines/:tipo/:slug/visitas', getVisitasDaMinhaVitrine);
  });
  beforeEach(() => jest.clearAllMocks());

  it('POST /vitrines/visita → 204 e repassa o User-Agent ao serviço', async () => {
    svc.registrar.mockResolvedValue(undefined);
    const res = await request(app).post('/vitrines/visita').set('User-Agent', 'X Instagram 1.0')
      .send({ vitrine_tipo: 'grupo', vitrine_slug: 'feira', referrer: '', host: 'app.test' });
    expect(res.status).toBe(204);
    expect(svc.registrar).toHaveBeenCalledWith(expect.objectContaining({ vitrine_tipo: 'grupo', vitrine_slug: 'feira' }), 'X Instagram 1.0');
  });

  it('GET visitas: 401 sem login, 400 tipo inválido', async () => {
    expect((await request(app).get('/auth/vitrines/usuario/maria/visitas').set('x-no-auth', '1')).status).toBe(401);
    expect((await request(app).get('/auth/vitrines/loja/maria/visitas')).status).toBe(400);
  });

  it('GET visitas: 404 / 403 / 200 conforme podeVerResumo', async () => {
    svc.podeVerResumo.mockResolvedValueOnce('nao_encontrado');
    expect((await request(app).get('/auth/vitrines/usuario/maria/visitas')).status).toBe(404);
    svc.podeVerResumo.mockResolvedValueOnce('sem_permissao');
    expect((await request(app).get('/auth/vitrines/grupo/feira/visitas')).status).toBe(403);
    svc.podeVerResumo.mockResolvedValueOnce('ok');
    svc.resumoDaVitrine.mockResolvedValueOnce({ periodo_dias: 7, total: 2, por_origem: [{ origem: 'whatsapp', total: 2 }] });
    const res = await request(app).get('/auth/vitrines/grupo/feira/visitas?dias=7');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(svc.podeVerResumo).toHaveBeenCalledWith('grupo', 'feira', 'user-1');
    expect(svc.resumoDaVitrine).toHaveBeenCalledWith('grupo', 'feira', 7);
  });
});
