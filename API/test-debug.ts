import { prisma } from './tests/testPrismaClient';
import { TestSetup } from './tests/setup';

async function debug() {
  await TestSetup.clearDatabase();
  const testData = await TestSetup.seedTestData();
  
  // Create cooperativa
  const coop = await prisma.cooperativa.create({
    data: { username_slug: 'test-coop' }
  });
  
  // Add user2 as member
  await prisma.cooperativaUsuario.create({
    data: {
      cooperativa_id: coop.id,
      usuario_id: testData.users[1].id,
      modified_by: testData.users[0].id,
      modification_type: 'add'
    }
  });
  
  // Create post
  const post = await prisma.post.create({
    data: {
      usuario_id: testData.users[0].id,
      created_by: testData.users[0].id,
      tipo: 'venda',
      cooperativa_id: coop.id
    }
  });
  
  console.log('Post:', post);
  
  // Check membership
  const membership = await prisma.cooperativaUsuario.findFirst({
    where: {
      cooperativa_id: post.cooperativa_id!,
      usuario_id: testData.users[1].id
    },
    orderBy: { timestamp: 'desc' }
  });
  
  console.log('Membership:', membership);
  console.log('User1 ID:', testData.users[0].id);
  console.log('User2 ID:', testData.users[1].id);
}

debug().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
