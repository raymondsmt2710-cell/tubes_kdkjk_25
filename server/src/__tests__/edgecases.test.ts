import request from 'supertest';
import type { Socket as ClientSocket } from 'socket.io-client';
import { createTestApp, registerUser, resetDb } from './helpers';
import { connectClient, createTestServer, emitWithAck, flush, waitForEvent, type TestServer } from './socket-helpers';
import { prisma } from '../prisma';

const app = createTestApp();

let server: TestServer;
let sa: ClientSocket;
let sb: ClientSocket;
let convId: string;
let userA: { id: string };

beforeAll(async () => {
  server = await createTestServer(app);
});

afterAll(async () => {
  sa?.close();
  sb?.close();
  await server.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  sa?.close();
  sb?.close();
  await resetDb();

  const a = await registerUser(app, 'edgea', 'edgea@example.com', 'rahasia123');
  const b = await registerUser(app, 'edgeb', 'edgeb@example.com', 'rahasia123');
  userA = a.user;
  convId = (await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id })).body.id;

  sa = await connectClient(server.port, a.token);
  sb = await connectClient(server.port, b.token);
});

test('a message of only whitespace is refused and not stored', async () => {
  const ack = await emitWithAck<{ error?: string }>(sa, 'message:send', {
    conversationId: convId, type: 'text', content: '   \n\t  ', tempId: 'w1',
  });
  expect(ack.error).toBe('invalid');
  expect(await prisma.message.count({ where: { conversationId: convId } })).toBe(0);
});

test('a normal message is trimmed before being stored', async () => {
  const ack = await emitWithAck<{ ok?: boolean; id?: string }>(sa, 'message:send', {
    conversationId: convId, type: 'text', content: '  halo  ', tempId: 'w2',
  });
  expect(ack.ok).toBe(true);
  const saved = await prisma.message.findUnique({ where: { id: ack.id! } });
  expect(saved?.content).toBe('halo');
});

test('typing from a non-member never reaches the conversation', async () => {
  const c = await registerUser(app, 'edgec', 'edgec@example.com', 'rahasia123');
  const sc = await connectClient(server.port, c.token);

  const received: unknown[] = [];
  sb.on('typing', (p) => received.push(p));
  sc.emit('typing', { conversationId: convId, isTyping: true });
  await flush(400);

  expect(received).toEqual([]);
  sc.close();
});

test('typing from a member still reaches the other side', async () => {
  const typed = waitForEvent<{ userId: string; isTyping: boolean }>(sb, 'typing');
  sa.emit('typing', { conversationId: convId, isTyping: true });
  expect(await typed).toEqual({ conversationId: convId, userId: userA.id, isTyping: true });
});

test('a user cannot call themselves', async () => {
  const ack = await emitWithAck<{ error?: string; callId?: string }>(sa, 'call:invite', {
    toUserId: userA.id, conversationId: convId, media: 'audio',
  });
  expect(ack.error).toBeDefined();
  expect(ack.callId).toBeUndefined();
  expect(await prisma.call.count()).toBe(0);
});

test('calling a user you do not share a conversation with is refused', async () => {
  const outsider = await registerUser(app, 'edged', 'edged@example.com', 'rahasia123');
  const ack = await emitWithAck<{ error?: string }>(sa, 'call:invite', {
    toUserId: outsider.user.id, conversationId: convId, media: 'audio',
  });
  expect(ack.error).toBeDefined();
  expect(await prisma.call.count()).toBe(0);
});
