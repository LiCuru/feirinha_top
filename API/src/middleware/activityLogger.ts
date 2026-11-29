import { Response, NextFunction } from 'express';
import ActivityLogService from '../services/security/activityLogService';
import { AuthenticatedRequest } from './sessionAuth';
import { requestContext } from '../requestContext';
import { getClientIP, getClientPort } from '../utils/getClientIP';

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
export const initRequestContext = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  requestContext.run({ touchedTables: [] }, next);
};

/**
 * Log authenticated requests after the response has been sent.
 * Must be registered AFTER `authenticateSession`.
 */
export const activityLogger = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const originalEnd = res.end;

  res.end = function (chunk?: any, encoding?: any, callback?: any): Response {
    const result = originalEnd.call(this, chunk, encoding, callback) as Response;

    // Defer the check: req.user is populated by authenticateSession inside the
    // route handler chain, which runs before res.end is called.
    if (req.user) {
      setImmediate(() => {
        try {
          const ctx = requestContext.getStore();
          const touchedTables = ctx?.touchedTables ?? [];

          ActivityLogService.logActivity({
            sessaoDetailId:  (req as any).sessionDetailId || null,
            // Sessão que fez a requisição: authenticateSession põe em req.sessionId.
            // (sessionDetailId acima nunca foi preenchido por ninguém — ficou por
            // compatibilidade; o filtro por sessão do painel usa sessao_id.)
            sessaoId:        req.sessionId || null,
            usuarioId:       req.user!.id,
            deviceDetailId:  (req as any).deviceDetailId  || null,
            ipAddress:       getClientIP(req) || null,
            portaOrigem:     getClientPort(req),
            httpMethod:      req.method,
            endpoint:        req.path,
            statusCode:      res.statusCode,
            touchedTables,
          }).catch((error) => {
            console.error('[ActivityLogger] Failed to log activity:', error);
          });
        } catch (error) {
          console.error('[ActivityLogger] Error in activity logging:', error);
        }
      });
    }

    return result;
  };

  next();
};

/**
 * Stand-alone helper used by the login controller (which runs unauthenticated
 * but still has the user id available after a successful credential check).
 */
export const logAuthenticatedAction = async (
  usuarioId: string,
  req: AuthenticatedRequest,
  statusCode: number,
  opts: { deviceDetailId?: string | null; sessaoId?: string | null } = {},
): Promise<void> => {
  try {
    const ctx = requestContext.getStore();
    const touchedTables = ctx?.touchedTables ?? [];

    await ActivityLogService.logActivity({
      usuarioId,
      // O login cria a sessão: quem chama passa o id dela (2026-11-28).
      sessaoId:       opts.sessaoId ?? req.sessionId ?? null,
      deviceDetailId: opts.deviceDetailId ?? (req as any).deviceDetailId ?? null,
      ipAddress:      getClientIP(req) || null,
      portaOrigem:    getClientPort(req),
      httpMethod:     req.method,
      endpoint:       req.path,
      statusCode,
      touchedTables,
    });
  } catch { /* non-fatal */ }
};
