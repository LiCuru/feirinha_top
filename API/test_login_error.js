const request = require('supertest');

async function test() {
    const { app } = await import('./dist/index.js');
    
    const response = await request(app)
        .post('/auth/login')
        .send({
            email: 'nonexistent@example.com',
            senha: 'TestPass123@'
        });
    
    console.log('Status:', response.status);
    console.log('Body:', JSON.stringify(response.body, null, 2));
    
    process.exit(0);
}

test().catch(e => {
    console.error(e);
    process.exit(1);
});
