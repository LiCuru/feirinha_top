import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { prisma } from '../../prismaClient';
import { NotFoundError } from '../../middleware/errorHandler';
import { parseCoords, roundCoord } from './coordUtils';

/** clima_lookup_cache grid resolution: 2 decimal places (~1.1 km at the equator). */
const CACHE_DECIMALS = 2;

// ── Köppen-Geiger raster ─────────────────────────────────────────────────────
// Beck, H.E. et al. (2018), "Present and future Köppen-Geiger climate
// classification maps at 1-km resolution", Nature Scientific Data (CC BY 4.0).
// The bundled file is the present-day 0.083° (~10 km) map, converted to a
// gzipped row-major 8-bit byte array — one cell per pixel, global extent,
// origin top-left. Pixel values 1..30 map to KOPPEN_LEGEND; 0 = ocean/no-data.
const KOPPEN_LEGEND: readonly string[] = [
    'Af', 'Am', 'Aw', 'BWh', 'BWk', 'BSh', 'BSk', 'Csa', 'Csb', 'Csc',
    'Cwa', 'Cwb', 'Cwc', 'Cfa', 'Cfb', 'Cfc', 'Dsa', 'Dsb', 'Dsc', 'Dsd',
    'Dwa', 'Dwb', 'Dwc', 'Dwd', 'Dfa', 'Dfb', 'Dfc', 'Dfd', 'ET', 'EF',
];
const KOPPEN_RASTER_WIDTH = 4320;
const KOPPEN_RASTER_HEIGHT = 2160;
const KOPPEN_RASTER_PATH = process.env.KOPPEN_RASTER_PATH
    ?? path.resolve(__dirname, '../../../data/koppen-geiger.bin.gz');

/** The decompressed raster, loaded once on first use (`null` if unreadable). */
let koppenRaster: Uint8Array | null | undefined;
function loadKoppenRaster(): Uint8Array | null {
    if (koppenRaster === undefined) {
        try {
            koppenRaster = zlib.gunzipSync(fs.readFileSync(KOPPEN_RASTER_PATH));
        } catch (err) {
            console.error('ClimaService: could not load the Köppen raster', err);
            koppenRaster = null;
        }
    }
    return koppenRaster;
}

export interface ClimaClassification {
    clima_id: string | null;
    koppen_code: string | null;
    from_cache: boolean;
}

/**
 * Köppen-Geiger climate classification. `clima` is a seeded reference table of
 * the 30 standard Köppen classes; a coordinate is mapped to one of them and the
 * mapping memoized in `clima_lookup_cache` at a ~1km grid.
 *
 * Köppen is a stable, long-term attribute — unlike a weather forecast, which is
 * a separate concern handled by ClimaPrevisaoService.
 */
export class ClimaService {
    /**
     * Resolve the Köppen climate for a coordinate. Cache-first against
     * `clima_lookup_cache`; on a miss the code is derived from the coordinate
     * and the result memoized.
     *
     * `koppenCodeHint` lets a caller that already knows the code (e.g. from an
     * upstream dataset) skip the raster derivation entirely.
     */
    static async classify(
        latitude: number,
        longitude: number,
        koppenCodeHint?: string | null,
    ): Promise<ClimaClassification> {
        const { latitude: lat, longitude: lon } = parseCoords(latitude, longitude);
        const lat_rounded = roundCoord(lat, CACHE_DECIMALS);
        const lon_rounded = roundCoord(lon, CACHE_DECIMALS);

        const cached = await prisma.climaLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
            include: { clima: { select: { id: true, koppen_code: true } } },
        });
        if (cached) {
            return { clima_id: cached.clima_id, koppen_code: cached.clima.koppen_code, from_cache: true };
        }

        const code = (koppenCodeHint ?? this.deriveKoppenCode(lat, lon))?.trim() || null;
        if (!code) return { clima_id: null, koppen_code: null, from_cache: false };

        const clima = await prisma.clima.findUnique({
            where: { koppen_code: code },
            select: { id: true, koppen_code: true },
        });
        if (!clima) {
            // Derivation produced a code with no matching reference row — surface
            // it without poisoning the cache with an unresolvable key.
            console.warn(`ClimaService: Köppen code "${code}" has no clima reference row`);
            return { clima_id: null, koppen_code: code, from_cache: false };
        }

        await prisma.climaLookupCache.upsert({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
            create: { lat_rounded, lon_rounded, clima_id: clima.id },
            update: { clima_id: clima.id, looked_up_at: new Date() },
        });

        return { clima_id: clima.id, koppen_code: clima.koppen_code, from_cache: false };
    }

    /** All Köppen reference rows, ordered by code — for populating selectors. */
    static listAll() {
        return prisma.clima.findMany({ orderBy: { koppen_code: 'asc' } });
    }

    /** Look up a single reference row by Köppen code. */
    static async getByCode(koppenCode: string) {
        const clima = await prisma.clima.findUnique({ where: { koppen_code: koppenCode.trim() } });
        if (!clima) throw new NotFoundError('Classificação climática');
        return clima;
    }

    /**
     * Derive a Köppen-Geiger code from a coordinate via an in-process lookup in
     * the bundled Beck et al. raster. Returns null over ocean / no-data, or when
     * the raster cannot be read — so observations are still recorded, just
     * without a climate tag.
     */
    private static deriveKoppenCode(lat: number, lon: number): string | null {
        const raster = loadKoppenRaster();
        if (!raster) return null;
        const w = KOPPEN_RASTER_WIDTH;
        const h = KOPPEN_RASTER_HEIGHT;
        // Map the coordinate to a pixel (origin top-left), clamped to bounds.
        const px = Math.min(Math.max(Math.floor(((lon + 180) / 360) * w), 0), w - 1);
        const py = Math.min(Math.max(Math.floor(((90 - lat) / 180) * h), 0), h - 1);
        return KOPPEN_LEGEND[raster[py * w + px] - 1] ?? null;
    }
}
