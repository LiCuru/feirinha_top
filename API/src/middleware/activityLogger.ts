import { Request, Response, NextFunction } from 'express';
import ActivityLogService from '../services/activityLogService';

/**
 * Activity Logger Middleware
 * Automatically logs HTTP requests to the user_activity_log table
 * Attaches to requests that have authenticated users
 */

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    nome: string;
    email: string;
    role?: string;
  };
  sessionDetailId?: string;
}

/**
 * Middleware to log user activities
 * Should be placed after authentication middleware
 */
export const activityLogger = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  // Skip logging if no authenticated user
  if (!req.user) {
    return next();
  }

  // Capture the original end function
  const originalEnd = res.end;
  let responseBody: any;

  // Override res.json to capture response data
  const originalJson = res.json;
  res.json = function (body: any) {
    responseBody = body;
    return originalJson.call(this, body);
  };

  // Override res.end to log after response is sent
  res.end = function (chunk?: any, encoding?: any, callback?: any): Response {
    // Call the original end function
    const result = originalEnd.call(this, chunk, encoding, callback) as Response;

    // Log the activity asynchronously (don't block the response)
    setImmediate(() => {
      try {
        const actionType = determineActionType(req.method, req.path, res.statusCode);
        const resourceInfo = extractResourceInfo(req.path, req.method);

        ActivityLogService.logActivity({
          sessaoDetailId: req.sessionDetailId ? BigInt(req.sessionDetailId) : null,
          usuarioId: req.user!.id,
          actionType,
          resourceType: resourceInfo.resourceType || undefined,
          resourceId: resourceInfo.resourceId,
          description: generateDescription(req.method, req.path, res.statusCode, responseBody),
          urlPath: req.path,
          httpMethod: req.method,
          statusCode: res.statusCode
        }).catch((error) => {
          console.error('[ActivityLogger] Failed to log activity:', error);
        });
      } catch (error) {
        console.error('[ActivityLogger] Error in activity logging:', error);
      }
    });

    return result;
  };

  next();
};

/**
 * Determine the action type based on HTTP method, path, and status code
 */
function determineActionType(method: string, path: string, statusCode: number): string {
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
function extractResourceInfo(path: string, method: string): {
  resourceType: string | null;
  resourceId: number | null;
} {
  // Remove query parameters and leading/trailing slashes
  const cleanPath = path.split('?')[0].replace(/^\/|\/$/g, '');
  const segments = cleanPath.split('/');

  // Common resource patterns: /api/posts/123, /posts/123, /usuarios/456
  const resourcePatterns = [
    'post', 'posts',
    'usuario', 'usuarios', 'users',
    'imagem', 'imagens', 'images',
    'tag', 'tags',
    'comentario', 'comentarios', 'comments',
    'grupo', 'grupos', 'groups',
    'cooperativa', 'cooperativas'
  ];

  let resourceType: string | null = null;
  let resourceId: number | null = null;

  // Iterate through segments to find resource type and ID
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i].toLowerCase();
    
    if (resourcePatterns.some(pattern => segment.includes(pattern))) {
      resourceType = segment;
      
      // Check if next segment is a numeric ID
      if (i + 1 < segments.length) {
        const potentialId = parseInt(segments[i + 1]);
        if (!isNaN(potentialId)) {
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
function generateDescription(
  method: string,
  path: string,
  statusCode: number,
  responseBody?: any
): string {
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
    } else {
      return `User ${action} ${resourceInfo.resourceType} collection`;
    }
  }

  return `${method} ${path}`;
}

/**
 * Selective activity logger - only logs specific endpoints
 * Use this for high-traffic applications to reduce database load
 */
export const selectiveActivityLogger = (
  endpointsToLog: string[] | RegExp[]
) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    // Check if current path should be logged
    const shouldLog = endpointsToLog.some(pattern => {
      if (pattern instanceof RegExp) {
        return pattern.test(req.path);
      }
      return req.path.includes(pattern);
    });

    if (shouldLog) {
      return activityLogger(req, res, next);
    }

    next();
  };
};

/**
 * Manual activity logger for specific business logic events
 * Use this in controllers for important actions that need custom descriptions
 */
export async function logBusinessActivity(
  usuarioId: number,
  actionType: string,
  resourceType: string,
  resourceId?: string,
  description?: string,
  sessaoDetailId?: string
) {
  try {
    await ActivityLogService.logActivity({
      sessaoDetailId: sessaoDetailId ? BigInt(sessaoDetailId) : null,
      usuarioId,
      actionType,
      resourceType,
      resourceId: resourceId ? parseInt(resourceId) : null,
      description: description || `${actionType} on ${resourceType}`,
      urlPath: undefined,
      httpMethod: undefined,
      statusCode: null
    });
  } catch (error) {
    console.error('[logBusinessActivity] Failed to log business activity:', error);
  }
}

export default activityLogger;
