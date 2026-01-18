"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectiveActivityLogger = exports.activityLogger = void 0;
exports.logBusinessActivity = logBusinessActivity;
const activityLogService_1 = __importDefault(require("../services/activityLogService"));
/**
 * Activity Logger Middleware
 * Automatically logs HTTP requests to the user_activity_log table
 * Attaches to requests that have authenticated users
 */
/**
 * Middleware to log user activities
 * Should be placed after authentication middleware
 */
const activityLogger = (req, res, next) => {
    // Skip logging if no authenticated user
    if (!req.user) {
        return next();
    }
    // Capture the original end function
    const originalEnd = res.end;
    let responseBody;
    // Override res.json to capture response data
    const originalJson = res.json;
    res.json = function (body) {
        responseBody = body;
        return originalJson.call(this, body);
    };
    // Override res.end to log after response is sent
    res.end = function (chunk, encoding, callback) {
        // Call the original end function
        const result = originalEnd.call(this, chunk, encoding, callback);
        // Log the activity asynchronously (don't block the response)
        setImmediate(() => {
            try {
                const actionType = determineActionType(req.method, req.path, res.statusCode);
                const resourceInfo = extractResourceInfo(req.path, req.method);
                activityLogService_1.default.logActivity({
                    sessaoDetailId: req.sessionDetailId || null,
                    usuarioId: req.user.id,
                    actionType,
                    resourceType: resourceInfo.resourceType || undefined,
                    resourceId: resourceInfo.resourceId || undefined,
                    description: generateDescription(req.method, req.path, res.statusCode, responseBody),
                    urlPath: req.path,
                    httpMethod: req.method,
                    statusCode: res.statusCode
                }).catch((error) => {
                    console.error('[ActivityLogger] Failed to log activity:', error);
                });
            }
            catch (error) {
                console.error('[ActivityLogger] Error in activity logging:', error);
            }
        });
        return result;
    };
    next();
};
exports.activityLogger = activityLogger;
/**
 * Determine the action type based on HTTP method, path, and status code
 */
function determineActionType(method, path, statusCode) {
    // Handle errors
    if (statusCode >= 400 && statusCode < 500) {
        return 'CLIENT_ERROR';
    }
    if (statusCode >= 500) {
        return 'SERVER_ERROR';
    }
    // Handle specific endpoints
    if (path.includes('/login')) {
        return statusCode === 200 ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED';
    }
    if (path.includes('/logout')) {
        return 'LOGOUT';
    }
    if (path.includes('/register') || path.includes('/signup')) {
        return 'REGISTER';
    }
    // Map HTTP methods to action types
    switch (method) {
        case 'GET':
            return 'VIEW';
        case 'POST':
            return 'CREATE';
        case 'PUT':
        case 'PATCH':
            return 'UPDATE';
        case 'DELETE':
            return 'DELETE';
        default:
            return method;
    }
}
/**
 * Extract resource type and ID from the path
 */
function extractResourceInfo(path, method) {
    // Remove query parameters and leading/trailing slashes
    const cleanPath = path.split('?')[0].replace(/^\/|\/$/g, '');
    const segments = cleanPath.split('/');
    // Common resource patterns: /api/posts/uuid, /posts/uuid, /usuarios/uuid
    const resourcePatterns = [
        'post', 'posts',
        'usuario', 'usuarios', 'users',
        'imagem', 'imagens', 'images',
        'tag', 'tags',
        'comentario', 'comentarios', 'comments',
        'grupo', 'grupos', 'groups',
        'cooperativa', 'cooperativas'
    ];
    let resourceType = null;
    let resourceId = null;
    // Iterate through segments to find resource type and ID
    for (let i = 0; i < segments.length; i++) {
        const segment = segments[i].toLowerCase();
        if (resourcePatterns.some(pattern => segment.includes(pattern))) {
            resourceType = segment;
            // Check if next segment is a UUID (36 chars with dashes)
            if (i + 1 < segments.length) {
                const potentialId = segments[i + 1];
                // UUID format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
                if (potentialId.length === 36 && potentialId.includes('-')) {
                    resourceId = potentialId;
                }
            }
            break;
        }
    }
    return { resourceType, resourceId };
}
/**
 * Generate a human-readable description of the activity
 */
function generateDescription(method, path, statusCode, responseBody) {
    const resourceInfo = extractResourceInfo(path, method);
    if (statusCode >= 400) {
        const errorMessage = responseBody?.message || responseBody?.error || 'Unknown error';
        return `${method} ${path} failed with status ${statusCode}: ${errorMessage}`;
    }
    if (resourceInfo.resourceType) {
        const action = method === 'GET' ? 'viewed' :
            method === 'POST' ? 'created' :
                method === 'PUT' || method === 'PATCH' ? 'updated' :
                    method === 'DELETE' ? 'deleted' : 'accessed';
        if (resourceInfo.resourceId) {
            return `User ${action} ${resourceInfo.resourceType} #${resourceInfo.resourceId}`;
        }
        else {
            return `User ${action} ${resourceInfo.resourceType} collection`;
        }
    }
    return `${method} ${path}`;
}
/**
 * Selective activity logger - only logs specific endpoints
 * Use this for high-traffic applications to reduce database load
 */
const selectiveActivityLogger = (endpointsToLog) => {
    return (req, res, next) => {
        // Check if current path should be logged
        const shouldLog = endpointsToLog.some(pattern => {
            if (pattern instanceof RegExp) {
                return pattern.test(req.path);
            }
            return req.path.includes(pattern);
        });
        if (shouldLog) {
            return (0, exports.activityLogger)(req, res, next);
        }
        next();
    };
};
exports.selectiveActivityLogger = selectiveActivityLogger;
/**
 * Manual activity logger for specific business logic events
 * Use this in controllers for important actions that need custom descriptions
 */
async function logBusinessActivity(usuarioId, actionType, resourceType, resourceId, description, sessaoDetailId) {
    try {
        await activityLogService_1.default.logActivity({
            sessaoDetailId: sessaoDetailId || null,
            usuarioId,
            actionType,
            resourceType,
            resourceId: resourceId || null,
            description: description || `${actionType} on ${resourceType}`,
            urlPath: undefined,
            httpMethod: undefined,
            statusCode: null
        });
    }
    catch (error) {
        console.error('[logBusinessActivity] Failed to log business activity:', error);
    }
}
exports.default = exports.activityLogger;
//# sourceMappingURL=activityLogger.js.map