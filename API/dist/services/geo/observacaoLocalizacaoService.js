"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ObservacaoLocalizacaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const coordUtils_1 = require("./coordUtils");
const climaService_1 = require("./climaService");
/** solo_lookup_cache grid resolution: 2 decimal places (~1.1 km at the equator). */
const SOLO_CACHE_DECIMALS = 2;
const SOLO_SOURCES = ['pronasolos', 'user', 'expert', 'unknown'];
/**
 * Geographic context shared across every especie_* observation table. One row
 * is created here per observation; clima_id and solo_id are derived from the
 * coordinates so the observation tables only carry a localizacao_id.
 */
class ObservacaoLocalizacaoService {
    /**
     * Create one geographic-context row.
     *
     * Coordinates are optional — a location may be just a city/state. When
     * present, clima_id is derived via the Köppen lookup and solo_id via a
     * PronaSolos point query, unless the caller supplies a manual solo_id.
     */
    static async create(input) {
        const hasLat = input.latitude !== undefined && input.latitude !== null && input.latitude !== '';
        const hasLon = input.longitude !== undefined && input.longitude !== null && input.longitude !== '';
        if (hasLat !== hasLon) {
            throw new errorHandler_1.ValidationError('Informe latitude e longitude juntas, ou nenhuma das duas');
        }
        let latitude = null;
        let longitude = null;
        let clima_id = null;
        if (hasLat && hasLon) {
            const coords = (0, coordUtils_1.parseCoords)(input.latitude, input.longitude);
            latitude = coords.latitude;
            longitude = coords.longitude;
            clima_id = (await climaService_1.ClimaService.classify(latitude, longitude, input.koppen_code)).clima_id;
        }
        // Soil: a manual override wins; otherwise derive from coords when present.
        let solo_id = null;
        let solo_source = null;
        if (input.solo_id) {
            const solo = await prismaClient_1.prisma.solo.findUnique({
                where: { id: input.solo_id },
                select: { id: true },
            });
            if (!solo)
                throw new errorHandler_1.NotFoundError('Solo');
            solo_id = solo.id;
            solo_source = this.normalizeSoloSource(input.solo_source) ?? 'user';
        }
        else if (latitude !== null && longitude !== null) {
            solo_id = await this.deriveSolo(latitude, longitude);
            solo_source = solo_id ? 'pronasolos' : 'unknown';
        }
        return prismaClient_1.prisma.observacaoLocalizacao.create({
            data: {
                city: input.city?.trim() || null,
                state: input.state?.trim() || null,
                country: input.country?.trim() || 'Brasil',
                latitude,
                longitude,
                clima_id,
                solo_id,
                solo_source,
            },
            include: { clima: true, solo: true },
        });
    }
    /** Fetch one location with its resolved clima/solo reference rows. */
    static async getById(id) {
        const row = await prismaClient_1.prisma.observacaoLocalizacao.findUnique({
            where: { id },
            include: { clima: true, solo: true },
        });
        if (!row)
            throw new errorHandler_1.NotFoundError('Localização');
        return row;
    }
    static normalizeSoloSource(value) {
        return typeof value === 'string' && SOLO_SOURCES.includes(value)
            ? value
            : null;
    }
    /**
     * Derive a solo_id from a coordinate via PronaSolos, memoized in
     * `solo_lookup_cache`. Returns null when PronaSolos is not configured or the
     * point query yields no SiBCS class — the observation is still recorded,
     * just without a soil tag (solo_source becomes 'unknown').
     */
    static async deriveSolo(lat, lon) {
        const lat_rounded = (0, coordUtils_1.roundCoord)(lat, SOLO_CACHE_DECIMALS);
        const lon_rounded = (0, coordUtils_1.roundCoord)(lon, SOLO_CACHE_DECIMALS);
        const cached = await prismaClient_1.prisma.soloLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
        });
        if (cached)
            return cached.solo_id;
        const sibcsCode = await this.fetchPronaSolosClass(lat, lon);
        if (!sibcsCode)
            return null;
        const solo = await prismaClient_1.prisma.solo.findUnique({
            where: { sibcs_code: sibcsCode },
            select: { id: true },
        });
        if (!solo) {
            console.warn(`ObservacaoLocalizacaoService: SiBCS code "${sibcsCode}" has no solo reference row`);
            return null;
        }
        await prismaClient_1.prisma.soloLookupCache.upsert({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
            create: { lat_rounded, lon_rounded, solo_id: solo.id, source: 'pronasolos' },
            update: { solo_id: solo.id, source: 'pronasolos', looked_up_at: new Date() },
        });
        return solo.id;
    }
    /**
     * PronaSolos point-query integration seam. Delegated to PRONASOLOS_API_URL
     * when configured; otherwise soil classification is skipped.
     */
    static async fetchPronaSolosClass(lat, lon) {
        const endpoint = process.env.PRONASOLOS_API_URL;
        if (!endpoint)
            return null;
        try {
            const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}lat=${lat}&lon=${lon}`;
            const res = await fetch(url);
            if (!res.ok) {
                console.error(`ObservacaoLocalizacaoService: PronaSolos lookup failed (${res.status})`);
                return null;
            }
            const data = (await res.json());
            return typeof data.sibcs_code === 'string' ? data.sibcs_code.trim() || null : null;
        }
        catch (err) {
            console.error('ObservacaoLocalizacaoService: PronaSolos lookup error', err);
            return null;
        }
    }
}
exports.ObservacaoLocalizacaoService = ObservacaoLocalizacaoService;
//# sourceMappingURL=observacaoLocalizacaoService.js.map