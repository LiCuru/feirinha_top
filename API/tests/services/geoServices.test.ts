import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { ClimaService } from '../../src/services/geo/climaService';
import { ObservacaoLocalizacaoService } from '../../src/services/geo/observacaoLocalizacaoService';
import { ClimaPrevisaoService } from '../../src/services/geo/climaPrevisaoService';

// ── About this suite ─────────────────────────────────────────────────────────
// Runs against the real test database. `clima` and `solo` are seeded reference
// tables (rebuilt from criacao_das_tabelas.sql by pretest.sh) — the suite reads
// them but never mutates them. The mutable geo tables (the lookup caches, the
// forecast cache, observacao_localizacao, solo_deteccao) ARE wiped between tests.
//
// global.fetch is stubbed for every test, so nothing touches the network:
//  - Köppen reads the bundled GeoTIFF raster in-process — no fetch. ClimAPI
//    stays env-gated; its env vars are cleared so it never calls fetch.
//  - PronaSolos always queries its WFS — the stub returns a controlled WFS
//    FeatureCollection (no feature by default; overridden per test).

const realFetch = global.fetch;

/** Stub global.fetch: `impl(url) -> { ok, status, body }` becomes the Response. */
function stubFetch(impl: (url: string) => { ok: boolean; status: number; body: unknown }): void {
    global.fetch = (async (url: any) => {
        const r = impl(String(url));
        return { ok: r.ok, status: r.status, json: async () => r.body };
    }) as any;
}

/** A WFS GeoJSON FeatureCollection — one feature carrying `props`, or empty. */
function wfsFeatures(props: Record<string, unknown> | null) {
    return props
        ? { type: 'FeatureCollection', numberReturned: 1, features: [{ properties: props }] }
        : { type: 'FeatureCollection', numberReturned: 0, features: [] };
}

async function cleanGeo(): Promise<void> {
    await prisma.climaLookupCache.deleteMany({});
    await prisma.soloLookupCache.deleteMany({});
    await prisma.climaPrevisaoCache.deleteMany({});
    // observacao_localizacao FK-references solo_deteccao, so delete it first.
    await prisma.observacaoLocalizacao.deleteMany({});
    await prisma.soloDeteccao.deleteMany({});
}

beforeAll(() => {
    delete process.env.CLIMAPI_URL;
    delete process.env.CLIMAPI_TOKEN;
});

beforeEach(async () => {
    await cleanGeo();
    // Default: PronaSolos WFS returns no feature — coordinate tests get a
    // deterministic `sem_dados` unless they override the stub.
    stubFetch(() => ({ ok: true, status: 200, body: wfsFeatures(null) }));
});

afterEach(() => {
    global.fetch = realFetch;
});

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

    it('classify derives a Köppen code from the bundled raster (no hint)', async () => {
        // Manaus — unambiguously tropical rainforest (Af) in the Köppen raster.
        const result = await ClimaService.classify(-3.1, -60.0);
        expect(result.koppen_code).toBe('Af');
        expect(result.clima_id).not.toBeNull();
        expect(result.from_cache).toBe(false);

        // The resolved cell is memoized — a repeat call is a cache hit.
        const again = await ClimaService.classify(-3.1, -60.0);
        expect(again.from_cache).toBe(true);
        expect(again.koppen_code).toBe('Af');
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
        // PronaSolos WFS returns no feature here → soil stays untagged.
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
        const fetched = await ObservacaoLocalizacaoService.getById(created.id, randomUUID());
        expect(fetched.id).toBe(created.id);
        expect(fetched).toHaveProperty('clima');
        expect(fetched).toHaveProperty('solo');
    });

    // Revisão de segurança 2026-10-06 (MED-10): a coordenada exata é o ponto da
    // roça de alguém — quem não gerencia uma atividade ligada a ela recebe o
    // ponto arredondado a uma casa decimal (~11 km).
    it('getById coarsens the coordinates for a viewer who does not manage a linked atividade', async () => {
        const created = await ObservacaoLocalizacaoService.create({ city: 'Curitiba', latitude: -25.428954, longitude: -49.267137 });
        const fetched: any = await ObservacaoLocalizacaoService.getById(created.id, randomUUID());
        expect(fetched.coordenada_aproximada).toBe(true);
        expect(Number(fetched.latitude)).toBeCloseTo(-25.4, 5);
        expect(Number(fetched.longitude)).toBeCloseTo(-49.3, 5);
    });

    it('getById throws NotFoundError for an unknown id', async () => {
        await expect(
            ObservacaoLocalizacaoService.getById(randomUUID(), randomUUID()),
        ).rejects.toThrow(/não encontrad/i);
    });
});

// ── ObservacaoLocalizacaoService — PronaSolos detection + audit log ──────────

