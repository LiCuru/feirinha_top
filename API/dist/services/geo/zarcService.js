"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZarcService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const coordUtils_1 = require("./coordUtils");
const zarcUtils_1 = require("./zarcUtils");
/** municipio_lookup_cache grid resolution: 2 decimal places (~1.1 km at the equator). */
const MUNICIPIO_CACHE_DECIMALS = 2;
/** LocationIQ reverse-geocode endpoint (region host overridable via env). */
const DEFAULT_LOCATIONIQ_URL = 'https://us1.locationiq.com/v1/reverse';
/**
 * ZARC — Zoneamento Agrícola de Risco Climático (MAPA/Embrapa).
 *
 * Two directions of query:
 *  - {@link assess} — given a crop, place and date, is this a low-risk time to
 *    plant it?
 *  - {@link recommendCrops} — given just a place and date, which crops *can* be
 *    planted now?
 *
 * Zoning data comes from the official open-data CSV (loaded by the importer in
 * `zarcImporter.ts`). ZARC keys on município, so a coordinate is reverse-geocoded
 * via LocationIQ and matched against the `municipio` reference table; the
 * coordinate→município result is memoized in `municipio_lookup_cache`.
 */
class ZarcService {
    /**
     * Assess a planting against the official ZARC window. Always resolves —
     * `reason` explains any non-verdict so a caller can surface it without
     * try/catch.
     */
    static async assess(input) {
        const empty = (reason, extra = {}) => ({
            in_window: null,
            risco_pct: null,
            decendio_plantio: null,
            decendio_label: null,
            safra: null,
            municipio_ibge: null,
            municipio_nome: null,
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
        const munFields = {
            municipio_ibge: municipio.municipio_ibge,
            municipio_nome: municipio.municipio_nome,
            uf: municipio.uf,
        };
        const soloCodes = (0, zarcUtils_1.soloCodesFor)(input.soloTextural);
        if (soloCodes.length === 0)
            return empty('no_solo', munFields);
        const safra = input.safra?.trim() || (0, zarcUtils_1.deriveSafra)(input.dataPlantio);
        const decendio = (0, zarcUtils_1.decendioOf)(input.dataPlantio);
        const rows = await prismaClient_1.prisma.zarcRecomendacao.findMany({
            where: {
                zarc_crop_code: input.zarcCropCode,
                municipio_ibge: municipio.municipio_ibge,
                solo_tipo: { in: soloCodes },
                // The annual safra for the date, plus the non-annual categories
                // (perene/olerícola/sem-safra) so perennials & vegetables match.
                safra: { in: [safra, ...zarcUtils_1.SAFRA_SENTINELS] },
                ...(input.cicloGrupo?.trim() ? { ciclo_grupo: input.cicloGrupo.trim() } : {}),
                ...(input.manejo?.trim() ? { manejo: (0, zarcUtils_1.normalizeName)(input.manejo) } : {}),
            },
            orderBy: { risco_pct: 'asc' },
        });
        const janelas = rows.map((r) => ({
            risco_pct: r.risco_pct,
            decendios: this.asDecendioList(r.decendios),
            solo_tipo: r.solo_tipo,
            ciclo_grupo: r.ciclo_grupo,
            manejo: r.manejo,
        }));
        const base = {
            ...munFields,
            decendio_plantio: decendio,
            decendio_label: (0, zarcUtils_1.decendioLabel)(decendio),
            safra,
            janelas,
        };
        if (rows.length === 0)
            return empty('no_data', base);
        // Rows are ordered by ascending risk — the first window that contains the
        // decêndio is the lowest-risk level at which this date is sound.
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
     * to {@link assess}. Used by the standalone "is this a good time?" endpoint.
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
            soloTextural: args.soloTextural,
            dataPlantio: args.dataPlantio,
            cicloGrupo: args.cicloGrupo,
            manejo: args.manejo,
            safra: args.safra,
        });
    }
    /**
     * Assess an existing atividade de plantio. Pulls the crop code from its
     * espécie, the coordinate and soil class from its linked localização, and
     * the date from `data`. Returns a `reason` (never throws for missing inputs).
     */
    static async assessAtividade(atividadeId) {
        const plantio = await prismaClient_1.prisma.atividade.findUnique({
            where: { id: atividadeId },
            select: {
                data: true,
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
            throw new errorHandler_1.NotFoundError('Atividade');
        const loc = plantio.localizacao;
        if (!loc || loc.latitude == null || loc.longitude == null) {
            return this.assess({
                zarcCropCode: plantio.especie?.zarc_crop_code ?? null,
                latitude: 0,
                longitude: 0,
                soloTextural: null,
                dataPlantio: plantio.data,
            });
        }
        return this.assess({
            zarcCropCode: plantio.especie?.zarc_crop_code ?? null,
            latitude: Number(loc.latitude),
            longitude: Number(loc.longitude),
            soloTextural: loc.solo?.zarc_solo_tipo ?? null,
            dataPlantio: plantio.data,
        });
    }
    /**
     * "What to plant" — given a place and a date, every crop whose ZARC window
     * includes that date's decêndio in that município. Inverse of {@link assess}.
     *
     * Accepts either a coordinate (reverse-geocoded via LocationIQ) or a
     * município IBGE code directly. Soil is optional — when omitted, results
     * span all soil classes and each option carries its own `solo_tipo`.
     */
    static async recommendCrops(input) {
        const empty = (reason, extra = {}) => ({
            municipio_ibge: null,
            municipio_nome: null,
            uf: null,
            decendio: null,
            decendio_label: null,
            safra: null,
            culturas: [],
            reason,
            ...extra,
        });
        if (!input.dataPlantio)
            return empty('no_date');
        // Resolve the município — explicit code wins, else reverse-geocode.
        let municipio = null;
        if (input.municipioIbge?.trim()) {
            const row = await prismaClient_1.prisma.municipio.findUnique({
                where: { geocodigo: input.municipioIbge.trim() },
            });
            if (row)
                municipio = { municipio_ibge: row.geocodigo, municipio_nome: row.nome, uf: row.uf };
        }
        else if (input.latitude != null && input.longitude != null) {
            const { latitude, longitude } = (0, coordUtils_1.parseCoords)(input.latitude, input.longitude);
            municipio = await this.resolveMunicipio(latitude, longitude);
        }
        if (!municipio)
            return empty('no_municipio');
        const munFields = {
            municipio_ibge: municipio.municipio_ibge,
            municipio_nome: municipio.municipio_nome,
            uf: municipio.uf,
        };
        const safra = input.safra?.trim() || (0, zarcUtils_1.deriveSafra)(input.dataPlantio);
        const decendio = (0, zarcUtils_1.decendioOf)(input.dataPlantio);
        const soloCodes = (0, zarcUtils_1.soloCodesFor)(input.soloTextural);
        const rows = await prismaClient_1.prisma.zarcRecomendacao.findMany({
            where: {
                municipio_ibge: municipio.municipio_ibge,
                // Annual safra for the date + non-annual categories, so the
                // "what to plant" list includes perennials and vegetables.
                safra: { in: [safra, ...zarcUtils_1.SAFRA_SENTINELS] },
                ...(soloCodes.length > 0 ? { solo_tipo: { in: soloCodes } } : {}),
                ...(input.manejo?.trim() ? { manejo: (0, zarcUtils_1.normalizeName)(input.manejo) } : {}),
            },
        });
        // Keep only windows that contain the planting decêndio, then group by crop.
        const byCrop = new Map();
        for (const r of rows) {
            if (!this.asDecendioList(r.decendios).includes(decendio))
                continue;
            let crop = byCrop.get(r.zarc_crop_code);
            if (!crop) {
                crop = {
                    zarc_crop_code: r.zarc_crop_code,
                    cultura_nome: r.cultura_nome,
                    melhor_risco_pct: r.risco_pct,
                    opcoes: [],
                };
                byCrop.set(r.zarc_crop_code, crop);
            }
            crop.opcoes.push({
                risco_pct: r.risco_pct,
                solo_tipo: r.solo_tipo,
                ciclo_grupo: r.ciclo_grupo,
                manejo: r.manejo,
            });
            crop.melhor_risco_pct = Math.min(crop.melhor_risco_pct, r.risco_pct);
        }
        const culturas = [...byCrop.values()].sort((a, b) => a.melhor_risco_pct - b.melhor_risco_pct ||
            (a.cultura_nome ?? a.zarc_crop_code).localeCompare(b.cultura_nome ?? b.zarc_crop_code));
        for (const c of culturas)
            c.opcoes.sort((a, b) => a.risco_pct - b.risco_pct);
        return {
            ...munFields,
            decendio,
            decendio_label: (0, zarcUtils_1.decendioLabel)(decendio),
            safra,
            culturas,
            reason: culturas.length > 0 ? 'ok' : 'no_data',
        };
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
     * Risk-over-the-year curve for one crop in one município: for each of the 36
     * decêndios, the lowest ZARC risk level at which planting is recommended
     * (null where no window covers that decêndio). This is the data behind the
     * "risco ZARC ao longo do ano por espécie" graph.
     *
     * Resolves the crop code from `especieId` when not given directly, and the
     * município from its explicit IBGE code. Never throws for missing data —
     * `reason` explains an empty curve.
     */
    static async riskOverYear(input) {
        const base = {
            especie_id: input.especieId ?? null,
            zarc_crop_code: input.zarcCropCode?.trim() || null,
            cultura_nome: null,
            municipio_ibge: null,
            municipio_nome: null,
            uf: null,
            safra: null,
            safras_disponiveis: [],
        };
        const empty = (reason) => ({
            ...base,
            combos: [],
            reason,
        });
        // Resolve the crop code — explicit wins, else via the espécie.
        let cropCode = base.zarc_crop_code;
        if (!cropCode && input.especieId) {
            const especie = await prismaClient_1.prisma.especie.findUnique({
                where: { id: input.especieId },
                select: { zarc_crop_code: true },
            });
            if (!especie)
                throw new errorHandler_1.NotFoundError('Espécie');
            cropCode = especie.zarc_crop_code;
        }
        base.zarc_crop_code = cropCode;
        if (!cropCode)
            return empty('no_crop_code');
        // Resolve the município — explicit IBGE code wins, else reverse-geocode
        // the supplied coordinate (the "use my location" path).
        let municipio = null;
        if (input.municipioIbge?.trim()) {
            const row = await prismaClient_1.prisma.municipio.findUnique({
                where: { geocodigo: input.municipioIbge.trim() },
            });
            if (row)
                municipio = { municipio_ibge: row.geocodigo, municipio_nome: row.nome, uf: row.uf };
        }
        else if (input.latitude != null && input.longitude != null) {
            const { latitude, longitude } = (0, coordUtils_1.parseCoords)(input.latitude, input.longitude);
            municipio = await this.resolveMunicipio(latitude, longitude);
        }
        if (!municipio)
            return empty('no_municipio');
        base.municipio_ibge = municipio.municipio_ibge;
        base.municipio_nome = municipio.municipio_nome;
        base.uf = municipio.uf;
        const rows = await prismaClient_1.prisma.zarcRecomendacao.findMany({
            where: { zarc_crop_code: cropCode, municipio_ibge: municipio.municipio_ibge },
        });
        if (rows.length === 0)
            return empty('no_data');
        const safrasDisponiveis = [...new Set(rows.map((r) => r.safra))].sort();
        base.safras_disponiveis = safrasDisponiveis;
        // Target safra: explicit (if present in the data), else the latest annual
        // crop-year (YYYY/YYYY), else whatever the data carries first.
        const annual = safrasDisponiveis.filter((s) => /^\d{4}\/\d{4}$/.test(s)).sort();
        const wanted = input.safra?.trim();
        const targetSafra = (wanted && safrasDisponiveis.includes(wanted) ? wanted : null) ||
            annual[annual.length - 1] ||
            safrasDisponiveis[0];
        base.safra = targetSafra;
        // Include the non-annual categories alongside the chosen annual safra so
        // perennials and vegetables still contribute to the curve.
        const sentinels = zarcUtils_1.SAFRA_SENTINELS;
        const relevant = rows.filter((r) => r.safra === targetSafra || sentinels.includes(r.safra));
        base.cultura_nome = relevant[0]?.cultura_nome ?? rows[0]?.cultura_nome ?? null;
        // One curve per soil-texture × management combination (arenoso/médio/
        // argiloso × sequeiro/irrigado). Each combo's curve is the lowest
        // recommended risk per decêndio. Combos with no window are omitted.
        const SOLO_LABELS = { 1: 'Arenoso', 2: 'Médio', 3: 'Argiloso' };
        const combos = [];
        for (const solo of [1, 2, 3]) {
            const soloCodes = (0, zarcUtils_1.soloCodesFor)(solo);
            for (const manejo of ['sequeiro', 'irrigado']) {
                const subset = relevant.filter((r) => soloCodes.includes(r.solo_tipo) && r.manejo === manejo);
                if (subset.length === 0)
                    continue;
                const serie = Array.from({ length: 36 }, (_, i) => ({
                    decendio: i + 1,
                    decendio_label: (0, zarcUtils_1.decendioLabel)(i + 1),
                    risco_pct: null,
                }));
                let hasWindow = false;
                for (const r of subset) {
                    for (const d of this.asDecendioList(r.decendios)) {
                        const point = serie[d - 1];
                        if (!point)
                            continue;
                        point.risco_pct =
                            point.risco_pct == null ? r.risco_pct : Math.min(point.risco_pct, r.risco_pct);
                        hasWindow = true;
                    }
                }
                if (!hasWindow)
                    continue;
                combos.push({
                    solo_tipo: solo,
                    solo_label: SOLO_LABELS[solo],
                    manejo,
                    manejo_label: manejo === 'irrigado' ? 'Irrigado' : 'Sequeiro',
                    combo_key: `${solo}-${manejo}`,
                    serie,
                });
            }
        }
        if (combos.length === 0)
            return empty('no_data');
        return { ...base, combos, reason: 'ok' };
    }
    /**
     * Search distinct (zarc_crop_code, cultura_nome) pairs in the ZARC catalog
     * by case-insensitive substring on `cultura_nome`. Used by the
     * `RiscoZarcEspecie` view's culture picker so the dropdown reads the
     * ZARC data directly instead of going through the `especie` table —
     * every imported safra's cultures (including multi-variant ones like
     * "Banana Cavendish Implantação" / "Banana Prata Produção") are searchable
     * with zero `especie`-side sync. Sorted alphabetically by `cultura_nome`
     * so the dropdown order is deterministic across re-runs.
     */
    static async searchCulturas(query, limit = 30) {
        const q = (query ?? '').trim();
        if (q.length < 2)
            return [];
        // `distinct: ['zarc_crop_code']` makes Postgres collapse duplicates per
        // crop_code (one row per distinct culture, regardless of how many
        // município/solo/safra rows reference it). Order matches the distinct
        // key so Prisma can satisfy both in one scan.
        const rows = await prismaClient_1.prisma.zarcRecomendacao.findMany({
            where: { cultura_nome: { contains: q, mode: 'insensitive' } },
            distinct: ['zarc_crop_code'],
            select: { zarc_crop_code: true, cultura_nome: true },
            orderBy: { zarc_crop_code: 'asc' },
            take: 200,
        });
        // `cultura_nome` is nullable in the schema (legacy rows pre-dated the
        // snapshot column); a row without a human label has nothing to show
        // in the dropdown, so we drop it. Then re-sort by the visible label
        // — the distinct-on-slug order puts e.g. "banana-cevendish-producao"
        // out of phase with the actual `cultura_nome` ordering.
        return rows
            .filter((r) => r.cultura_nome !== null)
            .sort((a, b) => a.cultura_nome.localeCompare(b.cultura_nome, 'pt-BR'))
            .slice(0, limit);
    }
    /** Search the município reference table by (accent-tolerant) name. */
    static async searchMunicipios(query, limit = 20) {
        const q = (0, zarcUtils_1.normalizeName)(query ?? '');
        if (q.length < 2)
            return [];
        return prismaClient_1.prisma.municipio.findMany({
            where: { nome_normalizado: { contains: q } },
            orderBy: [{ nome: 'asc' }, { uf: 'asc' }],
            take: limit,
            select: { geocodigo: true, nome: true, uf: true },
        });
    }
    /**
     * Município por (nome, UF) — casa a cidade de um endereço do comprador ou
     * de um lookup por IP com a linha IBGE. null quando não há linha exata.
     */
    static async municipioPorNomeUf(nome, uf) {
        const n = (0, zarcUtils_1.normalizeName)(nome ?? '');
        const u = (uf ?? '').trim().toUpperCase();
        if (n.length < 2 || !/^[A-Z]{2}$/.test(u))
            return null;
        return prismaClient_1.prisma.municipio.findFirst({
            where: { nome_normalizado: n, uf: u },
            select: { geocodigo: true, nome: true, uf: true },
        });
    }
    /**
     * Reverse-geocode a device coordinate to its IBGE município. Public seam
     * over `resolveMunicipio` for callers outside ZARC — the marketplace pins
     * the buyer's location this way (`GET /auth/geo/municipio`) to decide
     * whether entrega local / retirada no local reach them.
     *
     * Returns null when the coordinate cannot be resolved (no
     * LOCATIONIQ_API_KEY, geocode miss, or a place with no `municipio` row);
     * the caller falls back to the manual município picker.
     */
    static async municipioDeCoordenada(lat, lon) {
        const ref = await this.resolveMunicipio(lat, lon);
        if (!ref)
            return null;
        return { geocodigo: ref.municipio_ibge, nome: ref.municipio_nome ?? '', uf: ref.uf };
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
     * `municipio_lookup_cache`. On a miss the coordinate is reverse-geocoded
     * (LocationIQ) and the place name matched against the `municipio` reference
     * table. Returns null when the coordinate cannot be resolved.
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
        const geo = await this.reverseGeocode(lat, lon);
        if (!geo)
            return null;
        const municipio = await prismaClient_1.prisma.municipio.findFirst({
            where: { nome_normalizado: geo.nomeNorm, uf: geo.uf },
        });
        if (!municipio) {
            console.warn(`ZarcService: geocoded "${geo.nome}/${geo.uf}" has no municipio reference row`);
            return null;
        }
        await prismaClient_1.prisma.municipioLookupCache.upsert({
            where: { lat_rounded_lon_rounded: { lat_rounded, lon_rounded } },
            create: {
                lat_rounded,
                lon_rounded,
                municipio_ibge: municipio.geocodigo,
                municipio_nome: municipio.nome,
                uf: municipio.uf,
            },
            update: {
                municipio_ibge: municipio.geocodigo,
                municipio_nome: municipio.nome,
                uf: municipio.uf,
                looked_up_at: new Date(),
            },
        });
        return { municipio_ibge: municipio.geocodigo, municipio_nome: municipio.nome, uf: municipio.uf };
    }
    /**
     * LocationIQ reverse-geocoding seam. Delegated to LocationIQ when
     * LOCATIONIQ_API_KEY is set (host overridable via LOCATIONIQ_API_URL);
     * otherwise reverse geocoding is skipped and assessments degrade to
     * `reason: 'no_municipio'`. Returns the município name + UF — the IBGE code
     * is resolved separately against the `municipio` table.
     */
    static async reverseGeocode(lat, lon) {
        const key = process.env.LOCATIONIQ_API_KEY;
        if (!key)
            return null;
        const base = process.env.LOCATIONIQ_API_URL || DEFAULT_LOCATIONIQ_URL;
        try {
            const url = `${base}?key=${encodeURIComponent(key)}` +
                `&lat=${lat}&lon=${lon}&format=json&accept-language=pt-BR`;
            const res = await fetch(url);
            if (!res.ok) {
                console.error(`ZarcService: LocationIQ reverse geocode failed (${res.status})`);
                return null;
            }
            const data = (await res.json());
            const a = data.address;
            if (!a)
                return null;
            // Brazilian município lands in different OSM keys depending on size.
            const nome = a.city || a.town || a.municipality || a.village || a.county;
            const uf = (0, zarcUtils_1.toUf)(a.state || a.state_code);
            if (!nome || !uf)
                return null;
            return { nome, nomeNorm: (0, zarcUtils_1.normalizeName)(nome), uf };
        }
        catch (err) {
            console.error('ZarcService: LocationIQ reverse geocode error', err);
            return null;
        }
    }
}
exports.ZarcService = ZarcService;
//# sourceMappingURL=zarcService.js.map