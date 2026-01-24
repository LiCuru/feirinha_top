const request = require('supertest');

async function test() {
    const { app } = await import('./dist/index.js');
    
    const userData = {
        nome: 'User With Social',
        email: 'social@example.com',
        senha: 'ValidPass123@',
        whatsapp: '+55 11 98765-4321',
        website: 'https://example.com',
        social_profile_1: '@twitter_handle',
        social_profile_2: 'linkedin.com/in/user'
    };
    
    const response = await request(app)
        .post('/usuarios')
        .send(userData);
    
    console.log('Status:', response.status);
    console.log('Body:', JSON.stringify(response.body, null, 2));
    
    process.exit(0);
}

test().catch(e => {
    console.error(e);
    process.exit(1);
});
