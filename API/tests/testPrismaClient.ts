// Test-specific Prisma client configuration
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';

// Detect if running inside Docker to decide which env to load/use
let runningInDocker = process.env.RUNNING_IN_DOCKER === 'true';
try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require('fs');
    if (!runningInDocker && fs.existsSync('/proc/1/cgroup')) {
        const cgroup = fs.readFileSync('/proc/1/cgroup', 'utf8');
        if (cgroup && /docker|containerd|kubepods/i.test(cgroup)) {
            runningInDocker = true;
        }
    }
} catch { /* ignore */ }

// Load test environment variables only when NOT running inside Docker.
// Outside Docker we want localhost; inside Docker we rely on compose env (database:5432).
if (!runningInDocker) {
    // Load test environment variables first. Use override to replace any values
    // that may have been set by application modules (e.g., controllers that load .env).
    // This ensures tests always target the host-accessible database (localhost)
    // instead of the in-docker service hostname (database).
    config({ path: '.env.test', override: true });
}

// Allow overriding the database for different environments (e.g., inside Docker)
if (process.env.TEST_DATABASE_URL) {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

// Normalize DATABASE_URL depending on environment
if (!runningInDocker && process.env.DATABASE_URL?.includes('database:5432')) {
    // Provide a clear warning if override failed for any reason.
    // eslint-disable-next-line no-console
    console.warn('[testPrismaClient] Warning: DATABASE_URL still points to docker host.');
} else {
    // eslint-disable-next-line no-console
    console.log('[testPrismaClient] Using test DATABASE_URL:', process.env.DATABASE_URL);
}

// Create the test-specific Prisma client — but cache it on globalThis.
// Jest sandboxes each test file with its own module registry, so a plain
// top-level `new PrismaClient()` produces one fresh pool per test file. With
// ~58 suites in this repo that exhausts Postgres' default max_connections=100
// partway through the run and surfaces as `PrismaClientInitializationError:
// Too many database connections opened` in whichever suite happens to hit the
// limit first. globalThis is shared across module-registry sandboxes, so the
// stash returns the same instance for every suite.
// (Note: Prisma 7 reads DATABASE_URL directly; no datasources config needed.)
const globalForTestPrisma = globalThis as unknown as { __testPrismaClient?: PrismaClient };
export const prisma =
    globalForTestPrisma.__testPrismaClient ??
    new PrismaClient({ log: ['query', 'info', 'warn', 'error'] });
globalForTestPrisma.__testPrismaClient = prisma;

// Handle graceful shutdown
process.on('beforeExit', async () => {
    await prisma.$disconnect();
});

process.on('SIGINT', async () => {
    await prisma.$disconnect();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    await prisma.$disconnect();
    process.exit(0);
});
