import { ValidationError } from '../../middleware/errorHandler';

export interface Coords {
    latitude: number;
    longitude: number;
}

/**
 * Parse and range-check a latitude/longitude pair. Accepts numbers or numeric
 * strings (form input often arrives as strings). Throws ValidationError on any
 * non-finite or out-of-range value.
 */
export function parseCoords(latitude: unknown, longitude: unknown): Coords {
    const lat = typeof latitude === 'string' ? Number(latitude) : latitude;
    const lon = typeof longitude === 'string' ? Number(longitude) : longitude;
    if (
        typeof lat !== 'number' || !Number.isFinite(lat) ||
        typeof lon !== 'number' || !Number.isFinite(lon)
    ) {
        throw new ValidationError('Coordenadas inválidas');
    }
    if (lat < -90 || lat > 90) {
        throw new ValidationError('Latitude fora do intervalo (-90 a 90)');
    }
    if (lon < -180 || lon > 180) {
        throw new ValidationError('Longitude fora do intervalo (-180 a 180)');
    }
    return { latitude: lat, longitude: lon };
}

/**
 * Round a coordinate to `decimals` places — the snapping that turns a precise
 * coordinate into a lookup-cache grid cell. Negative zero is normalised to 0 so
 * cache keys compare cleanly.
 */
export function roundCoord(value: number, decimals: number): number {
    const factor = 10 ** decimals;
    const rounded = Math.round(value * factor) / factor;
    return rounded === 0 ? 0 : rounded;
}
