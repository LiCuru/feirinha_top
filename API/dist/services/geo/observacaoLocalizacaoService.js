"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ObservacaoLocalizacaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const coordUtils_1 = require("./coordUtils");
const climaService_1 = require("./climaService");
const resourceAuthService_1 = require("../auth/resourceAuthService");
/** solo_lookup_cache grid resolution: 2 decimal places (~1.1 km at the equator). */
const SOLO_CACHE_DECIMALS = 2;
/**
 * PronaSolos soil map — EMBRAPA's GeoServer WFS, the 1:5,000,000 Brazil layer.
 * `geometry` is the geometry attribute; the layer's `ordem1` property carries
 * the dominant SiBCS soil order. The base URL can be overridden via env.
 */
const PRONASOLOS_WFS_URL = process.env.PRONASOLOS_WFS_URL
    ?? 'https://geoinfo.dados.embrapa.br/geoserver/ows';
const PRONASOLOS_LAYER = 'geonode:brasil_solos_5m_20201104';
const SOLO_SOURCES = ['pronasolos', 'user', 'expert', 'unknown'];
/**
 * Relations returned with a localizacao. Beyond clima/solo, it attaches the
 * linked PronaSolos detection's *display* fields — the refined soil description
 * (sub-order, great group, dominant class, legend text) — so the UI can show
 * more than the order-level `solo`. Audit-only columns (resposta_bruta,
 * http_status, erro_mensagem, wfs_layer) are intentionally left out.
 */
