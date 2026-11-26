import request from 'supertest';
import { createTestApp, registerUser, resetDb } from './helpers';
import { prisma } from '../prisma';

const app = createTestApp();

beforeEach(resetDb);

test('messages are returned newest first and honour the before cursor', async () => {
  const a = await registerUser(app, 'msg1', 'm1@example.com', 'rahasia123');
  const b = await registerUser(app, 'msg2', 'm2@example.com', 'rahasia123');
  const conv = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id });
  for (const text of ['satu', 'dua', 'tiga']) {
    await prisma.message.create({ data: { conversationId: conv.body.id, senderId: a.user.id, content: text } });
  }
  const page1 = await request(app).get(`/api/conversations/${conv.body.id}/messages`)
    .set('Authorization', `Bearer ${a.token}`);
  expect(page1.body.map((m: { content: string }) => m.content)).toEqual(['tiga', 'dua', 'satu']);
  const before = page1.body[1].createdAt;
  const page2 = await request(app).get(`/api/conversations/${conv.body.id}/messages?before=${encodeURIComponent(before)}`)
    .set('Authorization', `Bearer ${a.token}`);
  expect(page2.body.map((m: { content: string }) => m.content)).toEqual(['satu']);
});

test('messages include the sender username', async () => {
  const a = await registerUser(app, 'msg3', 'm3@example.com', 'rahasia123');
  const b = await registerUser(app, 'msg4', 'm4@example.com', 'rahasia123');
  const conv = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id });
  await prisma.message.create({ data: { conversationId: conv.body.id, senderId: a.user.id, content: 'halo' } });
  const res = await request(app).get(`/api/conversations/${conv.body.id}/messages`)
    .set('Authorization', `Bearer ${a.token}`);
  expect(res.body[0].senderUsername).toBe('msg3');
});

test('a non-member cannot read messages (403)', async () => {
  const a = await registerUser(app, 'msg5', 'm5@example.com', 'rahasia123');
  const b = await registerUser(app, 'msg6', 'm6@example.com', 'rahasia123');
  const outsider = await registerUser(app, 'msg7', 'm7@example.com', 'rahasia123');
  const conv = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id });
  const res = await request(app).get(`/api/conversations/${conv.body.id}/messages`)
    .set('Authorization', `Bearer ${outsider.token}`);
  expect(res.status).toBe(403);
});
