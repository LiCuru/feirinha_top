import { describe, it, expect, beforeAll, beforeEach, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { ClimaService } from '../../src/services/geo/climaService';
import { ObservacaoLocalizacaoService } from '../../src/services/geo/observacaoLocalizacaoService';
import { ClimaPrevisaoService } from '../../src/services/geo/climaPrevisaoService';

// ── About this suite ─────────────────────────────────────────────────────────
// Runs against the real test database. `clima` and `solo` are seeded reference
// tables (rebuilt from criacao_das_tabelas.sql by pretest.sh) — the suite reads
// them but never mutates them. The four mutable geo tables (the lookup caches,
// the forecast cache, observacao_localizacao) ARE wiped between tests.
//
// The external data sources (Köppen raster, PronaSolos, ClimAPI) are env-gated.
// Their env vars are cleared in beforeAll so derivation deterministically
// returns null — that exercises the graceful-degradation path. The resolution
// and caching logic is tested via the koppen_code hint and pre-seeded rows.

async function cleanGeo(): Promise<void> {
    await prisma.climaLookupCache.deleteMany({});
    await prisma.soloLookupCache.deleteMany({});
    await prisma.climaPrevisaoCache.deleteMany({});
    // observacao_localizacao is referenced by especie/variedade with ON DELETE
    // SET NULL, so deleting rows here just nulls any localizacao_id.
    await prisma.observacaoLocalizacao.deleteMany({});
}

beforeAll(() => {
    delete process.env.KOPPEN_RASTER_URL;
    delete process.env.PRONASOLOS_API_URL;
    delete process.env.CLIMAPI_URL;
    delete process.env.CLIMAPI_TOKEN;
});

beforeEach(cleanGeo);
afterAll(cleanGeo);

// ── ClimaService ─────────────────────────────────────────────────────────────

describe('ClimaService', () => {
    it('listAll returns the seeded Köppen reference rows, ordered by code', async () => {
        const rows = await ClimaService.listAll();
        expect(rows.length).toBeGreaterThan(0);
        const codes = rows.map((r) => r.koppen_code);
        expect([...codes]).toEqual([...codes].sort());
        expect(codes).toContain('Cfa');
    });

    it('getByCode returns a reference row and throws NotFoundError for an unknown code', async () => {
        const cfa = await ClimaService.getByCode('Cfa');
        expect(cfa.koppen_code).toBe('Cfa');
        await expect(ClimaService.getByCode('ZZ')).rejects.toThrow(/não encontrad/i);
    });

    it('classify resolves a koppen_code hint, then serves the result from cache', async () => {
        const first = await ClimaService.classify(-23.55, -46.63, 'Cfa');
        expect(first.koppen_code).toBe('Cfa');
        expect(first.clima_id).not.toBeNull();
        expect(first.from_cache).toBe(false);

        // A clima_lookup_cache row was written for the rounded coordinate.
        const cached = await prisma.climaLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded: -23.55, lon_rounded: -46.63 } },
        });
        expect(cached?.clima_id).toBe(first.clima_id);

        // A second call at the same cell is a cache hit — no hint needed.
        const second = await ClimaService.classify(-23.55, -46.63);
        expect(second.from_cache).toBe(true);
        expect(second.clima_id).toBe(first.clima_id);
    });

    it('classify returns null when there is no hint and no raster configured', async () => {
        const result = await ClimaService.classify(10.1, 20.2);
        expect(result.clima_id).toBeNull();
        expect(result.koppen_code).toBeNull();
        expect(result.from_cache).toBe(false);
    });

    it('classify does not cache a hint code that has no reference row', async () => {
        const result = await ClimaService.classify(1.23, 4.56, 'ZZ');
        expect(result.clima_id).toBeNull();
        expect(result.koppen_code).toBe('ZZ');

        const cached = await prisma.climaLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded: 1.23, lon_rounded: 4.56 } },
        });
        expect(cached).toBeNull();
    });

    it('classify rejects out-of-range coordinates', async () => {
        await expect(ClimaService.classify(999, 0)).rejects.toThrow(/Latitude/i);
    });
});

// ── ObservacaoLocalizacaoService ─────────────────────────────────────────────

