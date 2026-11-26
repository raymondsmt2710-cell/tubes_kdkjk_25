import request from 'supertest';
import type { Server as SocketServer } from 'socket.io';
import type { Socket as ClientSocket } from 'socket.io-client';
import { createTestApp, registerUser, resetDb } from './helpers';
import {
  connectClient,
  createTestServer,
  emitWithAck,
  flush,
  waitForEvent,
  type TestServer,
} from './socket-helpers';
import { prisma } from '../prisma';

const app = createTestApp();

let server: TestServer;
let sockA: ClientSocket;
let sockB: ClientSocket;
let sockC: ClientSocket;
let convId: string;
let userA: { id: string };
let userB: { id: string };

beforeAll(async () => {
  server = await createTestServer(app);
});

afterAll(async () => {
  sockA?.close();
  sockB?.close();
  sockC?.close();
  await server.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  sockA?.close();
  sockB?.close();
  sockC?.close();
  await resetDb();

  const a = await registerUser(app, 'socka', 'socka@example.com', 'rahasia123');
  const b = await registerUser(app, 'sockb', 'sockb@example.com', 'rahasia123');
  const c = await registerUser(app, 'sockc', 'sockc@example.com', 'rahasia123');
  userA = a.user;
  userB = b.user;

  const conv = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id });
  convId = conv.body.id;

  sockA = await connectClient(server.port, a.token);
  sockB = await connectClient(server.port, b.token);
  sockC = await connectClient(server.port, c.token);
});

test('a message sent by A reaches B in the same conversation room', async () => {
  const received = waitForEvent(sockB, 'message:new');
  const ack = await emitWithAck<{ ok?: boolean; id?: string; tempId?: string }>(sockA, 'message:send', {
    conversationId: convId,
    type: 'text',
    content: 'halo b',
    tempId: 't1',
  });

  expect(ack.ok).toBe(true);
  expect(ack.tempId).toBe('t1');
  expect(ack.id).toBeTruthy();

  const msg = await received as { content: string; id: string };
  expect(msg.content).toBe('halo b');
  expect(msg.id).toBe(ack.id);
});

test('sending to a conversation you are not a member of is refused and not stored', async () => {
  const ack = await emitWithAck(sockC, 'message:send', {
    conversationId: convId,
    type: 'text',
    content: 'intrusi',
    tempId: 't9',
  });
  expect(ack).toEqual({ error: 'forbidden' });

  const stored = await prisma.message.count({ where: { conversationId: convId } });
  expect(stored).toBe(0);
});

test('a message with an invalid type is refused and not stored', async () => {
  const ack = await emitWithAck<{ ok?: boolean; error?: string }>(sockA, 'message:send', {
    conversationId: convId,
    type: 'video',
    content: 'x',
    tempId: 't2',
  });
  expect(ack.error).toBeDefined();
  expect(ack.ok).toBeUndefined();

  const stored = await prisma.message.count({ where: { conversationId: convId } });
  expect(stored).toBe(0);
});

test('a socket with an invalid token is rejected', async () => {
  let message = '';
  try {
    await connectClient(server.port, 'palsu');
  } catch (err) {
    message = (err as Error).message;
  }
  expect(message).toBe('unauthorized');
});

test('typing relays to the other member only', async () => {
  const typed = waitForEvent(sockB, 'typing');
  sockA.emit('typing', { conversationId: convId, isTyping: true });

  expect(await typed).toEqual({ conversationId: convId, userId: userA.id, isTyping: true });

  // C bukan anggota, tidak boleh menerima apa pun.
  const receivedByC: unknown[] = [];
  sockC.on('typing', (p) => receivedByC.push(p));
  sockA.emit('typing', { conversationId: convId, isTyping: false });
  await flush();
  expect(receivedByC).toEqual([]);
});

test('message:read updates lastReadAt and notifies the sender', async () => {
  const notified = waitForEvent(sockA, 'message:read');
  sockB.emit('message:read', { conversationId: convId });

  const payload = await notified as { userId: string; conversationId: string };
  expect(payload.userId).toBe(userB.id);
  expect(payload.conversationId).toBe(convId);

  const member = await prisma.conversationMember.findUnique({
    where: { userId_conversationId: { userId: userB.id, conversationId: convId } },
  });
  expect(member?.lastReadAt).toBeTruthy();
});

test('presence tells other users when someone connects and disconnects', async () => {
  // Buang dulu event presence "online" yang datang dari koneksi di beforeEach.
  await flush(300);

  const offline = waitForEvent(sockB, 'presence');
  sockA.close();
  const payload = await offline as { userId: string; online: boolean };
  expect(payload).toEqual({ userId: userA.id, online: false });

  const lastSeen = await prisma.user.findUnique({ where: { id: userA.id } });
  expect(lastSeen?.lastSeen).toBeTruthy();
});

test('presence online is broadcast when a user connects', async () => {
  const a = await registerUser(app, 'sockd', 'sockd@example.com', 'rahasia123');

  const online = waitForEvent(sockB, 'presence');
  const sockD = await connectClient(server.port, a.token);
  const payload = await online as { userId: string; online: boolean };

  expect(payload).toEqual({ userId: a.user.id, online: true });
  sockD.close();
});
