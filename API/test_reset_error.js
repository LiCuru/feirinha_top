const request = require('supertest');

async function test() {
    const { seedTestData } = await import('./dist/tests/setup.js');
    const { app } = await import('./dist/index.js');
    const { createPasswordResetToken } = await import('./dist/services/passwordResetService.js');
    
    const testData = await seedTestData();
    const user = testData.users[0];
    const token = await createPasswordResetToken(user.id, 3600);
    
    const response = await request(app)
        .post('/auth/reset-password')
        .send({ token, novaSenha: 'BrandNew123@' });
    
    console.log('Status:', response.status);
    console.log('Body:', JSON.stringify(response.body, null, 2));
    
    process.exit(0);
}

test().catch(e => {
    console.error(e);
    process.exit(1);
});
