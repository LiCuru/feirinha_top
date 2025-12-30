"use strict";
/**
 * JSON Serialization Utilities
 * Handles BigInt and other non-JSON-serializable types
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.serializeForJson = serializeForJson;
exports.bigIntReplacer = bigIntReplacer;
/**
 * Converts BigInt values to strings for JSON serialization
 * @param obj - Object to serialize
 * @returns Object with BigInt values converted to strings
 */
function serializeForJson(obj) {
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
        const serialized = {};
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
function bigIntReplacer(_key, value) {
    return typeof value === 'bigint' ? value.toString() : value;
}
//# sourceMappingURL=jsonSerializer.js.map