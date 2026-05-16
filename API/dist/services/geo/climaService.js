"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClimaService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const coordUtils_1 = require("./coordUtils");
/** clima_lookup_cache grid resolution: 2 decimal places (~1.1 km at the equator). */
const CACHE_DECIMALS = 2;
/**
 * Köppen-Geiger climate classification. `clima` is a seeded reference table of
 * the 30 standard Köppen classes; a coordinate is mapped to one of them and the
 * mapping memoized in `clima_lookup_cache` at a ~1km grid.
 *
 * Köppen is a stable, long-term attribute — unlike a weather forecast, which is
 * a separate concern handled by ClimaPrevisaoService.
 */
class ClimaService {
    /**
     * Resolve the Köppen climate for a coordinate. Cache-first against
     * `clima_lookup_cache`; on a miss the code is derived from the coordinate
     * and the result memoized.
     *
     * `koppenCodeHint` lets a caller that already knows the code (e.g. from an
     * upstream dataset) skip the raster derivation entirely.
     */
    static async classify(latitude, longitude, koppenCodeHint) {
        const { latitude: lat, longitude: lon } = (0, coordUtils_1.parseCoords)(latitude, longitude);
        const lat_rounded = (0, coordUtils_1.roundCoord)(lat, CACHE_DECIMALS);
        const lon_rounded = (0, coordUtils_1.roundCoord)(lon, CACHE_DECIMALS);
        const cached = await prismaClient_1.prisma.climaLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
            include: { clima: { select: { id: true, koppen_code: true } } },
        });
        if (cached) {
            return { clima_id: cached.clima_id, koppen_code: cached.clima.koppen_code, from_cache: true };
        }
        const code = (koppenCodeHint ?? (await this.deriveKoppenCode(lat, lon)))?.trim() || null;
        if (!code)
            return { clima_id: null, koppen_code: null, from_cache: false };
        const clima = await prismaClient_1.prisma.clima.findUnique({
            where: { koppen_code: code },
            select: { id: true, koppen_code: true },
        });
        if (!clima) {
            // Derivation produced a code with no matching reference row — surface
            // it without poisoning the cache with an unresolvable key.
            console.warn(`ClimaService: Köppen code "${code}" has no clima reference row`);
            return { clima_id: null, koppen_code: code, from_cache: false };
        }
        await prismaClient_1.prisma.climaLookupCache.upsert({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
            create: { lat_rounded, lon_rounded, clima_id: clima.id },
            update: { clima_id: clima.id, looked_up_at: new Date() },
        });
        return { clima_id: clima.id, koppen_code: clima.koppen_code, from_cache: false };
    }
    /** All Köppen reference rows, ordered by code — for populating selectors. */
    static listAll() {
        return prismaClient_1.prisma.clima.findMany({ orderBy: { koppen_code: 'asc' } });
    }
    /** Look up a single reference row by Köppen code. */
    static async getByCode(koppenCode) {
        const clima = await prismaClient_1.prisma.clima.findUnique({ where: { koppen_code: koppenCode.trim() } });
        if (!clima)
            throw new errorHandler_1.NotFoundError('Classificação climática');
        return clima;
    }
    /**
     * Derive a Köppen-Geiger code from a coordinate.
     *
     * Integration seam for the in-process Köppen-Geiger raster. When
     * KOPPEN_RASTER_URL is configured the lookup is delegated to that service;
     * otherwise classification is skipped (clima_id stays null) so observations
     * can still be recorded without a climate tag.
     */
    static async deriveKoppenCode(lat, lon) {
        const endpoint = process.env.KOPPEN_RASTER_URL;
        if (!endpoint)
            return null;
        try {
            const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}lat=${lat}&lon=${lon}`;
            const res = await fetch(url);
            if (!res.ok) {
                console.error(`ClimaService: Köppen raster lookup failed (${res.status})`);
                return null;
            }
            const data = (await res.json());
            return typeof data.koppen_code === 'string' ? data.koppen_code : null;
        }
        catch (err) {
            console.error('ClimaService: Köppen raster lookup error', err);
            return null;
        }
    }
}
exports.ClimaService = ClimaService;
//# sourceMappingURL=climaService.js.map