"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestContext = void 0;
exports.recordTouchedTable = recordTouchedTable;
const async_hooks_1 = require("async_hooks");
/**
 * One AsyncLocalStorage instance shared across the whole process.
 * Each request gets its own RequestContext store set by the activityLogger middleware.
 */
exports.requestContext = new async_hooks_1.AsyncLocalStorage();
/** Convenience: add a touched-table entry to the current request context, if one exists. */
function recordTouchedTable(entry) {
    const ctx = exports.requestContext.getStore();
    if (ctx) {
        ctx.touchedTables.push(entry);
    }
}
//# sourceMappingURL=requestContext.js.map