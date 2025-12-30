/**
 * JSON Serialization Utilities
 * Handles BigInt and other non-JSON-serializable types
 */

/**
 * Converts BigInt values to strings for JSON serialization
 * @param obj - Object to serialize
 * @returns Object with BigInt values converted to strings
 */
export function serializeForJson<T>(obj: T): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === 'bigint') {
    return obj.toString();
  }

  if (Array.isArray(obj)) {
    return obj.map(item => serializeForJson(item));
  }

  if (typeof obj === 'object') {
    const serialized: any = {};
    for (const [key, value] of Object.entries(obj)) {
      serialized[key] = serializeForJson(value);
    }
    return serialized;
  }

  return obj;
}

/**
 * Custom JSON.stringify replacer for BigInt values
 */
export function bigIntReplacer(_key: string, value: any): any {
  return typeof value === 'bigint' ? value.toString() : value;
}
