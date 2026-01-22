"use strict";
/**
 * Session Migration Utility
 *
 * WARNING: This will invalidate ALL existing sessions!
 * Users will need to re-login after deployment.
 *
 * Use this script once when deploying the secure session service
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.migrateToSecureSessions = migrateToSecureSessions;
const prismaClient_1 = require("../prismaClient");
async function migrateToSecureSessions() {
    console.log('🔄 Starting session migration to Argon2id hashing...\n');
    try {
        // Count existing sessions
        const existingCount = await prismaClient_1.prisma.sessao.count();
        console.log(`Found ${existingCount} existing sessions\n`);
        if (existingCount === 0) {
            console.log('✅ No existing sessions to migrate');
            return;
        }
        // Delete all existing sessions (they use plain text tokens)
        console.log('⚠️  Deleting all existing sessions (users will need to re-login)...');
        const result = await prismaClient_1.prisma.sessao.deleteMany({});
        console.log(`✅ Deleted ${result.count} sessions\n`);
        console.log('✅ Migration complete!');
        console.log('New sessions will use Argon2id hashed tokens.\n');
    }
    catch (error) {
        console.error('❌ Migration failed:', error);
        throw error;
    }
}
// Run migration if called directly
if (require.main === module) {
    migrateToSecureSessions()
        .then(() => {
        console.log('Done!');
        process.exit(0);
    })
        .catch((error) => {
        console.error(error);
        process.exit(1);
    });
}
//# sourceMappingURL=sessionMigrationService.js.map