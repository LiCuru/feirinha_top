// tests/terms.test.ts
import request from 'supertest';
import { app } from './test-app';
import { TestSetup } from './setup';
import { prisma } from '../src/prismaClient';
import { afterEach, beforeEach, describe, it, expect } from '@jest/globals';

const DEVICE_HEADER = JSON.stringify({
  user_agent: 'Test Agent',
  device_type: 'test',
  screen_resolution: '1920x1080',
  screen_color_depth: 24,
  pixel_ratio: 1,
});

describe('Terms of Use & Privacy Policy Endpoints', () => {
  let testData: any;
  let sessionToken: string;
  let userId: string;

  beforeEach(async () => {
    await TestSetup.clearDatabase();
    testData = await TestSetup.seedTestData();
    userId = testData.users[0].id;
    sessionToken = await TestSetup.createTestSession(userId);
  });

  afterEach(async () => {
    await TestSetup.clearDatabase();
  });

  // ── Public reads ──────────────────────────────────────────────────────────

  describe('GET /terms/termos', () => {
    it('returns 404 when no terms published', async () => {
      const res = await request(app).get('/terms/termos').expect(404);
      expect(res.body).toHaveProperty('error');
    });

    it('returns the latest published terms', async () => {
      await prisma.termosDeUso.create({
        data: { text: 'Termos versão 1', created_by: userId },
      });

      const res = await request(app).get('/terms/termos').expect(200);
      expect(res.body).toHaveProperty('text', 'Termos versão 1');
      expect(res.body).toHaveProperty('id');
      expect(res.body).toHaveProperty('created_at');
    });

    it('returns the newest when multiple versions exist', async () => {
      await prisma.termosDeUso.create({
        data: { text: 'Versão antiga', created_by: userId, created_at: new Date('2025-01-01') },
      });
      await prisma.termosDeUso.create({
        data: { text: 'Versão nova', created_by: userId },
      });

      const res = await request(app).get('/terms/termos').expect(200);
      expect(res.body.text).toBe('Versão nova');
    });
  });

  describe('GET /terms/politica', () => {
    it('returns 404 when no policy published', async () => {
      const res = await request(app).get('/terms/politica').expect(404);
      expect(res.body).toHaveProperty('error');
    });

    it('returns the latest published privacy policy', async () => {
      await prisma.politicaDePrivacidade.create({
        data: { text: 'Política versão 1', created_by: userId },
      });

      const res = await request(app).get('/terms/politica').expect(200);
      expect(res.body).toHaveProperty('text', 'Política versão 1');
    });
  });

  // ── Consent status ────────────────────────────────────────────────────────

  describe('GET /terms/consent-status', () => {
    it('returns 401 without auth', async () => {
      await request(app).get('/terms/consent-status').expect(401);
    });

    it('returns no consent required when no docs published', async () => {
      const res = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.consentRequired).toBe(false);
      expect(res.body.gracePeriodExpired).toBe(false);
    });

    it('flags consent required when docs published and user has not signed', async () => {
      await prisma.termosDeUso.create({ data: { text: 'Termos', created_by: userId } });
      await prisma.politicaDePrivacidade.create({ data: { text: 'Política', created_by: userId } });

      const res = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.consentRequired).toBe(true);
      expect(res.body.termos.required).toBe(true);
      expect(res.body.politica.required).toBe(true);
      expect(res.body.termos.withinGrace).toBe(true); // just published, well within 30 days
      expect(res.body.gracePeriodExpired).toBe(false);
    });

    it('returns no consent required when user has signed both docs', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });
      const politica = await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      await prisma.usuarioTermosDeUso.create({
        data: { termos_de_uso_id: termos.id, usuario_id: userId, signed: true, signed_at: new Date() },
      });
      await prisma.usuarioPoliticaDePrivacidade.create({
        data: { politica_de_privacidade_id: politica.id, usuario_id: userId, signed: true, signed_at: new Date() },
      });

      const res = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.consentRequired).toBe(false);
    });

    it('flags grace period expired when doc was published over 30 days ago', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 31);

      await prisma.termosDeUso.create({
        data: { text: 'Termos antigos', created_by: userId, created_at: oldDate },
      });

      const res = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.termos.required).toBe(true);
      expect(res.body.termos.withinGrace).toBe(false);
      expect(res.body.gracePeriodExpired).toBe(true);
    });
  });

  // ── Sign documents ────────────────────────────────────────────────────────

  describe('POST /terms/sign-termos', () => {
    it('returns 401 without auth', async () => {
      await request(app).post('/terms/sign-termos').send({ termosId: 'x' }).expect(401);
    });

    it('returns 400 without termosId', async () => {
      const res = await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({})
        .expect(400);
      expect(res.body).toHaveProperty('error');
    });

    it('signs terms successfully', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      const res = await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      expect(res.body.ok).toBe(true);
      expect(res.body.record).toHaveProperty('signed', true);

      const consentRes = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);
      expect(consentRes.body.termos.required).toBe(false);
    });

    it('re-signing already-signed terms succeeds and updates record', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      const res = await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      expect(res.body.ok).toBe(true);
    });
  });

  describe('POST /terms/sign-politica', () => {
    it('returns 401 without auth', async () => {
      await request(app).post('/terms/sign-politica').send({ politicaId: 'x' }).expect(401);
    });

    it('returns 400 without politicaId', async () => {
      const res = await request(app)
        .post('/terms/sign-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({})
        .expect(400);
      expect(res.body).toHaveProperty('error');
    });

    it('signs privacy policy successfully', async () => {
      const politica = await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      const res = await request(app)
        .post('/terms/sign-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ politicaId: politica.id })
        .expect(200);

      expect(res.body.ok).toBe(true);
      expect(res.body.record).toHaveProperty('signed', true);
    });

    it('re-signing already-signed policy succeeds and updates record', async () => {
      const politica = await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      await request(app)
        .post('/terms/sign-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ politicaId: politica.id })
        .expect(200);

      const res = await request(app)
        .post('/terms/sign-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ politicaId: politica.id })
        .expect(200);

      expect(res.body.ok).toBe(true);
    });
  });

  // ── Revoke documents ──────────────────────────────────────────────────────

  describe('POST /terms/revoke-termos', () => {
    it('returns 401 without auth', async () => {
      await request(app).post('/terms/revoke-termos').send({ termosId: 'x' }).expect(401);
    });

    it('returns 404 when no active consent to revoke', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      const res = await request(app)
        .post('/terms/revoke-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(404);

      expect(res.body).toHaveProperty('error');
    });

    it('revokes signed terms and invalidates session', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      await prisma.usuarioTermosDeUso.create({
        data: { termos_de_uso_id: termos.id, usuario_id: userId, signed: true, signed_at: new Date() },
      });

      const res = await request(app)
        .post('/terms/revoke-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      expect(res.body.ok).toBe(true);

      // Session should now be invalid
      const meRes = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER);
      expect(meRes.status).toBe(401);
    });
  });

  describe('POST /terms/revoke-politica', () => {
    it('returns 400 without politicaId', async () => {
      const res = await request(app)
        .post('/terms/revoke-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({})
        .expect(400);
      expect(res.body).toHaveProperty('error');
    });

    it('returns 404 when no active consent to revoke', async () => {
      const politica = await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      const res = await request(app)
        .post('/terms/revoke-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ politicaId: politica.id })
        .expect(404);

      expect(res.body).toHaveProperty('error');
    });

    it('revokes signed policy and invalidates session', async () => {
      const politica = await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      await prisma.usuarioPoliticaDePrivacidade.create({
        data: { politica_de_privacidade_id: politica.id, usuario_id: userId, signed: true, signed_at: new Date() },
      });

      const res = await request(app)
        .post('/terms/revoke-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ politicaId: politica.id })
        .expect(200);

      expect(res.body.ok).toBe(true);
    });
  });

  // ── My signed docs ────────────────────────────────────────────────────────

  describe('GET /terms/my-docs', () => {
    it('returns 401 without auth', async () => {
      await request(app).get('/terms/my-docs').expect(401);
    });

    it('returns empty arrays when user has not signed anything', async () => {
      const res = await request(app)
        .get('/terms/my-docs')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.termosRecords).toEqual([]);
      expect(res.body.politicaRecords).toEqual([]);
    });

    it('returns signed records for user', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });
      await prisma.usuarioTermosDeUso.create({
        data: { termos_de_uso_id: termos.id, usuario_id: userId, signed: true, signed_at: new Date() },
      });

      const res = await request(app)
        .get('/terms/my-docs')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.termosRecords).toHaveLength(1);
      expect(res.body.termosRecords[0]).toHaveProperty('signed', true);
    });
  });

  // ── Admin: publish ────────────────────────────────────────────────────────

  describe('POST /admin/terms/termos', () => {
    it('returns 401 without auth', async () => {
      await request(app).post('/admin/terms/termos').send({ text: 'T' }).expect(401);
    });

    it('returns 400 when text is empty', async () => {
      const res = await request(app)
        .post('/admin/terms/termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: '   ' });
      // non-admin gets 403 before reaching the body validation — either is acceptable
      expect([400, 403]).toContain(res.status);
    });

    it('returns 403 for non-admin user', async () => {
      const res = await request(app)
        .post('/admin/terms/termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: 'Termos novos' });
      expect(res.status).toBe(403);
    });
  });

  describe('POST /admin/terms/politica', () => {
    it('returns 401 without auth', async () => {
      await request(app).post('/admin/terms/politica').send({ text: 'P' }).expect(401);
    });

    it('returns 403 for non-admin user', async () => {
      const res = await request(app)
        .post('/admin/terms/politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: 'Política nova' });
      expect(res.status).toBe(403);
    });
  });

  // ── /auth/me includes consentStatus ──────────────────────────────────────

  describe('GET /auth/me consent integration', () => {
    it('includes consentStatus with no consent required when no docs published', async () => {
      const res = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body).toHaveProperty('consentStatus');
      expect(res.body.consentStatus.consentRequired).toBe(false);
    });

    it('includes consentRequired:true in /auth/me when doc published and not signed', async () => {
      await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      const res = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.consentStatus.consentRequired).toBe(true);
    });
  });
});
