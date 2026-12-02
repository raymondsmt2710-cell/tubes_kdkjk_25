import request from 'supertest';
import { createTestApp, registerUser, resetDb } from './helpers';
import { connectClient, createTestServer, emitWithAck, waitForEvent, type TestServer } from './socket-helpers';
import { prisma } from '../prisma';
import type { Socket as ClientSocket } from 'socket.io-client';

const app = createTestApp();

let server: TestServer;
let sa: ClientSocket;
let sb: ClientSocket;
let convId: string;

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

  const a = await registerUser(app, 'voicea', 'voicea@example.com', 'rahasia123');
  const b = await registerUser(app, 'voiceb', 'voiceb@example.com', 'rahasia123');

  const conv = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id });
  convId = conv.body.id;

  sa = await connectClient(server.port, a.token);
  sb = await connectClient(server.port, b.token);
});

test('a voice note with url and duration is delivered in realtime', async () => {
  const received = waitForEvent<{ type: string; content: string }>(sb, 'message:new');
  const ack = await emitWithAck<{ ok?: boolean }>(sa, 'message:send', {
    conversationId: convId,
    type: 'audio',
    content: JSON.stringify({ url: '/uploads/suara.webm', duration: 7.4 }),
    tempId: 'v1',
  });

  expect(ack.ok).toBe(true);
  const msg = await received;
  expect(msg.type).toBe('audio');
  expect(JSON.parse(msg.content)).toEqual({ url: '/uploads/suara.webm', duration: 7.4 });
});

test('an audio message whose url is not from our uploads is refused', async () => {
  const ack = await emitWithAck<{ error?: string }>(sa, 'message:send', {
    conversationId: convId,
    type: 'audio',
    content: JSON.stringify({ url: 'https://jahat.example.com/a.webm', duration: 3 }),
    tempId: 'v2',
  });
  expect(ack.error).toBe('invalid');

  const stored = await prisma.message.count({ where: { conversationId: convId } });
  expect(stored).toBe(0);
});

test('an audio message with a javascript url is refused', async () => {
  const ack = await emitWithAck<{ error?: string }>(sa, 'message:send', {
    conversationId: convId,
    type: 'audio',
    content: JSON.stringify({ url: 'javascript:alert(1)', duration: 1 }),
    tempId: 'v3',
  });
  expect(ack.error).toBe('invalid');
});

test('an image message must also point at our own uploads', async () => {
  const bad = await emitWithAck<{ error?: string }>(sa, 'message:send', {
    conversationId: convId, type: 'image', content: 'https://luar.example.com/x.png', tempId: 'i1',
  });
  expect(bad.error).toBe('invalid');

  const ok = await emitWithAck<{ ok?: boolean }>(sa, 'message:send', {
    conversationId: convId, type: 'image', content: '/uploads/x.png', tempId: 'i2',
  });
  expect(ok.ok).toBe(true);
});

test('a voice note from a non-member is refused', async () => {
  const c = await registerUser(app, 'voicec', 'voicec@example.com', 'rahasia123');
  const sc = await connectClient(server.port, c.token);

  const ack = await emitWithAck<{ error?: string }>(sc, 'message:send', {
    conversationId: convId,
    type: 'audio',
    content: JSON.stringify({ url: '/uploads/suara.webm', duration: 5 }),
    tempId: 'v4',
  });
  expect(ack.error).toBe('forbidden');
  sc.close();
});
