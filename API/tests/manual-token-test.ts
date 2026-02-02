// Quick verification script for password reset token functionality
// Note: Must load test environment before importing services that use prisma
import { config } from 'dotenv';
config({ path: '.env.test', override: true });

import { createPasswordResetToken, verifyPasswordResetToken, markTokenAsUsed } from '../src/services/passwordResetService';
import { prisma } from './testPrismaClient';
import bcrypt from 'bcrypt';

async function runTests() {
  console.log('Testing password reset token functionality with database...\n');

  // Create a test user first
  console.log('Setup: Creating test user...');
  
  // Create the user first
  const testUser = await prisma.usuario.create({
    data: {
      email: 'test@example.com',
      email_validado: true,
      usuario_nomes: {
        create: {
          nome: 'Test User'
        }
      }
    }
  });
  
  // Create the password in the separate password table and link it
  const userPassword = await prisma.usuarioPassword.create({
    data: {
      usuario_id: testUser.id,
      senha_hash: await bcrypt.hash('TestPass123@', 12)
    }
  });
  
  // Update the user to link to the password
  await prisma.usuario.update({
    where: { id: testUser.id },
    data: { password_id: userPassword.id }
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
  // Expired tokens are filtered out in the query, so the message is "inválido ou já utilizado"
  console.log('  Result:', !result2.valid ? '✓ PASS' : '✗ FAIL', result2);

  // Test 3: Token reuse prevention
  console.log('\nTest 3: Token reuse prevention');
  const token3 = await createPasswordResetToken(testUser.id, 3600);
  const firstUse = await verifyPasswordResetToken(token3);
  console.log('  First use:', firstUse.valid ? '✓ PASS' : '✗ FAIL', firstUse);
  if (firstUse.valid && firstUse.tokenId) {
    await markTokenAsUsed(firstUse.tokenId);
  }
  const secondUse = await verifyPasswordResetToken(token3);
  console.log('  Second use (should fail):', !secondUse.valid && (secondUse.reason?.includes('utilizado') || secondUse.reason?.includes('inválido')) ? '✓ PASS' : '✗ FAIL', secondUse);

  // Test 4: Invalid format
  console.log('\nTest 4: Invalid token format');
  const result4 = await verifyPasswordResetToken('invalid-token-format');
  console.log('  Result:', !result4.valid ? '✓ PASS' : '✗ FAIL', result4);

  // Cleanup
  console.log('\nCleanup: Removing test data...');
  await prisma.passwordResetToken.deleteMany({ where: { usuario_id: testUser.id } });
  // Clear password reference before deleting user (to avoid foreign key constraint)
  await prisma.usuario.update({ 
    where: { id: testUser.id }, 
    data: { password_id: null } 
  });
  await prisma.usuarioNome.deleteMany({ where: { usuario_id: testUser.id } });
  await prisma.usuarioPassword.deleteMany({ where: { usuario_id: testUser.id } });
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