const LOCALIZACAO_INCLUDE = {
    clima: true,
    solo: true,
    solo_deteccao: {
        select: {
            pronasolos_ordem: true,
            pronasolos_subordem: true,
            pronasolos_grande_grupo: true,
            pronasolos_classe_dom: true,
            pronasolos_simbolos: true,
            pronasolos_leg_desc: true,
            status: true,
            detected_at: true,
        },
    },
};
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
        let solo_deteccao_id = null;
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
            const det = await this.deriveSolo(latitude, longitude);
            solo_id = det.solo_id;
            solo_deteccao_id = det.deteccao_id;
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
                solo_deteccao_id,
            },
            include: LOCALIZACAO_INCLUDE,
        });
    }
    /**
     * Fetch one location with its resolved clima/solo reference rows.
     *
     * A coordenada EXATA é o ponto da roça de alguém. Ela só volta inteira
     * para quem gerencia uma atividade ligada a esta localização (a dona ou o
     * grupo dela); para qualquer outra conta logada vai arredondada a uma casa
     * decimal (~11 km) — o bastante para clima/solo/município, não para achar
     * o terreno. A linha não tem dono próprio: a posse vem das atividades.
     */
    static async getById(id, viewerId) {
        const row = await prismaClient_1.prisma.observacaoLocalizacao.findUnique({
            where: { id },
            include: LOCALIZACAO_INCLUDE,
        });
        if (!row)
            throw new errorHandler_1.NotFoundError('Localização');
        const ligadas = await prismaClient_1.prisma.atividade.findMany({
            where: { localizacao_id: id },
            select: { id: true },
            take: 50,
        });
        let gerencia = false;
        for (const a of ligadas) {
            if (await resourceAuthService_1.ResourceAuthService.canManage(viewerId, 'atividade', a.id)) {
                gerencia = true;
                break;
            }
        }
        if (gerencia)
            return row;
        const arredondar = (v) => (v == null ? null : Math.round(Number(v) * 10) / 10);
        return { ...row, latitude: arredondar(row.latitude), longitude: arredondar(row.longitude), coordenada_aproximada: true };
    }
    static normalizeSoloSource(value) {
        return typeof value === 'string' && SOLO_SOURCES.includes(value)
            ? value
            : null;
    }
    /**
     * Derive a solo_id from a coordinate via the PronaSolos soil map.
     *
     * Cache-first against `solo_lookup_cache`. On a cache miss it queries the
     * PronaSolos WFS, writes one `solo_deteccao` audit row for the lookup (every
     * outcome — success, no-coverage, no-match, error), and memoizes a clean
     * resolution. Returns the resolved `solo_id` (null when unresolved) and the
     * `solo_deteccao` row id, so the caller can link the observation to it.
     * A cache hit returns `deteccao_id: null` — no WFS query, no new audit row.
     */
    static async deriveSolo(lat, lon) {
        const lat_rounded = (0, coordUtils_1.roundCoord)(lat, SOLO_CACHE_DECIMALS);
        const lon_rounded = (0, coordUtils_1.roundCoord)(lon, SOLO_CACHE_DECIMALS);
        const cached = await prismaClient_1.prisma.soloLookupCache.findUnique({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
        });
        if (cached)
            return { solo_id: cached.solo_id, deteccao_id: null };
        const lookup = await this.fetchPronaSolos(lat, lon);
        const props = lookup.props;
        const str = (k) => props && typeof props[k] === 'string' && props[k].trim() ? props[k].trim() : null;
        const ordem = str('ordem1');
        // Resolve the SiBCS order to a `solo` reference row. PronaSolos returns
        // the order upper-cased ("LATOSSOLOS"); the table stores it title-cased.
        let solo_id = null;
        if (ordem) {
            const solo = await prismaClient_1.prisma.solo.findFirst({
                where: { sibcs_label: { equals: ordem, mode: 'insensitive' } },
                select: { id: true },
            });
            solo_id = solo?.id ?? null;
        }
        const status = !lookup.ok ? 'erro'
            : props === null ? 'sem_dados'
                : solo_id ? 'sucesso'
                    : 'sem_correspondencia';
        if (status === 'sem_correspondencia' && ordem) {
            console.warn(`ObservacaoLocalizacaoService: PronaSolos order "${ordem}" has no solo reference row`);
        }
        // Audit row — written for every WFS lookup, whatever the outcome.
        const deteccao = await prismaClient_1.prisma.soloDeteccao.create({
            data: {
                latitude: lat,
                longitude: lon,
                lat_rounded,
                lon_rounded,
                pronasolos_simbolos: str('simbolos'),
                pronasolos_ordem: ordem,
                pronasolos_subordem: str('subordem1'),
                pronasolos_grande_grupo: str('gdegrupo1'),
                pronasolos_classe_dom: str('classe_dom'),
                pronasolos_leg_desc: str('leg_desc'),
                resposta_bruta: props ?? undefined,
                solo_id,
                status,
                erro_mensagem: lookup.erro,
                http_status: lookup.httpStatus,
                wfs_layer: PRONASOLOS_LAYER,
            },
            select: { id: true },
        });
        // Memoize only a clean resolution.
        if (solo_id) {
            await prismaClient_1.prisma.soloLookupCache.upsert({
                where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
                create: { lat_rounded, lon_rounded, solo_id, source: 'pronasolos' },
                update: { solo_id, source: 'pronasolos', looked_up_at: new Date() },
            });
        }
        return { solo_id, deteccao_id: deteccao.id };
    }
    /**
     * Query the PronaSolos soil map (EMBRAPA GeoServer WFS) at a coordinate — a
     * point-in-polygon `INTERSECTS` filter on the `geonode:brasil_solos_5m_20201104`
     * layer. Returns the matched feature's raw properties (`ordem1`, `simbolos`,
     * etc.), `props: null` when no polygon covers the point, plus the HTTP
     * outcome — everything `deriveSolo` needs to write the audit row.
     *
     * Axis order: this GeoServer's WFS 2.0 with EPSG:4326 expects the POINT
     * literal as `latitude longitude`.
     */
    static async fetchPronaSolos(lat, lon) {
        const params = new URLSearchParams({
            service: 'WFS',
            version: '2.0.0',
            request: 'GetFeature',
            typeName: PRONASOLOS_LAYER,
            outputFormat: 'application/json',
            count: '1',
            cql_filter: `INTERSECTS(geometry,POINT(${lat} ${lon}))`,
        });
        try {
            const res = await fetch(`${PRONASOLOS_WFS_URL}?${params.toString()}`);
            if (!res.ok) {
                console.error(`ObservacaoLocalizacaoService: PronaSolos WFS failed (${res.status})`);
                return { ok: false, httpStatus: res.status, erro: `HTTP ${res.status}`, props: null };
            }
            const data = (await res.json());
            return { ok: true, httpStatus: res.status, erro: null, props: data.features?.[0]?.properties ?? null };
        }
        catch (err) {
            const erro = err instanceof Error ? err.message : String(err);
            console.error('ObservacaoLocalizacaoService: PronaSolos WFS error', err);
            return { ok: false, httpStatus: null, erro, props: null };
        }
    }
}
exports.ObservacaoLocalizacaoService = ObservacaoLocalizacaoService;
//# sourceMappingURL=observacaoLocalizacaoService.js.map