import { AsyncLocalStorage } from 'async_hooks';

export interface TouchedTable {
  /** Prisma model name mapped to the SQL table name, e.g. "usuario_password" */
  tableName: string;
  /** The id of the affected row, when available */
  rowId: string | null;
  /** Prisma operation that touched the table, e.g. "create", "update", "findMany" */
  operation: string;
}

export interface RequestContext {
  touchedTables: TouchedTable[];
}

/**
 * One AsyncLocalStorage instance shared across the whole process.
 * Each request gets its own RequestContext store set by the activityLogger middleware.
 */
export const requestContext = new AsyncLocalStorage<RequestContext>();

/** Convenience: add a touched-table entry to the current request context, if one exists. */
export function recordTouchedTable(entry: TouchedTable): void {
  const ctx = requestContext.getStore();
  if (ctx) {
    ctx.touchedTables.push(entry);
  }
}
