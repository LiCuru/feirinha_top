"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZarcService = exports.ZARC_SOLO_TIPOS = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const coordUtils_1 = require("./coordUtils");
/** municipio_lookup_cache grid resolution: 2 decimal places (~1.1 km at the equator). */
const MUNICIPIO_CACHE_DECIMALS = 2;
/** ZARC textural soil classes: 1=arenoso, 2=médio, 3=argiloso. */
exports.ZARC_SOLO_TIPOS = [1, 2, 3];
/**
 * ZARC — Zoneamento Agrícola de Risco Climático (MAPA/Embrapa). Tells whether a
 * planting date falls inside the official low-climate-risk window for a given
 * crop, município and soil class.
 *
 * Structurally a sibling of ClimaService: cache-first, an env-gated external
 * seam, graceful degradation. The twist is that ZARC zoning is keyed on
 * município (not a coordinate), so a coordinate is first reverse-geocoded to an
 * IBGE code (memoized in `municipio_lookup_cache`).
 */
class ZarcService {
    /**
     * Map a date to its ZARC decêndio — the year split into 36 ~10-day periods,
     * 3 per month (days 1–10, 11–20, 21–end). UTC-based to stay timezone-stable.
     */
    static decendioOf(date) {
        const month = date.getUTCMonth(); // 0..11
        const day = date.getUTCDate(); // 1..31
        const sub = Math.min(Math.floor((day - 1) / 10), 2); // 0,1,2
        return month * 3 + sub + 1; // 1..36
    }
    /**
     * Derive the Brazilian safra label for a date. The crop year is conventionally
     * written "YYYY/YYYY+1" and is taken to start in July (mid-year), so a date in
     * the first half of the year belongs to the previous year's safra.
     */
    static deriveSafra(date) {
        const y = date.getUTCFullYear();
        return date.getUTCMonth() >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
    }
    /**
     * Assess a planting against the official ZARC window.
     *
     * Resolves the coordinate to a município, loads every ZARC window for the
     * crop/município/soil/cycle/safra combination, and reports whether the
     * planting date lands inside one. Always resolves — `reason` explains any
     * non-verdict so a caller can surface it without try/catch.
     */
    static async assess(input) {
        const empty = (reason, extra = {}) => ({
            in_window: null,
            risco_pct: null,
            decendio_plantio: null,
            safra: null,
            municipio_ibge: null,
            uf: null,
            janelas: [],
            reason,
            ...extra,
        });
        if (!input.zarcCropCode)
            return empty('no_crop_code');
        if (!input.dataPlantio)
            return empty('no_date');
        const { latitude, longitude } = (0, coordUtils_1.parseCoords)(input.latitude, input.longitude);
        const municipio = await this.resolveMunicipio(latitude, longitude);
        if (!municipio)
            return empty('no_municipio');
        if (input.soloTipo == null) {
            return empty('no_solo', { municipio_ibge: municipio.municipio_ibge, uf: municipio.uf });
        }
        const safra = input.safra?.trim() || this.deriveSafra(input.dataPlantio);
        const cicloGrupo = input.cicloGrupo?.trim() || 'todos';
        const rows = await prismaClient_1.prisma.zarcRecomendacao.findMany({
            where: {
                zarc_crop_code: input.zarcCropCode,
                municipio_ibge: municipio.municipio_ibge,
                solo_tipo: input.soloTipo,
                ciclo_grupo: cicloGrupo,
                safra,
            },
            orderBy: { risco_pct: 'asc' },
        });
        const decendio = this.decendioOf(input.dataPlantio);
        const janelas = rows.map((r) => ({
            risco_pct: r.risco_pct,
            decendios: this.asDecendioList(r.decendios),
        }));
        const base = {
            decendio_plantio: decendio,
            safra,
            municipio_ibge: municipio.municipio_ibge,
            uf: municipio.uf,
            janelas,
        };
        if (rows.length === 0) {
            return { ...empty('no_data', base) };
        }
        // Windows are ordered by ascending risk — the first one that contains the
        // decêndio is the lowest-risk level at which this planting date is sound.
        const match = janelas.find((j) => j.decendios.includes(decendio));
        return {
            ...base,
            in_window: !!match,
            risco_pct: match ? match.risco_pct : null,
            reason: match ? 'ok' : 'out_of_window',
        };
    }
    /**
     * Assess by espécie — resolves the espécie's ZARC crop code, then delegates
     * to {@link assess}. Used by the standalone "is this a good time to plant?"
     * endpoint, where the caller has an especie_id but no plantio yet.
     */
    static async assessByEspecie(args) {
        const especie = await prismaClient_1.prisma.especie.findUnique({
            where: { id: args.especieId },
            select: { zarc_crop_code: true },
        });
        if (!especie)
            throw new errorHandler_1.NotFoundError('Espécie');
        return this.assess({
            zarcCropCode: especie.zarc_crop_code,
            latitude: args.latitude,
            longitude: args.longitude,
            soloTipo: args.soloTipo,
            dataPlantio: args.dataPlantio,
            cicloGrupo: args.cicloGrupo,
            safra: args.safra,
        });
    }
    /**
     * Assess an existing plantio. Pulls the crop code from its espécie, the
     * coordinate and soil class from its linked localização, and the date from
     * data_plantio. Returns a `reason` (never throws) when any input is missing,
     * so a plantio read can attach the result without risking a 500.
     */
    static async assessPlantio(plantioId) {
        const plantio = await prismaClient_1.prisma.plantio.findUnique({
            where: { id: plantioId },
            select: {
                data_plantio: true,
                especie: { select: { zarc_crop_code: true } },
                localizacao: {
                    select: {
                        latitude: true,
                        longitude: true,
                        solo: { select: { zarc_solo_tipo: true } },
                    },
                },
            },
        });
        if (!plantio)
            throw new errorHandler_1.NotFoundError('Plantio');
        const loc = plantio.localizacao;
        if (!loc || loc.latitude == null || loc.longitude == null) {
            return this.assess({
                zarcCropCode: plantio.especie.zarc_crop_code,
                latitude: 0,
                longitude: 0,
                soloTipo: null,
                dataPlantio: plantio.data_plantio,
            });
        }
        return this.assess({
            zarcCropCode: plantio.especie.zarc_crop_code,
            latitude: Number(loc.latitude),
            longitude: Number(loc.longitude),
            soloTipo: loc.solo?.zarc_solo_tipo ?? null,
            dataPlantio: plantio.data_plantio,
        });
    }
    /**
     * Every ZARC window registered for a coordinate's município — optionally
     * narrowed to one crop. Powers a "show me the planting calendar here" view.
     */
    static async listRecomendacoes(args) {
        const { latitude, longitude } = (0, coordUtils_1.parseCoords)(args.latitude, args.longitude);
        const municipio = await this.resolveMunicipio(latitude, longitude);
        if (!municipio) {
            return { municipio_ibge: null, uf: null, municipio_nome: null, recomendacoes: [] };
        }
        const recomendacoes = await prismaClient_1.prisma.zarcRecomendacao.findMany({
            where: {
                municipio_ibge: municipio.municipio_ibge,
                ...(args.zarcCropCode ? { zarc_crop_code: args.zarcCropCode } : {}),
                ...(args.safra?.trim() ? { safra: args.safra.trim() } : {}),
            },
            orderBy: [{ zarc_crop_code: 'asc' }, { solo_tipo: 'asc' }, { risco_pct: 'asc' }],
        });
        return {
            municipio_ibge: municipio.municipio_ibge,
            uf: municipio.uf,
            municipio_nome: municipio.municipio_nome,
            recomendacoes,
        };
    }
    /**
     * Bulk-refresh ZARC zoning for a safra from the ZARC API. Intended for a
     * periodic job — ZARC is published per safra via MAPA portarias. Each window
     * is upserted on the natural key, so re-running is idempotent.
     */
    static async refreshSafra(safra) {
        const windows = await this.fetchZarcWindows(safra);
        if (windows === null)
            return { configured: false, upserted: 0 };
        let upserted = 0;
        for (const w of windows) {
            const ciclo_grupo = w.ciclo_grupo?.trim() || 'todos';
            await prismaClient_1.prisma.zarcRecomendacao.upsert({
                where: {
                    zarc_recomendacao_chave: {
                        zarc_crop_code: w.zarc_crop_code,
                        municipio_ibge: w.municipio_ibge,
                        solo_tipo: w.solo_tipo,
                        ciclo_grupo,
                        safra,
                        risco_pct: w.risco_pct,
                    },
                },
                create: {
                    zarc_crop_code: w.zarc_crop_code,
                    municipio_ibge: w.municipio_ibge,
                    uf: w.uf,
                    solo_tipo: w.solo_tipo,
                    ciclo_grupo,
                    safra,
                    risco_pct: w.risco_pct,
                    decendios: w.decendios,
                    fonte_portaria: w.fonte_portaria ?? null,
                },
                update: {
                    uf: w.uf,
                    decendios: w.decendios,
                    fonte_portaria: w.fonte_portaria ?? null,
                },
            });
            upserted++;
        }
        return { configured: true, upserted };
    }
    /** Coerce a stored `decendios` JSON value into a clean number[] (1..36). */
    static asDecendioList(value) {
        if (!Array.isArray(value))
            return [];
        return value
            .map((v) => Number(v))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 36);
    }
    /**
     * Resolve a coordinate to its IBGE município, cache-first against
     * `municipio_lookup_cache`. On a miss the reverse-geocode seam is queried and
     * the result memoized at a ~1km grid. Returns null when the coordinate
     * cannot be resolved (seam unconfigured or outside coverage).
     */
    static async resolveMunicipio(lat, lon) {
        const lat_rounded = (0, coordUtils_1.roundCoord)(lat, MUNICIPIO_CACHE_DECIMALS);
        const lon_rounded = (0, coordUtils_1.roundCoord)(lon, MUNICIPIO_CACHE_DECIMALS);
        const cached = await prismaClient_1.prisma.municipioLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
        });
        if (cached) {
            return {
                municipio_ibge: cached.municipio_ibge,
                municipio_nome: cached.municipio_nome,
                uf: cached.uf,
            };
        }
        const fetched = await this.fetchMunicipio(lat, lon);
        if (!fetched)
            return null;
        await prismaClient_1.prisma.municipioLookupCache.upsert({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
            create: { lat_rounded, lon_rounded, ...fetched },
            update: { ...fetched, looked_up_at: new Date() },
        });
        return fetched;
    }
    /**
     * Reverse-geocode integration seam. Delegated to GEOCODE_API_URL when
     * configured — the endpoint must return `{ municipio_ibge, uf, municipio_nome? }`
     * for a `?lat=&lon=` query; otherwise município resolution is skipped and
     * every assessment degrades to `reason: 'no_municipio'`.
     */
    static async fetchMunicipio(lat, lon) {
        const endpoint = process.env.GEOCODE_API_URL;
        if (!endpoint)
            return null;
        try {
            const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}lat=${lat}&lon=${lon}`;
            const res = await fetch(url);
            if (!res.ok) {
                console.error(`ZarcService: reverse-geocode lookup failed (${res.status})`);
                return null;
            }
            const data = (await res.json());
            const ibge = typeof data.municipio_ibge === 'string' ? data.municipio_ibge.trim() : '';
            const uf = typeof data.uf === 'string' ? data.uf.trim().toUpperCase() : '';
            if (!ibge || !uf)
                return null;
            return {
                municipio_ibge: ibge,
                uf,
                municipio_nome: typeof data.municipio_nome === 'string' ? data.municipio_nome.trim() : null,
            };
        }
        catch (err) {
            console.error('ZarcService: reverse-geocode lookup error', err);
            return null;
        }
    }
    /**
     * ZARC API integration seam. Delegated to ZARC_API_URL when configured (the
     * MAPA/Embrapa "Plantio Certo" service requires an AgroAPI token, passed via
     * ZARC_API_TOKEN); the endpoint must return an array of window objects for a
     * `?safra=` query. Returns null when unconfigured so refreshSafra can report
     * `configured: false` rather than fail.
     */
    static async fetchZarcWindows(safra) {
        const endpoint = process.env.ZARC_API_URL;
        if (!endpoint)
            return null;
        try {
            const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}safra=${encodeURIComponent(safra)}`;
            const headers = {};
            if (process.env.ZARC_API_TOKEN) {
                headers.Authorization = `Bearer ${process.env.ZARC_API_TOKEN}`;
            }
            const res = await fetch(url, { headers });
            if (!res.ok) {
                console.error(`ZarcService: ZARC API request failed (${res.status})`);
                return null;
            }
            const data = await res.json();
            const rows = Array.isArray(data) ? data : data.recomendacoes;
            if (!Array.isArray(rows))
                return null;
            return rows.filter(isZarcWindowDTO);
        }
        catch (err) {
            console.error('ZarcService: ZARC API request error', err);
            return null;
        }
    }
}
exports.ZarcService = ZarcService;
function isZarcWindowDTO(v) {
    if (!v || typeof v !== 'object')
        return false;
    const o = v;
    return (typeof o.zarc_crop_code === 'string' &&
        typeof o.municipio_ibge === 'string' &&
        typeof o.uf === 'string' &&
        typeof o.solo_tipo === 'number' &&
        typeof o.risco_pct === 'number' &&
        Array.isArray(o.decendios));
}
//# sourceMappingURL=zarcService.js.map