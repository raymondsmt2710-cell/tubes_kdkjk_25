import request from 'supertest';
import { createTestApp, registerUser, resetDb } from './helpers';

const app = createTestApp();

beforeEach(resetDb);

test('a user can update their avatar and it comes back on /me', async () => {
  const { token } = await registerUser(app, 'avtr1', 'avtr1@example.com', 'rahasia123');

  const put = await request(app).put('/api/auth/me')
    .set('Authorization', `Bearer ${token}`)
    .send({ avatarUrl: '/uploads/abc.png' });
  expect(put.status).toBe(200);
  expect(put.body.avatarUrl).toBe('/uploads/abc.png');

  const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
  expect(me.body.avatarUrl).toBe('/uploads/abc.png');
});

test('avatar must be an /uploads path, not an external or javascript url', async () => {
  const { token } = await registerUser(app, 'avtr2', 'avtr2@example.com', 'rahasia123');

  const bad = await request(app).put('/api/auth/me')
    .set('Authorization', `Bearer ${token}`)
    .send({ avatarUrl: 'javascript:alert(1)' });
  expect(bad.status).toBe(400);

  const http = await request(app).put('/api/auth/me')
    .set('Authorization', `Bearer ${token}`)
    .send({ avatarUrl: 'https://jahat.example.com/x.png' });
  expect(http.status).toBe(400);
});

test('avatar can be cleared by sending null', async () => {
  const { token } = await registerUser(app, 'avtr3', 'avtr3@example.com', 'rahasia123');
  await request(app).put('/api/auth/me')
    .set('Authorization', `Bearer ${token}`).send({ avatarUrl: '/uploads/x.png' });

  const cleared = await request(app).put('/api/auth/me')
    .set('Authorization', `Bearer ${token}`).send({ avatarUrl: null });
  expect(cleared.status).toBe(200);
  expect(cleared.body.avatarUrl).toBeNull();
});

test('updating the avatar requires authentication', async () => {
  const res = await request(app).put('/api/auth/me').send({ avatarUrl: '/uploads/x.png' });
  expect(res.status).toBe(401);
});

test('the avatar appears in conversation members so others can see it', async () => {
  const a = await registerUser(app, 'avtr4', 'avtr4@example.com', 'rahasia123');
  const b = await registerUser(app, 'avtr5', 'avtr5@example.com', 'rahasia123');

  await request(app).put('/api/auth/me')
    .set('Authorization', `Bearer ${a.token}`).send({ avatarUrl: '/uploads/a.png' });

  const conv = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${b.token}`).send({ userId: a.user.id });

  const member = conv.body.members.find((m: { id: string }) => m.id === a.user.id);
  expect(member.avatarUrl).toBe('/uploads/a.png');
});

test('login returns the avatar so the client can render it immediately', async () => {
  const { token, user } = await registerUser(app, 'avtr6', 'avtr6@example.com', 'rahasia123');
  await request(app).put('/api/auth/me')
    .set('Authorization', `Bearer ${token}`).send({ avatarUrl: '/uploads/l.png' });

  const login = await request(app).post('/api/auth/login')
    .send({ email: 'avtr6@example.com', password: 'rahasia123' });
  expect(login.body.user.avatarUrl).toBe('/uploads/l.png');
  expect(login.body.user.id).toBe(user.id);
});
