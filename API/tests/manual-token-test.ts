// Quick verification script for password reset token functionality
import { createPasswordResetToken, verifyPasswordResetToken, markTokenAsUsed } from '../src/services/passwordResetService';
import { prisma } from '../src/prismaClient';
import bcrypt from 'bcrypt';

async function runTests() {
  console.log('Testing password reset token functionality with database...\n');

  // Create a test user first
  console.log('Setup: Creating test user...');
  const testUser = await prisma.usuario.create({
    data: {
      email: 'test@example.com',
      senha: await bcrypt.hash('TestPass123@', 12),
      email_validado: true,
      nomes: {
        create: {
          nome: 'Test User'
        }
      }
    }
  });
  console.log(`  Created user ID: ${testUser.id}\n`);

  // Test 1: Create and verify a valid token
  console.log('Test 1: Valid token with 24h TTL');
  const token1 = await createPasswordResetToken(testUser.id, 24 * 60 * 60);
  const result1 = await verifyPasswordResetToken(token1);
  console.log('  Result:', result1.valid ? '✓ PASS' : '✗ FAIL', result1);

  // Test 2: Expired token
  console.log('\nTest 2: Expired token (TTL = -1 second)');
  const token2 = await createPasswordResetToken(testUser.id, -1);
  const result2 = await verifyPasswordResetToken(token2);
  console.log('  Result:', !result2.valid && result2.reason?.includes('expirado') ? '✓ PASS' : '✗ FAIL', result2);

  // Test 3: Token reuse prevention
  console.log('\nTest 3: Token reuse prevention');
  const token3 = await createPasswordResetToken(testUser.id, 3600);
  const firstUse = await verifyPasswordResetToken(token3);
  console.log('  First use:', firstUse.valid ? '✓ PASS' : '✗ FAIL', firstUse);
  await markTokenAsUsed(token3);
  const secondUse = await verifyPasswordResetToken(token3);
  console.log('  Second use (should fail):', !secondUse.valid && secondUse.reason?.includes('utilizado') ? '✓ PASS' : '✗ FAIL', secondUse);

  // Test 4: Invalid format
  console.log('\nTest 4: Invalid token format');
  const result4 = await verifyPasswordResetToken('invalid-token-format');
  console.log('  Result:', !result4.valid ? '✓ PASS' : '✗ FAIL', result4);

  // Cleanup
  console.log('\nCleanup: Removing test data...');
  await prisma.passwordResetToken.deleteMany({ where: { usuario_id: testUser.id } });
  await prisma.usuario.delete({ where: { id: testUser.id } });

  console.log('\n✅ All manual tests completed!');
  await prisma.$disconnect();
  process.exit(0);
}

runTests().catch(async (err) => {
  console.error('Test failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
