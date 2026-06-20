"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = void 0;
// Prisma database service
const client_1 = require("@prisma/client");
const requestContext_1 = require("./requestContext");
// In test environment, Jest sets NODE_ENV = 'test'. We also detect JEST_WORKER_ID.
// When running tests outside the Docker network, a DATABASE_URL that still points to
// the docker service hostname (e.g. database:5432) will fail. We defensively rewrite
// that host to localhost so the tests can reach the mapped port.
let effectiveDatabaseUrl = process.env.DATABASE_URL;
const isTestEnv = process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;
// Detect if running in Docker: explicit flag or cgroup check
let runningInDocker = process.env.RUNNING_IN_DOCKER === 'true';
try {
    // On many systems, /proc/1/cgroup contains 'docker' when in a container
    // We avoid fs import overhead by using process.env first; this is a fallback
    // @ts-ignore
    const fs = require('fs');
    if (!runningInDocker && fs.existsSync('/proc/1/cgroup')) {
        const cgroup = fs.readFileSync('/proc/1/cgroup', 'utf8');
        if (cgroup && /docker|containerd|kubepods/i.test(cgroup)) {
            runningInDocker = true;
        }
    }
}
catch {
    // ignore detection errors
}
// Only rewrite when NOT running in Docker (host-based tests). Inside Docker, database:5432 is correct.
if (isTestEnv && !runningInDocker && effectiveDatabaseUrl && /database:5432/.test(effectiveDatabaseUrl)) {
    const rewritten = effectiveDatabaseUrl.replace('database:5432', 'localhost:5432');
    // eslint-disable-next-line no-console
    console.warn('[prismaClient] Rewriting DATABASE_URL for tests:', effectiveDatabaseUrl, '->', rewritten);
    effectiveDatabaseUrl = rewritten;
}
// Prisma model name → SQL table name (snake_case) map.
// Models that belong to the audit/logging infrastructure are excluded to avoid
// infinite recursion (logging a log write would loop forever).
const EXCLUDED_MODELS = new Set([
    'UserActivityLog',
    'TabelaModificada',
    'Tabela',
]);
// Convert Prisma PascalCase model name to snake_case SQL table name.
function modelToTableName(model) {
    return model
        .replace(/([A-Z])/g, (m, p, o) => (o === 0 ? '' : '_') + m.toLowerCase())
        .replace(/^_/, '');
}
// Only write operations are meaningful for audit purposes. Reads are skipped.
const WRITE_OPERATIONS = new Set([
    'create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany',
]);
function extractId(args, result) {
    try {
        // update / delete: id is in where
        if (typeof args?.where?.id === 'string')
            return args.where.id;
        // create with explicit id in data
        if (typeof args?.data?.id === 'string')
            return args.data.id;
        // create / upsert: DB generated id is in result
        if (result && typeof result.id === 'string')
            return result.id;
    }
    catch { /* ignore */ }
    return null;
}
// Cache the underlying PrismaClient on globalThis outside production. Jest
// gives each test file its own module registry, so a plain top-level
// `new PrismaClient()` produces ONE pool per test file (~58 in this repo) and
// exhausts Postgres' default `max_connections=100` partway through the suite
// — the failure surfaces as `PrismaClientInitializationError: Too many
// database connections opened` in whichever suite happens to run after the
// limit is hit. Stashing the client on globalThis bypasses the per-file
// isolation and keeps a single pool for the whole run. In production
// (`NODE_ENV=production`) this branch is skipped so the runtime behaviour is
// unchanged from the original.
const globalForPrisma = globalThis;
// Interactive-transaction defaults. Prisma's stock 5s `timeout` (and 2s
// `maxWait` to acquire a connection) is fine for a low-latency local/prod DB but
// trips against a high-latency remote (e.g. seeding a managed DigitalOcean DB
// over SSL), where a handful of round-trips can exceed 5s. These are CEILINGS,
// not fixed delays — fast transactions still commit in milliseconds — so a
// generous budget is safe everywhere. Overridable via env for tuning.
const txTimeout = Number(process.env.PRISMA_TX_TIMEOUT_MS) || 120000;
const txMaxWait = Number(process.env.PRISMA_TX_MAX_WAIT_MS) || 15000;
const transactionOptions = { timeout: txTimeout, maxWait: txMaxWait };
const baseClient = globalForPrisma.__basePrismaClient ??
    (effectiveDatabaseUrl
        ? new client_1.PrismaClient({
            log: ['warn', 'error'],
            datasources: { db: { url: effectiveDatabaseUrl } },
            transactionOptions,
        })
        : new client_1.PrismaClient({ log: ['warn', 'error'], transactionOptions }));
if (process.env.NODE_ENV !== 'production') {
    globalForPrisma.__basePrismaClient = baseClient;
}
// Extend with a query middleware that records every write operation into the
// per-request AsyncLocalStorage context so the activityLogger can persist them.
exports.prisma = baseClient.$extends({
    query: {
        $allModels: {
            async $allOperations({ model, operation, args, query }) {
                const result = await query(args);
                if (model && !EXCLUDED_MODELS.has(model) && WRITE_OPERATIONS.has(operation)) {
                    (0, requestContext_1.recordTouchedTable)({
                        tableName: modelToTableName(model),
                        rowId: extractId(args, result),
                        operation,
                    });
                }
                return result;
            },
        },
    },
});
// Handle graceful shutdown
process.on('beforeExit', async () => {
    await exports.prisma.$disconnect();
});
process.on('SIGINT', async () => {
    await exports.prisma.$disconnect();
    process.exit(0);
});
process.on('SIGTERM', async () => {
    await exports.prisma.$disconnect();
    process.exit(0);
});
//# sourceMappingURL=prismaClient.js.map