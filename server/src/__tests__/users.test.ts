import request from 'supertest';
import { createTestApp, registerUser, resetDb } from './helpers';

const app = createTestApp();

beforeEach(resetDb);

test('search finds users by username fragment and excludes the caller', async () => {
  const { token: tokenA } = await registerUser(app, 'pencari', 'pencari@example.com', 'rahasia123');
  await registerUser(app, 'sasaran', 'sasaran@example.com', 'rahasia123');
  const res = await request(app).get('/api/users/search?q=sasar')
    .set('Authorization', `Bearer ${tokenA}`);
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(1);
  expect(res.body[0].username).toBe('sasaran');
  expect(res.body[0].password).toBeUndefined();
});

test('search with an empty query returns an empty array', async () => {
  const { token } = await registerUser(app, 'kosong', 'kosong@example.com', 'rahasia123');
  const res = await request(app).get('/api/users/search?q=').set('Authorization', `Bearer ${token}`);
  expect(res.body).toEqual([]);
});

test('search requires authentication', async () => {
  const res = await request(app).get('/api/users/search?q=sasar');
  expect(res.status).toBe(401);
});