describe('ObservacaoLocalizacaoService', () => {
    it('creates a coordinate-less location with no clima/solo tags', async () => {
        const loc = await ObservacaoLocalizacaoService.create({ city: 'Recife', state: 'PE' });
        expect(loc.city).toBe('Recife');
        expect(loc.country).toBe('Brasil');
        expect(loc.latitude).toBeNull();
        expect(loc.clima_id).toBeNull();
        expect(loc.solo_id).toBeNull();
        expect(loc.solo_source).toBeNull();
    });

    it('derives clima_id from coordinates via a koppen_code hint', async () => {
        const loc = await ObservacaoLocalizacaoService.create({
            latitude: -23.55,
            longitude: -46.63,
            koppen_code: 'Cfa',
        });
        expect(loc.clima_id).not.toBeNull();
        expect(loc.clima?.koppen_code).toBe('Cfa');
        // No PronaSolos configured → soil stays untagged.
        expect(loc.solo_id).toBeNull();
        expect(loc.solo_source).toBe('unknown');
    });

    it('rejects a lone latitude without a longitude', async () => {
        await expect(
            ObservacaoLocalizacaoService.create({ latitude: -23.5 }),
        ).rejects.toThrow(/latitude e longitude juntas/i);
    });

    it('accepts a manual solo_id, defaulting solo_source to "user"', async () => {
        const solo = await prisma.solo.findFirstOrThrow();
        const loc = await ObservacaoLocalizacaoService.create({ solo_id: solo.id });
        expect(loc.solo_id).toBe(solo.id);
        expect(loc.solo_source).toBe('user');
    });

    it('honours an explicit solo_source for a manual solo_id', async () => {
        const solo = await prisma.solo.findFirstOrThrow();
        const loc = await ObservacaoLocalizacaoService.create({
            solo_id: solo.id,
            solo_source: 'expert',
        });
        expect(loc.solo_source).toBe('expert');
    });

    it('throws NotFoundError for a solo_id that does not exist', async () => {
        await expect(
            ObservacaoLocalizacaoService.create({ solo_id: randomUUID() }),
        ).rejects.toThrow(/Solo/);
    });

    it('getById returns a location with its clima/solo relations', async () => {
        const created = await ObservacaoLocalizacaoService.create({ city: 'Curitiba' });
        const fetched = await ObservacaoLocalizacaoService.getById(created.id);
        expect(fetched.id).toBe(created.id);
        expect(fetched).toHaveProperty('clima');
        expect(fetched).toHaveProperty('solo');
    });

    it('getById throws NotFoundError for an unknown id', async () => {
        await expect(
            ObservacaoLocalizacaoService.getById(randomUUID()),
        ).rejects.toThrow(/não encontrad/i);
    });
});

// ── ClimaPrevisaoService ─────────────────────────────────────────────────────

describe('ClimaPrevisaoService', () => {
    const HOUR = 60 * 60 * 1000;

    async function seedForecast(opts: { lat: number; lon: number; expiresInMs: number }) {
        return prisma.climaPrevisaoCache.create({
            data: {
                lat_rounded: opts.lat,
                lon_rounded: opts.lon,
                data_execucao: new Date('2026-05-16'),
                previsao: { temp_max: [28, 29], temp_min: [19, 20] },
                expires_at: new Date(Date.now() + opts.expiresInMs),
            },
        });
    }

    it('returns null when there is neither a cached row nor a reachable ClimAPI', async () => {
        const result = await ClimaPrevisaoService.getForecast(-23.5, -46.6);
        expect(result).toBeNull();
    });

    it('returns a fresh cached forecast as a non-stale cache hit', async () => {
        await seedForecast({ lat: -23.5, lon: -46.6, expiresInMs: 3 * HOUR });

        const result = await ClimaPrevisaoService.getForecast(-23.54, -46.61);

        expect(result).not.toBeNull();
        expect(result!.from_cache).toBe(true);
        expect(result!.stale).toBe(false);
        expect(result!.previsao).toEqual({ temp_max: [28, 29], temp_min: [19, 20] });
    });

    it('falls back to a stale cached row when ClimAPI is unavailable', async () => {
        await seedForecast({ lat: -23.5, lon: -46.6, expiresInMs: -2 * HOUR });

        const result = await ClimaPrevisaoService.getForecast(-23.5, -46.6);

        expect(result).not.toBeNull();
        expect(result!.from_cache).toBe(true);
        expect(result!.stale).toBe(true);
    });

    it('rejects out-of-range coordinates', async () => {
        await expect(ClimaPrevisaoService.getForecast(0, 999)).rejects.toThrow(/Longitude/i);
    });

    it('pruneExpired deletes only the expired rows', async () => {
        await seedForecast({ lat: 1.0, lon: 1.0, expiresInMs: -1 * HOUR });
        await seedForecast({ lat: 2.0, lon: 2.0, expiresInMs: 3 * HOUR });

        const deleted = await ClimaPrevisaoService.pruneExpired();
        expect(deleted).toBe(1);

        const remaining = await prisma.climaPrevisaoCache.findMany({});
        expect(remaining).toHaveLength(1);
        expect(Number(remaining[0].lat_rounded)).toBe(2);
    });
});
