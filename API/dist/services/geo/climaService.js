"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClimaService = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const zlib = __importStar(require("zlib"));
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const coordUtils_1 = require("./coordUtils");
/** clima_lookup_cache grid resolution: 2 decimal places (~1.1 km at the equator). */
const CACHE_DECIMALS = 2;
// ── Köppen-Geiger raster ─────────────────────────────────────────────────────
// Beck, H.E. et al. (2018), "Present and future Köppen-Geiger climate
// classification maps at 1-km resolution", Nature Scientific Data (CC BY 4.0).
// The bundled file is the present-day 0.083° (~10 km) map, converted to a
// gzipped row-major 8-bit byte array — one cell per pixel, global extent,
// origin top-left. Pixel values 1..30 map to KOPPEN_LEGEND; 0 = ocean/no-data.
const KOPPEN_LEGEND = [
    'Af', 'Am', 'Aw', 'BWh', 'BWk', 'BSh', 'BSk', 'Csa', 'Csb', 'Csc',
    'Cwa', 'Cwb', 'Cwc', 'Cfa', 'Cfb', 'Cfc', 'Dsa', 'Dsb', 'Dsc', 'Dsd',
    'Dwa', 'Dwb', 'Dwc', 'Dwd', 'Dfa', 'Dfb', 'Dfc', 'Dfd', 'ET', 'EF',
];
const KOPPEN_RASTER_WIDTH = 4320;
const KOPPEN_RASTER_HEIGHT = 2160;
const KOPPEN_RASTER_PATH = process.env.KOPPEN_RASTER_PATH
    ?? path.resolve(__dirname, '../../../data/koppen-geiger.bin.gz');
/** The decompressed raster, loaded once on first use (`null` if unreadable). */
let koppenRaster;
function loadKoppenRaster() {
    if (koppenRaster === undefined) {
        try {
            koppenRaster = zlib.gunzipSync(fs.readFileSync(KOPPEN_RASTER_PATH));
        }
        catch (err) {
            console.error('ClimaService: could not load the Köppen raster', err);
            koppenRaster = null;
        }
    }
    return koppenRaster;
}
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
        const code = (koppenCodeHint ?? this.deriveKoppenCode(lat, lon))?.trim() || null;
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
     * Derive a Köppen-Geiger code from a coordinate via an in-process lookup in
     * the bundled Beck et al. raster. Returns null over ocean / no-data, or when
     * the raster cannot be read — so observations are still recorded, just
     * without a climate tag.
     */
    static deriveKoppenCode(lat, lon) {
        const raster = loadKoppenRaster();
        if (!raster)
            return null;
        const w = KOPPEN_RASTER_WIDTH;
        const h = KOPPEN_RASTER_HEIGHT;
        // Map the coordinate to a pixel (origin top-left), clamped to bounds.
        const px = Math.min(Math.max(Math.floor(((lon + 180) / 360) * w), 0), w - 1);
        const py = Math.min(Math.max(Math.floor(((90 - lat) / 180) * h), 0), h - 1);
        return KOPPEN_LEGEND[raster[py * w + px] - 1] ?? null;
    }
}
exports.ClimaService = ClimaService;
//# sourceMappingURL=climaService.js.map