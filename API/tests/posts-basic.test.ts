import request from 'supertest';
import { app } from '../src/index';
import { prisma } from '../src/prismaClient';
import bcrypt from 'bcrypt';

describe('Posts API - Basic Test', () => {
  let authToken: string;
  let userId: string;

  beforeAll(async () => {
    // Clean up
    await prisma.postDescricao.deleteMany();
    await prisma.postPreco.deleteMany();
    await prisma.postNome.deleteMany();
    await prisma.post.deleteMany();
    await prisma.usuarioNome.deleteMany();
    await prisma.sessao.deleteMany();
    await prisma.usuario.deleteMany();

    // Create test user with correct password format
    const hashedPassword = await bcrypt.hash('TestPass123@', 12);
    
    const user = await prisma.usuario.create({
      data: {
        email: 'basictest@example.com',
        senha: hashedPassword,
        email_validado: true,
        nomes: {
          create: {
            nome: 'Basic Test User'
          }
        }
      }
    });

    userId = user.id;

    // Login to get auth token
    const loginResponse = await request(app)
      .post('/auth/login')
      .send({
        email: 'basictest@example.com',
        senha: 'TestPass123@'
      });

    console.log('Login response:', loginResponse.status, loginResponse.body);

    if (loginResponse.status === 200 && loginResponse.body.sessionToken) {
      authToken = loginResponse.body.sessionToken;
    } else {
      throw new Error(`Login failed: ${JSON.stringify(loginResponse.body)}`);
    }
  });

  afterAll(async () => {
    // Clean up
    await prisma.postDescricao.deleteMany();
    await prisma.postPreco.deleteMany();
    await prisma.postNome.deleteMany();
    await prisma.post.deleteMany();
    await prisma.usuarioNome.deleteMany();
    await prisma.sessao.deleteMany();
    await prisma.usuario.deleteMany();
  });

  describe('POST /posts', () => {
    it('should create a basic post', async () => {
      const postData = {
        nome: 'Basic Test Post',
        preco: 100.00,
        descricao: 'Basic test description',
        tipo: 'produto'
      };

      const response = await request(app)
        .post('/posts')
        .set('Authorization', `Bearer ${authToken}`)
        .send(postData);

      console.log('Create post response:', response.status, response.body);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('message', 'Post criado com sucesso');
      expect(response.body).toHaveProperty('post');
      expect(response.body.post.nome).toBe(postData.nome);
    });
  });

  describe('GET /posts', () => {
    it('should get all posts', async () => {
      const response = await request(app)
        .get('/posts');

      console.log('Get posts response:', response.status, response.body);
      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });
});