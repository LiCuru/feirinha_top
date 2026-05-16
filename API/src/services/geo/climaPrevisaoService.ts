import { prisma } from '../../prismaClient';
import { parseCoords, roundCoord } from './coordUtils';

/** clima_previsao_cache grid resolution — ClimAPI's native grid is ~25 km (~0.1°). */
const FORECAST_DECIMALS = 1;
/** ClimAPI refreshes the GFS forecast roughly every 6h. */
const FORECAST_TTL_MS = 6 * 60 * 60 * 1000;

export interface ForecastResult {
    latitude: number;
    longitude: number;
    data_execucao: Date;
    previsao: unknown;
    expires_at: Date;
    from_cache: boolean;
    /** True when ClimAPI was unreachable and a stale cached row was returned. */
    stale: boolean;
}

/**
 * Short-range weather forecast (EMBRAPA ClimAPI). Unlike ClimaService's stable
 * Köppen classification, this is ephemeral GFS data — refreshed every ~6h,
 * spanning ±10 days — so it lives in `clima_previsao_cache` as a time-bounded
 * cache and is never attached to an observation.
 */
export class ClimaPrevisaoService {
    /**
     * Forecast for a coordinate, cached per ~0.1° cell.
     *
     * A fresh cached row (expires_at in the future) is returned as-is.
     * Otherwise ClimAPI is queried and the cell refreshed. If ClimAPI is
     * unreachable but a stale row exists, the stale row is returned (flagged
     * `stale`) rather than failing. Returns null only when there is neither a
     * cached row nor a reachable ClimAPI.
     */
    static async getForecast(latitude: number, longitude: number): Promise<ForecastResult | null> {
        const { latitude: lat, longitude: lon } = parseCoords(latitude, longitude);
        const lat_rounded = roundCoord(lat, FORECAST_DECIMALS);
        const lon_rounded = roundCoord(lon, FORECAST_DECIMALS);
        const key = { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } };

        const cached = await prisma.climaPrevisaoCache.findUnique({ where: key });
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
        const row = await prisma.climaPrevisaoCache.upsert({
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
    static async pruneExpired(): Promise<number> {
        const { count } = await prisma.climaPrevisaoCache.deleteMany({
            where: { expires_at: { lt: new Date() } },
        });
        return count;
    }

    /**
     * EMBRAPA ClimAPI integration seam. Delegated to CLIMAPI_URL when configured
     * (ClimAPI requires an EMBRAPA AgroAPI token, passed via CLIMAPI_TOKEN);
     * otherwise forecasts are unavailable and getForecast falls back to cache.
     */
    private static async fetchClimApi(
        lat: number,
        lon: number,
    ): Promise<{ data_execucao: Date; previsao: any } | null> {
        const endpoint = process.env.CLIMAPI_URL;
        if (!endpoint) return null;
        try {
            const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}lat=${lat}&lon=${lon}`;
            const headers: Record<string, string> = {};
            if (process.env.CLIMAPI_TOKEN) {
                headers.Authorization = `Bearer ${process.env.CLIMAPI_TOKEN}`;
            }
            const res = await fetch(url, { headers });
            if (!res.ok) {
                console.error(`ClimaPrevisaoService: ClimAPI request failed (${res.status})`);
                return null;
            }
            const data = (await res.json()) as { data_execucao?: string; previsao?: unknown };
            const execucao = data.data_execucao ? new Date(data.data_execucao) : new Date();
            return {
                data_execucao: Number.isNaN(execucao.getTime()) ? new Date() : execucao,
                previsao: data.previsao ?? data,
            };
        } catch (err) {
            console.error('ClimaPrevisaoService: ClimAPI request error', err);
            return null;
        }
    }
}
