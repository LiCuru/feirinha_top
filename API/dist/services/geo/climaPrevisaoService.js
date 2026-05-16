"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClimaPrevisaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const coordUtils_1 = require("./coordUtils");
/** clima_previsao_cache grid resolution — ClimAPI's native grid is ~25 km (~0.1°). */
const FORECAST_DECIMALS = 1;
/** ClimAPI refreshes the GFS forecast roughly every 6h. */
const FORECAST_TTL_MS = 6 * 60 * 60 * 1000;
/**
 * Short-range weather forecast (EMBRAPA ClimAPI). Unlike ClimaService's stable
 * Köppen classification, this is ephemeral GFS data — refreshed every ~6h,
 * spanning ±10 days — so it lives in `clima_previsao_cache` as a time-bounded
 * cache and is never attached to an observation.
 */
class ClimaPrevisaoService {
    /**
     * Forecast for a coordinate, cached per ~0.1° cell.
     *
     * A fresh cached row (expires_at in the future) is returned as-is.
     * Otherwise ClimAPI is queried and the cell refreshed. If ClimAPI is
     * unreachable but a stale row exists, the stale row is returned (flagged
     * `stale`) rather than failing. Returns null only when there is neither a
     * cached row nor a reachable ClimAPI.
     */
    static async getForecast(latitude, longitude) {
        const { latitude: lat, longitude: lon } = (0, coordUtils_1.parseCoords)(latitude, longitude);
        const lat_rounded = (0, coordUtils_1.roundCoord)(lat, FORECAST_DECIMALS);
        const lon_rounded = (0, coordUtils_1.roundCoord)(lon, FORECAST_DECIMALS);
        const key = { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } };
        const cached = await prismaClient_1.prisma.climaPrevisaoCache.findUnique({ where: key });
        if (cached && cached.expires_at > new Date()) {
            return {
                latitude: lat_rounded,
                longitude: lon_rounded,
                data_execucao: cached.data_execucao,
                previsao: cached.previsao,
                expires_at: cached.expires_at,
                from_cache: true,
                stale: false,
            };
        }
        const fetched = await this.fetchClimApi(lat_rounded, lon_rounded);
        if (!fetched) {
            // ClimAPI unavailable — fall back to the stale row if we have one.
            if (cached) {
                return {
                    latitude: lat_rounded,
                    longitude: lon_rounded,
                    data_execucao: cached.data_execucao,
                    previsao: cached.previsao,
                    expires_at: cached.expires_at,
                    from_cache: true,
                    stale: true,
                };
            }
            return null;
        }
        const expires_at = new Date(Date.now() + FORECAST_TTL_MS);
        const row = await prismaClient_1.prisma.climaPrevisaoCache.upsert({
            where: key,
            create: {
                lat_rounded,
                lon_rounded,
                data_execucao: fetched.data_execucao,
                previsao: fetched.previsao,
                expires_at,
            },
            update: {
                data_execucao: fetched.data_execucao,
                previsao: fetched.previsao,
                expires_at,
                fetched_at: new Date(),
            },
        });
        return {
            latitude: lat_rounded,
            longitude: lon_rounded,
            data_execucao: row.data_execucao,
            previsao: row.previsao,
            expires_at: row.expires_at,
            from_cache: false,
            stale: false,
        };
    }
    /** Evict expired cache rows. Intended for a periodic cleanup job. */
    static async pruneExpired() {
        const { count } = await prismaClient_1.prisma.climaPrevisaoCache.deleteMany({
            where: { expires_at: { lt: new Date() } },
        });
        return count;
    }
    /**
     * EMBRAPA ClimAPI integration seam. Delegated to CLIMAPI_URL when configured
     * (ClimAPI requires an EMBRAPA AgroAPI token, passed via CLIMAPI_TOKEN);
     * otherwise forecasts are unavailable and getForecast falls back to cache.
     */
    static async fetchClimApi(lat, lon) {
        const endpoint = process.env.CLIMAPI_URL;
        if (!endpoint)
            return null;
        try {
            const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}lat=${lat}&lon=${lon}`;
            const headers = {};
            if (process.env.CLIMAPI_TOKEN) {
                headers.Authorization = `Bearer ${process.env.CLIMAPI_TOKEN}`;
            }
            const res = await fetch(url, { headers });
            if (!res.ok) {
                console.error(`ClimaPrevisaoService: ClimAPI request failed (${res.status})`);
                return null;
            }
            const data = (await res.json());
            const execucao = data.data_execucao ? new Date(data.data_execucao) : new Date();
            return {
                data_execucao: Number.isNaN(execucao.getTime()) ? new Date() : execucao,
                previsao: data.previsao ?? data,
            };
        }
        catch (err) {
            console.error('ClimaPrevisaoService: ClimAPI request error', err);
            return null;
        }
    }
}
exports.ClimaPrevisaoService = ClimaPrevisaoService;
//# sourceMappingURL=climaPrevisaoService.js.map