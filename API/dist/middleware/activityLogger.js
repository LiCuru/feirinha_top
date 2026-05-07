"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logAuthenticatedAction = exports.activityLogger = exports.initRequestContext = void 0;
const activityLogService_1 = __importDefault(require("../services/security/activityLogService"));
const requestContext_1 = require("../requestContext");
const getClientIP_1 = require("../utils/getClientIP");
/**
 * Activity Logger Middleware
 *
 * Two responsibilities:
 *  1. Start a per-request AsyncLocalStorage context so the Prisma extension
 *     can record which tables were touched during the request.
 *  2. After the response is sent, persist a `user_activity_log` row (with
 *     the auto-detected `tabela_modificada` links) for authenticated requests.
 */
/**
 * Initialise the request context for every incoming request — authenticated
 * or not.  Must be registered BEFORE `authenticateSession` so the Prisma
 * extension can record DB calls made during authentication too.
 */
const initRequestContext = (req, res, next) => {
    requestContext_1.requestContext.run({ touchedTables: [] }, next);
};
exports.initRequestContext = initRequestContext;
/**
 * Log authenticated requests after the response has been sent.
 * Must be registered AFTER `authenticateSession`.
 */
const activityLogger = (req, res, next) => {
    const originalEnd = res.end;
    res.end = function (chunk, encoding, callback) {
        const result = originalEnd.call(this, chunk, encoding, callback);
        // Defer the check: req.user is populated by authenticateSession inside the
        // route handler chain, which runs before res.end is called.
        if (req.user) {
            setImmediate(() => {
                try {
                    const ctx = requestContext_1.requestContext.getStore();
                    const touchedTables = ctx?.touchedTables ?? [];
                    activityLogService_1.default.logActivity({
                        sessaoDetailId: req.sessionDetailId || null,
                        usuarioId: req.user.id,
                        deviceDetailId: req.deviceDetailId || null,
                        ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
                        httpMethod: req.method,
                        endpoint: req.path,
                        statusCode: res.statusCode,
                        touchedTables,
                    }).catch((error) => {
                        console.error('[ActivityLogger] Failed to log activity:', error);
                    });
                }
                catch (error) {
                    console.error('[ActivityLogger] Error in activity logging:', error);
                }
            });
        }
        return result;
    };
    next();
};
exports.activityLogger = activityLogger;
/**
 * Stand-alone helper used by the login controller (which runs unauthenticated
 * but still has the user id available after a successful credential check).
 */
const logAuthenticatedAction = async (usuarioId, req, statusCode, opts = {}) => {
    try {
        const ctx = requestContext_1.requestContext.getStore();
        const touchedTables = ctx?.touchedTables ?? [];
        await activityLogService_1.default.logActivity({
            usuarioId,
            deviceDetailId: opts.deviceDetailId ?? req.deviceDetailId ?? null,
            ipAddress: (0, getClientIP_1.getClientIP)(req) || null,
            httpMethod: req.method,
            endpoint: req.path,
            statusCode,
            touchedTables,
        });
    }
    catch { /* non-fatal */ }
};
exports.logAuthenticatedAction = logAuthenticatedAction;
//# sourceMappingURL=activityLogger.js.map