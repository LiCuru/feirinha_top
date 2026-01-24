const request = require('supertest');
const { app } = require('./tests/test-app');
const { TestSetup } = require('./tests/setup');

async function test() {
    await TestSetup.clearDatabase();
    const testData = await TestSetup.seedTestData();
    
    const userData = {
        nome: 'Duplicate User',
        email: testData.users[0].email,
        senha: 'ValidPass123@'
    };
    
    const response = await request(app)
        .post('/usuarios')
        .send(userData);
    
    console.log('Status:', response.status);
    console.log('Body:', JSON.stringify(response.body, null, 2));
    
    await TestSetup.clearDatabase();
    process.exit(0);
}

test().catch(console.error);
