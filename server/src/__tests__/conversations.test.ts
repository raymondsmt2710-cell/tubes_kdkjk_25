import request from 'supertest';
import { createTestApp, registerUser, resetDb } from './helpers';
import { prisma } from '../prisma';

const app = createTestApp();

beforeEach(resetDb);

test('private conversation is created once and reused in both directions', async () => {
  const a = await registerUser(app, 'user1', 'u1@example.com', 'rahasia123');
  const b = await registerUser(app, 'user2', 'u2@example.com', 'rahasia123');
  const first = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id });
  const second = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${b.token}`).send({ userId: a.user.id });
  expect(first.body.id).toBe(second.body.id);
  const count = await prisma.conversation.count();
  expect(count).toBe(1);
});

test('group creation makes the creator an admin', async () => {
  const a = await registerUser(app, 'admin', 'admin@example.com', 'rahasia123');
  const b = await registerUser(app, 'anggota', 'anggota@example.com', 'rahasia123');
  const res = await request(app).post('/api/conversations/group')
    .set('Authorization', `Bearer ${a.token}`)
    .send({ name: 'Tim Tubes', memberIds: [b.user.id] });
  expect(res.status).toBe(201);
  expect(res.body.type).toBe('GROUP');
  const member = await prisma.conversationMember.findUnique({
    where: { userId_conversationId: { userId: a.user.id, conversationId: res.body.id } },
  });
  expect(member?.role).toBe('admin');
});

test('a non-admin cannot add members (403)', async () => {
  const a = await registerUser(app, 'adm2', 'adm2@example.com', 'rahasia123');
  const b = await registerUser(app, 'ang2', 'ang2@example.com', 'rahasia123');
  const c = await registerUser(app, 'ang3', 'ang3@example.com', 'rahasia123');
  const group = await request(app).post('/api/conversations/group')
    .set('Authorization', `Bearer ${a.token}`)
    .send({ name: 'Grup', memberIds: [b.user.id] });
  const res = await request(app).post(`/api/conversations/${group.body.id}/members`)
    .set('Authorization', `Bearer ${b.token}`).send({ userId: c.user.id });
  expect(res.status).toBe(403);
});

test('an admin can add a member to the group', async () => {
  const a = await registerUser(app, 'adm4', 'adm4@example.com', 'rahasia123');
  const b = await registerUser(app, 'ang4', 'ang4@example.com', 'rahasia123');
  const c = await registerUser(app, 'ang5', 'ang5@example.com', 'rahasia123');
  const group = await request(app).post('/api/conversations/group')
    .set('Authorization', `Bearer ${a.token}`)
    .send({ name: 'Grup Dua', memberIds: [b.user.id] });
  const res = await request(app).post(`/api/conversations/${group.body.id}/members`)
    .set('Authorization', `Bearer ${a.token}`).send({ userId: c.user.id });
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true });
});

test('group creation with an unknown member id returns 400', async () => {
  const a = await registerUser(app, 'adm3', 'adm3@example.com', 'rahasia123');
  const res = await request(app).post('/api/conversations/group')
    .set('Authorization', `Bearer ${a.token}`)
    .send({ name: 'Grup Hantu', memberIds: ['tidak-ada'] });
  expect(res.status).toBe(400);
});

test('conversation list shows displayName, last message and unread count', async () => {
  const a = await registerUser(app, 'lst1', 'lst1@example.com', 'rahasia123');
  const b = await registerUser(app, 'lst2', 'lst2@example.com', 'rahasia123');
  const conv = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id });
  await prisma.message.create({ data: { conversationId: conv.body.id, senderId: b.user.id, content: 'halo' } });
  const res = await request(app).get('/api/conversations').set('Authorization', `Bearer ${a.token}`);
  expect(res.status).toBe(200);
  expect(res.body[0].displayName).toBe('lst2');
  expect(res.body[0].lastMessage.content).toBe('halo');
  expect(res.body[0].unreadCount).toBe(1);
});
