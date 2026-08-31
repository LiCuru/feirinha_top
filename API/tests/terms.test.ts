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

// Publicação exige DOC_MIN_CHARS (200) — um ToS real tem parágrafos. Os
// textos dos testes continuam curtos e legíveis; `longo` só completa o mínimo.
function longo(t: string): string { return t + ' ' + 'Lorem ipsum dolor sit amet. '.repeat(10); }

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

    it('returns the newest non-revoked when multiple versions exist', async () => {
      await prisma.termosDeUso.create({
        data: { text: 'Versão antiga', created_by: userId, created_at: new Date('2025-01-01') },
      });
      await prisma.termosDeUso.create({
        data: { text: 'Versão nova', created_by: userId },
      });

      const res = await request(app).get('/terms/termos').expect(200);
      expect(res.body.text).toBe('Versão nova');
    });

    it('skips revoked versions', async () => {
      await prisma.termosDeUso.create({
        data: { text: 'Revogado', created_by: userId, revoked: true, revoked_at: new Date() },
      });
      await prisma.termosDeUso.create({
        data: { text: 'Atual', created_by: userId },
      });

      const res = await request(app).get('/terms/termos').expect(200);
      expect(res.body.text).toBe('Atual');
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
      expect(res.body.termos.required).toBe(false);
      expect(res.body.politica.required).toBe(false);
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
      expect(res.body.termos.signedActiveVersionId).toBeNull();
      expect(res.body.politica.signedActiveVersionId).toBeNull();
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
      expect(res.body.termos.signedActiveVersionId).toBe(termos.id);
      expect(res.body.politica.signedActiveVersionId).toBe(politica.id);
    });

    it('treats a signed-but-revoked-by-system version as still valid while data_limite is in the future', async () => {
      const inThirtyDays = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const oldTermos = await prisma.termosDeUso.create({
        data: {
          text: 'Termos antigos',
          created_by: userId,
          revoked: true,
          revoked_at: new Date(),
          revoked_by: userId,
          data_limite: inThirtyDays,
        },
      });
      // User signed the old version before it was system-revoked.
      await prisma.usuarioTermosDeUso.create({
        data: { termos_de_uso_id: oldTermos.id, usuario_id: userId, signed: true, signed_at: new Date() },
      });

      const res = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.termos.required).toBe(false);
      expect(res.body.termos.signedActiveVersionId).toBe(oldTermos.id);
    });

    it('flags consent required when the only signed version has data_limite in the past', async () => {
      const inThePast = new Date(Date.now() - 24 * 60 * 60 * 1000); // yesterday
      const expiredTermos = await prisma.termosDeUso.create({
        data: {
          text: 'Termos expirados',
          created_by: userId,
          revoked: true,
          revoked_at: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000),
          revoked_by: userId,
          data_limite: inThePast,
        },
      });
      // A current (replacement) termos exists too, otherwise there is nothing to require.
      await prisma.termosDeUso.create({
        data: { text: 'Termos atuais', created_by: userId },
      });
      await prisma.usuarioTermosDeUso.create({
        data: { termos_de_uso_id: expiredTermos.id, usuario_id: userId, signed: true, signed_at: new Date('2025-01-01') },
      });

      const res = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.termos.required).toBe(true);
      expect(res.body.termos.signedActiveVersionId).toBeNull();
      expect(res.body.consentRequired).toBe(true);
    });
  });

  // ── Sign documents (append-only history) ─────────────────────────────────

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

    it('signs terms successfully and clears consentRequired', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      const res = await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      expect(res.body.ok).toBe(true);
      expect(res.body.record).toHaveProperty('signed', true);
      expect(res.body.record).toHaveProperty('revoked', false);

      const consentRes = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);
      expect(consentRes.body.termos.required).toBe(false);
    });

    it('append-only: re-signing the same doc creates a new row, not an update', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      const rows = await prisma.usuarioTermosDeUso.findMany({
        where: { usuario_id: userId, termos_de_uso_id: termos.id },
      });
      expect(rows).toHaveLength(2);
      expect(rows.every(r => r.signed === true && r.revoked === false)).toBe(true);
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
  });

  // ── Revoke documents (append-only) ────────────────────────────────────────

  describe('POST /terms/revoke-termos', () => {
    it('returns 401 without auth', async () => {
      await request(app).post('/terms/revoke-termos').send({ termosId: 'x' }).expect(401);
    });

    it('always records a revoke event, even when no prior sign exists', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      const res = await request(app)
        .post('/terms/revoke-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      expect(res.body.ok).toBe(true);

      const rows = await prisma.usuarioTermosDeUso.findMany({
        where: { usuario_id: userId, termos_de_uso_id: termos.id },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0].revoked).toBe(true);
      expect(rows[0].signed).toBe(false);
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

    it('append-only history: sign → revoke → sign produces 3 rows and consent is restored', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });
      const politica = await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      // Sign termos and politica so the user is consented.
      await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);
      await request(app)
        .post('/terms/sign-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ politicaId: politica.id })
        .expect(200);

      // Revoke termos (this also kills the session)
      await request(app)
        .post('/terms/revoke-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      // New session and re-sign termos
      const newToken = await TestSetup.createTestSession(userId);
      await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${newToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id })
        .expect(200);

      const rows = await prisma.usuarioTermosDeUso.findMany({
        where: { usuario_id: userId, termos_de_uso_id: termos.id },
        orderBy: [{ signed_at: 'asc' }, { revoked_at: 'asc' }],
      });
      expect(rows).toHaveLength(3);
      expect(rows.filter(r => r.signed && !r.revoked)).toHaveLength(2);
      expect(rows.filter(r => r.revoked)).toHaveLength(1);

      // Latest event is a sign → consent restored.
      const consent = await request(app)
        .get('/terms/consent-status')
        .set('Authorization', `Bearer ${newToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);
      expect(consent.body.consentRequired).toBe(false);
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

    it('always records a revoke event for politica', async () => {
      const politica = await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      const res = await request(app)
        .post('/terms/revoke-politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ politicaId: politica.id })
        .expect(200);

      expect(res.body.ok).toBe(true);
      const rows = await prisma.usuarioPoliticaDePrivacidade.findMany({
        where: { usuario_id: userId, politica_de_privacidade_id: politica.id },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0].revoked).toBe(true);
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

    it('returns full event history including revokes', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });
      await prisma.usuarioTermosDeUso.create({
        data: { termos_de_uso_id: termos.id, usuario_id: userId, signed: true, signed_at: new Date('2026-01-01') },
      });
      await prisma.usuarioTermosDeUso.create({
        data: { termos_de_uso_id: termos.id, usuario_id: userId, signed: false, revoked: true, revoked_at: new Date('2026-02-01') },
      });

      const res = await request(app)
        .get('/terms/my-docs')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body.termosRecords).toHaveLength(2);
    });
  });

  // ── Admin: publish auto-revokes previous ──────────────────────────────────

  describe('POST /admin/terms/termos', () => {
    it('returns 401 without auth', async () => {
      await request(app).post('/admin/terms/termos').send({ text: longo('T') }).expect(401);
    });

    it('returns 403 for non-admin user', async () => {
      const res = await request(app)
        .post('/admin/terms/termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: longo('Termos novos') });
      expect(res.status).toBe(403);
    });

    it('publishing new termos auto-revokes previous version with 30-day data_limite', async () => {
      // Service-level test: bypass admin auth by calling TermsService directly.
      const { TermsService } = await import('../src/services/user/termsService');

      const v1 = await TermsService.publishTermos(longo('Versão 1'), userId);
      expect(v1.revoked).toBe(false);
      expect(v1.data_limite).toBeNull();

      const before = Date.now();
      const v2 = await TermsService.publishTermos(longo('Versão 2'), userId);
      const after = Date.now();

      expect(v2.revoked).toBe(false);
      expect(v2.data_limite).toBeNull();

      const v1Refreshed = await prisma.termosDeUso.findUnique({ where: { id: v1.id } });
      expect(v1Refreshed!.revoked).toBe(true);
      expect(v1Refreshed!.revoked_by).toBe(userId);
      expect(v1Refreshed!.data_limite).not.toBeNull();
      const dataLimiteMs = v1Refreshed!.data_limite!.getTime();
      const expectedFloor = before + 30 * 24 * 60 * 60 * 1000 - 5_000;
      const expectedCeil = after + 30 * 24 * 60 * 60 * 1000 + 5_000;
      expect(dataLimiteMs).toBeGreaterThanOrEqual(expectedFloor);
      expect(dataLimiteMs).toBeLessThanOrEqual(expectedCeil);
    });

    it('publishing new politica auto-revokes previous version with 30-day data_limite', async () => {
      const { TermsService } = await import('../src/services/user/termsService');

      const v1 = await TermsService.publishPolitica(longo('Política 1'), userId);
      const v2 = await TermsService.publishPolitica(longo('Política 2'), userId);
      expect(v2.revoked).toBe(false);

      const v1Refreshed = await prisma.politicaDePrivacidade.findUnique({ where: { id: v1.id } });
      expect(v1Refreshed!.revoked).toBe(true);
      expect(v1Refreshed!.data_limite).not.toBeNull();
    });

    it('user who signed v1 stays consented during the data_limite grace, becomes required after', async () => {
      const { TermsService } = await import('../src/services/user/termsService');

      const v1 = await TermsService.publishTermos(longo('Versão 1'), userId);
      const politica = await TermsService.publishPolitica(longo('Política'), userId);
      // User signs both (so politica side never trips the check)
      await TermsService.signTermos(userId, v1.id);
      await TermsService.signPolitica(userId, politica.id);

      // Sanity: consented now.
      let status = await TermsService.getUserConsentStatus(userId);
      expect(status.consentRequired).toBe(false);

      // Admin publishes v2 → v1 auto-revoked with data_limite +30d in the future.
      await TermsService.publishTermos(longo('Versão 2'), userId);

      // Within grace: still consented (v1 valid because data_limite > now).
      status = await TermsService.getUserConsentStatus(userId);
      expect(status.consentRequired).toBe(false);
      expect(status.termos.signedActiveVersionId).toBe(v1.id);

      // Force v1.data_limite into the past to simulate the 30-day clock running out.
      await prisma.termosDeUso.update({
        where: { id: v1.id },
        data: { data_limite: new Date(Date.now() - 1000) },
      });

      status = await TermsService.getUserConsentStatus(userId);
      expect(status.consentRequired).toBe(true);
      expect(status.termos.required).toBe(true);
      expect(status.termos.signedActiveVersionId).toBeNull();
    });
  });

  describe('POST /admin/terms/politica', () => {
    it('returns 401 without auth', async () => {
      await request(app).post('/admin/terms/politica').send({ text: longo('P') }).expect(401);
    });

    it('returns 403 for non-admin user', async () => {
      const res = await request(app)
        .post('/admin/terms/politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: longo('Política nova') });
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
      expect(res.body.consentStatus.termos.required).toBe(true);
    });
  });

  // ── Consent enforcement on authenticated routes ───────────────────────────

  describe('Consent enforcement (sessionAuth middleware)', () => {
    it('blocks non-whitelisted authenticated routes with 403 CONSENT_REQUIRED when consent missing', async () => {
      // Publish docs but don't sign them — user owes consent now.
      await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });
      await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      // DELETE /imagens/:id goes through authenticateSession (which now runs the
      // consent check) and is NOT in the whitelist.
      const fakeImagemId = '00000000-0000-0000-0000-000000000000';
      const res = await request(app)
        .delete(`/imagens/${fakeImagemId}`)
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER);

      expect(res.status).toBe(403);
      expect(res.body).toHaveProperty('code', 'CONSENT_REQUIRED');
      expect(res.body.details).toHaveProperty('consentRequired', true);
    });

    it('allows whitelisted /auth/me even when consent is missing', async () => {
      await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      const res = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER);

      expect(res.status).toBe(200);
      expect(res.body.consentStatus.consentRequired).toBe(true);
    });

    it('allows whitelisted /terms/sign-termos even when consent is missing', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });

      const res = await request(app)
        .post('/terms/sign-termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ termosId: termos.id });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });

    it('lets the user through to non-whitelisted routes after signing both docs', async () => {
      const termos = await prisma.termosDeUso.create({ data: { text: 'T', created_by: userId } });
      const politica = await prisma.politicaDePrivacidade.create({ data: { text: 'P', created_by: userId } });

      await prisma.usuarioTermosDeUso.create({
        data: { termos_de_uso_id: termos.id, usuario_id: userId, signed: true, signed_at: new Date() },
      });
      await prisma.usuarioPoliticaDePrivacidade.create({
        data: { politica_de_privacidade_id: politica.id, usuario_id: userId, signed: true, signed_at: new Date() },
      });

      const fakeImagemId = '00000000-0000-0000-0000-000000000000';
      const res = await request(app)
        .delete(`/imagens/${fakeImagemId}`)
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER);

      // The route is reached; the body should NOT carry the consent code.
      expect(res.body?.code).not.toBe('CONSENT_REQUIRED');
    });
  });

  // ── Legal access gate + history endpoints ────────────────────────────────

  /** Grant funcionalidade/gerenciar to a user. Resolves IDs by name (env-agnostic). */
  async function grantFuncionalidade(targetUserId: string, funcionalidadeName: string) {
    const [func, acesso] = await Promise.all([
      prisma.funcionalidade.findUnique({ where: { funcionalidade: funcionalidadeName } }),
      prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
    ]);
    if (!func || !acesso) {
      throw new Error(
        `Seed missing: funcionalidade='${funcionalidadeName}' or acesso='gerenciar'. ` +
        `Re-run pretest.sh to apply the seed section of criacao_das_tabelas.sql.`
      );
    }
    await prisma.usuarioFuncionalidadeAcesso.create({
      data: {
        usuario_id: targetUserId,
        funcionalidade_id: func.id,
        acesso_id: acesso.id,
        granted_by: targetUserId,
      },
    });
  }

  describe('Legal access gate on /admin/terms/* routes', () => {
    it('GET /admin/terms/termos/history returns 401 without auth', async () => {
      await request(app).get('/admin/terms/termos/history').expect(401);
    });

    it('GET /admin/terms/politica/history returns 401 without auth', async () => {
      await request(app).get('/admin/terms/politica/history').expect(401);
    });

    it('GET /admin/terms/termos/history returns 403 for user without legal grant', async () => {
      const res = await request(app)
        .get('/admin/terms/termos/history')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER);
      expect(res.status).toBe(403);
    });

    it('GET /admin/terms/politica/history returns 403 for user without legal grant', async () => {
      const res = await request(app)
        .get('/admin/terms/politica/history')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER);
      expect(res.status).toBe(403);
    });

    it('admin without legal grant is still rejected on publish termos (admin alone is not enough)', async () => {
      // Grant ONLY admin (not legal) — confirms the route now requires legal:manage specifically.
      await grantFuncionalidade(userId, 'seguranca');

      const res = await request(app)
        .post('/admin/terms/termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: longo('Texto novo') });
      expect(res.status).toBe(403);
    });

    it('admin without legal grant is still rejected on publish politica', async () => {
      await grantFuncionalidade(userId, 'seguranca');

      const res = await request(app)
        .post('/admin/terms/politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: longo('Política nova') });
      expect(res.status).toBe(403);
    });

    it('user with legal grant can publish termos (201) and fetch its history (200)', async () => {
      await grantFuncionalidade(userId, 'compliance');

      const publishRes = await request(app)
        .post('/admin/terms/termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: longo('Termos v1') });
      expect(publishRes.status).toBe(201);
      // Abaixo do mínimo (DOC_MIN_CHARS): 400, nada publicado.
      await request(app).post('/admin/terms/termos')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: 'curto' })
        .expect(400);
      expect(publishRes.body).toHaveProperty('id');

      const historyRes = await request(app)
        .get('/admin/terms/termos/history')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER);
      expect(historyRes.status).toBe(200);
      expect(Array.isArray(historyRes.body)).toBe(true);
      expect(historyRes.body).toHaveLength(1);
    });

    it('user with legal grant can publish politica (201) and fetch its history (200)', async () => {
      await grantFuncionalidade(userId, 'compliance');

      const publishRes = await request(app)
        .post('/admin/terms/politica')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .send({ text: longo('Política v1') });
      expect(publishRes.status).toBe(201);

      const historyRes = await request(app)
        .get('/admin/terms/politica/history')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER);
      expect(historyRes.status).toBe(200);
      expect(Array.isArray(historyRes.body)).toBe(true);
      expect(historyRes.body).toHaveLength(1);
    });
  });

  describe('GET /admin/terms/termos/history response shape', () => {
    beforeEach(async () => {
      await grantFuncionalidade(userId, 'compliance');
    });

    it('returns an empty array when no versions exist', async () => {
      const res = await request(app)
        .get('/admin/terms/termos/history')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);
      expect(res.body).toEqual([]);
    });

    it('returns versions newest-first with flattened creator metadata', async () => {
      const { TermsService } = await import('../src/services/user/termsService');
      // userId is testUser ("Test User"); testUser2 publishes the second version
      const otherUserId = testData.users[1].id;

      const v1 = await TermsService.publishTermos(longo('Versão 1'), userId);
      // small delay to keep created_at ordering deterministic
      await new Promise((r) => setTimeout(r, 5));
      await TermsService.publishTermos(longo('Versão 2'), otherUserId);

      const res = await request(app)
        .get('/admin/terms/termos/history')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body).toHaveLength(2);
      // newest-first
      expect(res.body[0].text).toBe(longo('Versão 2'));
      expect(res.body[1].text).toBe(longo('Versão 1'));

      // Creator is flattened to { id, email, nome }
      expect(res.body[0].creator).toMatchObject({
        id: otherUserId,
        email: 'test2@example.com',
        nome: 'Test User 2',
      });
      expect(res.body[1].creator).toMatchObject({
        id: userId,
        email: 'test@example.com',
        nome: 'Test User',
      });

      // v1 was auto-revoked by v2 publish; revoker should be the publisher of v2
      const v1FromHistory = res.body.find((r: any) => r.id === v1.id);
      expect(v1FromHistory.revoked).toBe(true);
      expect(v1FromHistory.revoker).toMatchObject({
        id: otherUserId,
        email: 'test2@example.com',
      });
      expect(v1FromHistory.data_limite).not.toBeNull();

      // current version: not revoked, no revoker
      expect(res.body[0].revoked).toBe(false);
      expect(res.body[0].revoker).toBeNull();
    });
  });

  describe('GET /admin/terms/politica/history response shape', () => {
    beforeEach(async () => {
      await grantFuncionalidade(userId, 'compliance');
    });

    it('returns versions newest-first with creator + revoker metadata', async () => {
      const { TermsService } = await import('../src/services/user/termsService');

      const v1 = await TermsService.publishPolitica(longo('Política 1'), userId);
      await new Promise((r) => setTimeout(r, 5));
      await TermsService.publishPolitica(longo('Política 2'), userId);

      const res = await request(app)
        .get('/admin/terms/politica/history')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);

      expect(res.body).toHaveLength(2);
      expect(res.body[0].text).toBe(longo('Política 2'));
      expect(res.body[0].revoked).toBe(false);
      expect(res.body[0].revoker).toBeNull();

      const v1FromHistory = res.body.find((r: any) => r.id === v1.id);
      expect(v1FromHistory.revoked).toBe(true);
      expect(v1FromHistory.revoker).toMatchObject({
        id: userId,
        email: 'test@example.com',
        nome: 'Test User',
      });
    });
  });

  describe('hasLegalAccess flag in auth responses', () => {
    it('GET /auth/me returns hasLegalAccess: false for a user without the grant', async () => {
      const res = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);
      expect(res.body).toHaveProperty('hasLegalAccess', false);
    });

    it('GET /auth/me returns hasLegalAccess: true after the grant is created', async () => {
      await grantFuncionalidade(userId, 'compliance');

      const res = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);
      expect(res.body).toHaveProperty('hasLegalAccess', true);
    });

    it('isAdmin and hasLegalAccess are independent flags', async () => {
      // Only admin grant — legal flag must remain false.
      await grantFuncionalidade(userId, 'seguranca');

      const res = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${sessionToken}`)
        .set('x-device-info', DEVICE_HEADER)
        .expect(200);
      expect(res.body.isAdmin).toBe(true);
      expect(res.body.hasLegalAccess).toBe(false);
    });
  });
});
