import { prisma } from '../../prismaClient';
import { NotFoundError, ValidationError } from '../../middleware/errorHandler';
import { parseCoords, roundCoord } from './coordUtils';
import { ClimaService } from './climaService';

/** solo_lookup_cache grid resolution: 2 decimal places (~1.1 km at the equator). */
const SOLO_CACHE_DECIMALS = 2;

const SOLO_SOURCES = ['pronasolos', 'user', 'expert', 'unknown'] as const;
type SoloSource = (typeof SOLO_SOURCES)[number];

export interface CreateLocalizacaoInput {
    city?: string | null;
    state?: string | null;
    country?: string | null;
    latitude?: number | string | null;
    longitude?: number | string | null;
    /** Manual soil override. When set, the PronaSolos lookup is skipped. */
    solo_id?: string | null;
    /** Origin of a manual solo_id. Defaults to 'user'. */
    solo_source?: string | null;
    /** Skip Köppen derivation when the caller already knows the code. */
    koppen_code?: string | null;
}

/**
 * Geographic context shared across every especie_* observation table. One row
 * is created here per observation; clima_id and solo_id are derived from the
 * coordinates so the observation tables only carry a localizacao_id.
 */
export class ObservacaoLocalizacaoService {
    /**
     * Create one geographic-context row.
     *
     * Coordinates are optional — a location may be just a city/state. When
     * present, clima_id is derived via the Köppen lookup and solo_id via a
     * PronaSolos point query, unless the caller supplies a manual solo_id.
     */
    static async create(input: CreateLocalizacaoInput) {
        const hasLat = input.latitude !== undefined && input.latitude !== null && input.latitude !== '';
        const hasLon = input.longitude !== undefined && input.longitude !== null && input.longitude !== '';
        if (hasLat !== hasLon) {
            throw new ValidationError('Informe latitude e longitude juntas, ou nenhuma das duas');
        }

        let latitude: number | null = null;
        let longitude: number | null = null;
        let clima_id: string | null = null;

        if (hasLat && hasLon) {
            const coords = parseCoords(input.latitude, input.longitude);
            latitude = coords.latitude;
            longitude = coords.longitude;
            clima_id = (await ClimaService.classify(latitude, longitude, input.koppen_code)).clima_id;
        }

        // Soil: a manual override wins; otherwise derive from coords when present.
        let solo_id: string | null = null;
        let solo_source: SoloSource | null = null;
        if (input.solo_id) {
            const solo = await prisma.solo.findUnique({
                where: { id: input.solo_id },
                select: { id: true },
            });
            if (!solo) throw new NotFoundError('Solo');
            solo_id = solo.id;
            solo_source = this.normalizeSoloSource(input.solo_source) ?? 'user';
        } else if (latitude !== null && longitude !== null) {
            solo_id = await this.deriveSolo(latitude, longitude);
            solo_source = solo_id ? 'pronasolos' : 'unknown';
        }

        return prisma.observacaoLocalizacao.create({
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
    static async getById(id: string) {
        const row = await prisma.observacaoLocalizacao.findUnique({
            where: { id },
            include: { clima: true, solo: true },
        });
        if (!row) throw new NotFoundError('Localização');
        return row;
    }

    private static normalizeSoloSource(value: unknown): SoloSource | null {
        return typeof value === 'string' && (SOLO_SOURCES as readonly string[]).includes(value)
            ? (value as SoloSource)
            : null;
    }

    /**
     * Derive a solo_id from a coordinate via PronaSolos, memoized in
     * `solo_lookup_cache`. Returns null when PronaSolos is not configured or the
     * point query yields no SiBCS class — the observation is still recorded,
     * just without a soil tag (solo_source becomes 'unknown').
     */
    private static async deriveSolo(lat: number, lon: number): Promise<string | null> {
        const lat_rounded = roundCoord(lat, SOLO_CACHE_DECIMALS);
        const lon_rounded = roundCoord(lon, SOLO_CACHE_DECIMALS);

        const cached = await prisma.soloLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
        });
        if (cached) return cached.solo_id;

        const sibcsCode = await this.fetchPronaSolosClass(lat, lon);
        if (!sibcsCode) return null;

        const solo = await prisma.solo.findUnique({
            where: { sibcs_code: sibcsCode },
            select: { id: true },
        });
        if (!solo) {
            console.warn(
                `ObservacaoLocalizacaoService: SiBCS code "${sibcsCode}" has no solo reference row`,
            );
            return null;
        }

        await prisma.soloLookupCache.upsert({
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
    private static async fetchPronaSolosClass(lat: number, lon: number): Promise<string | null> {
        const endpoint = process.env.PRONASOLOS_API_URL;
        if (!endpoint) return null;
        try {
            const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}lat=${lat}&lon=${lon}`;
            const res = await fetch(url);
            if (!res.ok) {
                console.error(`ObservacaoLocalizacaoService: PronaSolos lookup failed (${res.status})`);
                return null;
            }
            const data = (await res.json()) as { sibcs_code?: string };
            return typeof data.sibcs_code === 'string' ? data.sibcs_code.trim() || null : null;
        } catch (err) {
            console.error('ObservacaoLocalizacaoService: PronaSolos lookup error', err);
            return null;
        }
    }
}