describe('ObservacaoLocalizacaoService — PronaSolos detection', () => {
    /** A WFS response shaped like the brasil_solos_5m soil-map layer. */
    const soloFeature = (ordem: string, extra: Record<string, unknown> = {}) =>
        wfsFeatures({ ordem1: ordem, ...extra });

    it('resolves solo from PronaSolos and writes a "sucesso" audit row', async () => {
        stubFetch(() => ({
            ok: true,
            status: 200,
            body: soloFeature('LATOSSOLOS', {
                subordem1: 'VERMELHOS',
                gdegrupo1: 'Distroficos',
                classe_dom: 'LVd',
                simbolos: 'LVd36',
                leg_desc: 'LVd36 - Latossolos Vermelhos Distroficos',
            }),
        }));

        const loc = await ObservacaoLocalizacaoService.create({ latitude: -15.78, longitude: -47.93 });

        expect(loc.solo_source).toBe('pronasolos');
        expect(loc.solo?.sibcs_label).toBe('Latossolos');
        expect(loc.solo_deteccao_id).not.toBeNull();

        // Display path: the localizacao carries the refined detection fields.
        expect(loc.solo_deteccao?.pronasolos_subordem).toBe('VERMELHOS');
        expect(loc.solo_deteccao?.pronasolos_grande_grupo).toBe('Distroficos');
        expect(loc.solo_deteccao?.pronasolos_leg_desc).toContain('Latossolos Vermelhos');

        const det = await prisma.soloDeteccao.findUniqueOrThrow({
            where: { id: loc.solo_deteccao_id! },
        });
        expect(det.status).toBe('sucesso');
        expect(det.solo_id).toBe(loc.solo_id);
        expect(det.pronasolos_ordem).toBe('LATOSSOLOS');
        expect(det.pronasolos_simbolos).toBe('LVd36');
        expect(det.http_status).toBe(200);
        expect(det.resposta_bruta as Record<string, unknown>).toMatchObject({
            ordem1: 'LATOSSOLOS',
            classe_dom: 'LVd',
        });

        // A clean resolution is also memoized in solo_lookup_cache.
        const cached = await prisma.soloLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded: -15.78, lon_rounded: -47.93 } },
        });
        expect(cached?.solo_id).toBe(loc.solo_id);
    });

    it('logs a no-coverage lookup as "sem_dados"', async () => {
        stubFetch(() => ({ ok: true, status: 200, body: wfsFeatures(null) }));

        const loc = await ObservacaoLocalizacaoService.create({ latitude: 4.5, longitude: 4.5 });

        expect(loc.solo_id).toBeNull();
        expect(loc.solo_source).toBe('unknown');
        expect(loc.solo_deteccao_id).not.toBeNull(); // the lookup is still logged

        const det = await prisma.soloDeteccao.findUniqueOrThrow({
            where: { id: loc.solo_deteccao_id! },
        });
        expect(det.status).toBe('sem_dados');
        expect(det.solo_id).toBeNull();
    });

    it('logs a feature whose order matches no solo row as "sem_correspondencia"', async () => {
        stubFetch(() => ({ ok: true, status: 200, body: soloFeature('AGUA', { simbolos: 'AGUA' }) }));

        const loc = await ObservacaoLocalizacaoService.create({ latitude: -20.1, longitude: -40.2 });

        expect(loc.solo_id).toBeNull();
        const det = await prisma.soloDeteccao.findUniqueOrThrow({
            where: { id: loc.solo_deteccao_id! },
        });
        expect(det.status).toBe('sem_correspondencia');
        expect(det.pronasolos_ordem).toBe('AGUA');
    });

    it('logs a failed WFS request as "erro" with the HTTP status', async () => {
        stubFetch(() => ({ ok: false, status: 503, body: {} }));

        const loc = await ObservacaoLocalizacaoService.create({ latitude: -10.3, longitude: -41.4 });

        expect(loc.solo_id).toBeNull();
        const det = await prisma.soloDeteccao.findUniqueOrThrow({
            where: { id: loc.solo_deteccao_id! },
        });
        expect(det.status).toBe('erro');
        expect(det.http_status).toBe(503);
        expect(det.erro_mensagem).toBeTruthy();
    });

    it('serves a repeat coordinate from cache without a second audit row', async () => {
        stubFetch(() => ({ ok: true, status: 200, body: soloFeature('LATOSSOLOS') }));

        const first = await ObservacaoLocalizacaoService.create({ latitude: -15.78, longitude: -47.93 });
        expect(first.solo_id).not.toBeNull();

        // Same rounded cell → solo_lookup_cache hit → no WFS query, no new log row.
        const second = await ObservacaoLocalizacaoService.create({ latitude: -15.78, longitude: -47.93 });
        expect(second.solo_id).toBe(first.solo_id);
        expect(second.solo_deteccao_id).toBeNull();

        expect(await prisma.soloDeteccao.count()).toBe(1);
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
