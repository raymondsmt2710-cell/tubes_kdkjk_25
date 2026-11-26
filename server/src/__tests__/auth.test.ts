import request from 'supertest';
import { createTestApp, registerUser, resetDb } from './helpers';

const app = createTestApp();

beforeEach(resetDb);

test('register returns the new user id and stores a bcrypt hash', async () => {
  const res = await request(app).post('/api/auth/register')
    .send({ username: 'ani', email: 'ani@example.com', password: 'rahasia123' });
  expect(res.status).toBe(201);
  expect(res.body.id).toBeTruthy();
  expect(res.body.password).toBeUndefined();
});

test('register with an existing email returns 409 and an Indonesian message', async () => {
  await registerUser(app, 'budi', 'budi@example.com', 'rahasia123');
  const res = await request(app).post('/api/auth/register')
    .send({ username: 'budi2', email: 'budi@example.com', password: 'rahasia123' });
  expect(res.status).toBe(409);
  expect(res.body.error).toBe('Email sudah terdaftar');
});

test('register with an existing username returns 409', async () => {
  await registerUser(app, 'citra', 'citra@example.com', 'rahasia123');
  const res = await request(app).post('/api/auth/register')
    .send({ username: 'citra', email: 'citra2@example.com', password: 'rahasia123' });
  expect(res.status).toBe(409);
  expect(res.body.error).toBe('Username sudah dipakai');
});

test('register with a short password returns 400', async () => {
  const res = await request(app).post('/api/auth/register')
    .send({ username: 'dedi', email: 'dedi@example.com', password: '123' });
  expect(res.status).toBe(400);
});

test('login with correct password returns a token and the user', async () => {
  await registerUser(app, 'eka', 'eka@example.com', 'rahasia123');
  const res = await request(app).post('/api/auth/login')
    .send({ email: 'eka@example.com', password: 'rahasia123' });
  expect(res.status).toBe(200);
  expect(res.body.token).toEqual(expect.any(String));
  expect(res.body.user.username).toBe('eka');
});

test('login with a wrong password returns 401 "Email atau password salah"', async () => {
  await registerUser(app, 'fajar', 'fajar@example.com', 'rahasia123');
  const res = await request(app).post('/api/auth/login')
    .send({ email: 'fajar@example.com', password: 'salah' });
  expect(res.status).toBe(401);
  expect(res.body.error).toBe('Email atau password salah');
});

test('GET /api/auth/me without a token returns 401', async () => {
  const res = await request(app).get('/api/auth/me');
  expect(res.status).toBe(401);
});

test('GET /api/auth/me with a garbage token returns 401', async () => {
  const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer bukan-token');
  expect(res.status).toBe(401);
});

test('GET /api/auth/me with a valid token returns the profile', async () => {
  const { token } = await registerUser(app, 'gita', 'gita@example.com', 'rahasia123');
  const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(200);
  expect(res.body.username).toBe('gita');
  expect(res.body.password).toBeUndefined();
});
