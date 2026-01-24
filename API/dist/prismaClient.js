"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = void 0;
// Prisma database service
const client_1 = require("@prisma/client");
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
// Create a single instance of PrismaClient to use throughout the application
exports.prisma = effectiveDatabaseUrl
    ? new client_1.PrismaClient({
        log: ['query', 'info', 'warn', 'error'],
        datasources: { db: { url: effectiveDatabaseUrl } }, // Type workaround for Prisma 7
    })
    : new client_1.PrismaClient({
        log: ['query', 'info', 'warn', 'error'],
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