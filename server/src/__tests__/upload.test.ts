import request from 'supertest';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createTestApp, registerUser, resetDb } from './helpers';

const app = createTestApp();

beforeEach(resetDb);

test('uploading a png returns an /uploads url with type image', async () => {
  const { token } = await registerUser(app, 'up1', 'up1@example.com', 'rahasia123');
  const res = await request(app).post('/api/upload')
    .set('Authorization', `Bearer ${token}`)
    .attach('file', Buffer.from('png-bytes'), 'foto.png');
  expect(res.status).toBe(201);
  expect(res.body.url).toMatch(/^\/uploads\/[0-9a-f-]+\.png$/);
  expect(res.body.type).toBe('image');
  const stored = join(process.cwd(), res.body.url.replace('/uploads/', 'uploads/'));
  expect(existsSync(stored)).toBe(true);
  rmSync(stored, { force: true });
});

test('uploading a pdf returns type file', async () => {
  const { token } = await registerUser(app, 'up2', 'up2@example.com', 'rahasia123');
  const res = await request(app).post('/api/upload')
    .set('Authorization', `Bearer ${token}`)
    .attach('file', Buffer.from('%PDF-1.4'), 'dokumen.pdf');
  expect(res.body.type).toBe('file');
  rmSync(join(process.cwd(), res.body.url.replace('/uploads/', 'uploads/')), { force: true });
});

test('upload without a file returns 400', async () => {
  const { token } = await registerUser(app, 'up3', 'up3@example.com', 'rahasia123');
  const res = await request(app).post('/api/upload').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(400);
});

test('upload larger than 25 MB returns 413', async () => {
  const { token } = await registerUser(app, 'up4', 'up4@example.com', 'rahasia123');
  const res = await request(app).post('/api/upload')
    .set('Authorization', `Bearer ${token}`)
    .attach('file', Buffer.alloc(26 * 1024 * 1024), 'besar.zip');
  expect(res.status).toBe(413);
  expect(res.body.error).toBe('Ukuran file maksimal 25 MB');
});

test('upload requires authentication', async () => {
  const res = await request(app).post('/api/upload')
    .attach('file', Buffer.from('x'), 'x.png');
  expect(res.status).toBe(401);
});
