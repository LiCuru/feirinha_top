"use strict";
/**
 * Shared ZARC helpers — decêndio math, crop/município name normalisation, and
 * the ZARC soil-code scheme. Used by both ZarcService and the open-data importer.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.STATE_NAME_TO_UF = exports.SOLO_TIPO_CODES = exports.SAFRA_SENTINELS = void 0;
exports.decendioOf = decendioOf;
exports.decendioLabel = decendioLabel;
exports.deriveSafra = deriveSafra;
exports.slugifyCrop = slugifyCrop;
exports.normalizeName = normalizeName;
exports.soloCodesFor = soloCodesFor;
exports.toUf = toUf;
/**
 * Map a date to its ZARC decêndio — the year split into 36 ~10-day periods,
 * 3 per month (days 1–10, 11–20, 21–end). UTC-based to stay timezone-stable.
 */
function decendioOf(date) {
    const month = date.getUTCMonth(); // 0..11
    const day = date.getUTCDate(); // 1..31
    const sub = Math.min(Math.floor((day - 1) / 10), 2); // 0,1,2
    return month * 3 + sub + 1; // 1..36
}
/** Human label for a decêndio, e.g. 14 -> "2º decêndio de maio". */
const MESES = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
function decendioLabel(decendio) {
    if (decendio < 1 || decendio > 36)
        return `decêndio ${decendio}`;
    const mes = Math.floor((decendio - 1) / 3);
    const ordinal = ((decendio - 1) % 3) + 1;
    return `${ordinal}º decêndio de ${MESES[mes]}`;
}
/**
 * Derive the Brazilian safra label for a date. The crop year is conventionally
 * written "YYYY/YYYY+1" and is taken to start in July, so a date in the first
 * half of the year belongs to the previous year's safra.
 */
function deriveSafra(date) {
    const y = date.getUTCFullYear();
    return date.getUTCMonth() >= 6 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
}
/**
 * Safra labels for crops not bound to an annual crop-year — the categories the
 * Perene/Olerícola/Sem Safra open-data file carries instead of a "YYYY/YYYY".
 * Lookups always include these alongside the date-derived annual safra, so
 * perennials and vegetables surface for any date.
 */
exports.SAFRA_SENTINELS = ['perene', 'olericola', 'sem-safra'];
/** Strip diacritics and the ordinal indicators (ª º) from a string. */
function stripAccents(s) {
    return s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ª/g, 'a')
        .replace(/º/g, 'o');
}
/**
 * Slugify a ZARC crop name into a stable code, e.g.
 *   "Milho 1ª Safra" -> "milho-1a-safra", "Algodão Herbáceo" -> "algodao-herbaceo".
 * This slug is what `especie.zarc_crop_code` should be set to.
 */
function slugifyCrop(name) {
    return stripAccents(name.trim().toLowerCase())
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}
/**
 * Normalise a município name for tolerant matching — lowercased, accent-free,
 * punctuation collapsed to single spaces. Both the seeded `municipio.nome` and
 * the geocoder's output are run through this before comparison.
 */
function normalizeName(name) {
    return stripAccents(name.trim().toLowerCase())
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}
/**
 * ZARC textural soil class (1=arenoso, 2=médio, 3=argiloso — the values stored
 * in `solo.zarc_solo_tipo`) expanded to the raw `Cod_Solo` codes the open-data
 * file uses. ZARC applies a 3-class scheme to some crops (milho, arroz, algodão)
 * and a finer 6-class scheme (11..16) to others (soja, feijão, trigo); a soil's
 * textural class maps onto both. The 11..16 split into thirds is approximate.
 */
exports.SOLO_TIPO_CODES = {
    1: [1, 11, 12], // arenoso  / textura leve
    2: [2, 13, 14], // médio    / textura média
    3: [3, 15, 16], // argiloso / textura pesada
};
/** All raw Cod_Solo values a textural class can match. Empty for unknown class. */
function soloCodesFor(texturalClass) {
    return texturalClass != null ? exports.SOLO_TIPO_CODES[texturalClass] ?? [] : [];
}
/** Full Brazilian state name (normalised) -> 2-letter UF code. */
exports.STATE_NAME_TO_UF = {
    'acre': 'AC', 'alagoas': 'AL', 'amapa': 'AP', 'amazonas': 'AM',
    'bahia': 'BA', 'ceara': 'CE', 'distrito federal': 'DF',
    'espirito santo': 'ES', 'goias': 'GO', 'maranhao': 'MA',
    'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG',
    'para': 'PA', 'paraiba': 'PB', 'parana': 'PR', 'pernambuco': 'PE',
    'piaui': 'PI', 'rio de janeiro': 'RJ', 'rio grande do norte': 'RN',
    'rio grande do sul': 'RS', 'rondonia': 'RO', 'roraima': 'RR',
    'santa catarina': 'SC', 'sao paulo': 'SP', 'sergipe': 'SE',
    'tocantins': 'TO',
};
/** Resolve a geocoder state field (full name or 2-letter code) to a UF code. */
function toUf(state) {
    if (!state)
        return null;
    const trimmed = state.trim();
    if (/^[A-Za-z]{2}$/.test(trimmed))
        return trimmed.toUpperCase();
    return exports.STATE_NAME_TO_UF[normalizeName(trimmed)] ?? null;
}
//# sourceMappingURL=zarcUtils.js.map