import request from 'supertest';
import type { Socket as ClientSocket } from 'socket.io-client';
import { createTestApp, registerUser, resetDb } from './helpers';
import {
  connectClient,
  createTestServer,
  flush,
  waitForEvent,
  type TestServer,
} from './socket-helpers';
import { prisma } from '../prisma';

const app = createTestApp();

let server: TestServer;
let sockA: ClientSocket;
let sockB: ClientSocket;
let tokenA: string;
let tokenB: string;
let convId: string;
let userA: { id: string };
let userB: { id: string };

beforeAll(async () => {
  server = await createTestServer(app);
});

afterAll(async () => {
  sockA?.close();
  sockB?.close();
  await server.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  sockA?.close();
  sockB?.close();
  await resetDb();

  const a = await registerUser(app, 'calla', 'calla@example.com', 'rahasia123');
  const b = await registerUser(app, 'callb', 'callb@example.com', 'rahasia123');
  tokenA = a.token;
  tokenB = b.token;
  userA = a.user;
  userB = b.user;

  const conv = await request(app).post('/api/conversations/private')
    .set('Authorization', `Bearer ${a.token}`).send({ userId: b.user.id });
  convId = conv.body.id;

  sockA = await connectClient(server.port, a.token);
  sockB = await connectClient(server.port, b.token);
  await flush(100);
});

/** Buat panggilan ringing dan kembalikan callId. */
async function inviteCall(media: 'audio' | 'video' = 'audio'): Promise<string> {
  const incoming = waitForEvent<{ callId: string }>(sockB, 'call:incoming');
  sockA.emit('call:invite', { toUserId: userB.id, conversationId: convId, media });
  const payload = await incoming;
  return payload.callId;
}

test('call:invite creates a ringing Call and notifies the callee', async () => {
  const incoming = waitForEvent<{ callId: string; media: string; fromUserId: string }>(sockB, 'call:incoming');
  sockA.emit('call:invite', { toUserId: userB.id, conversationId: convId, media: 'audio' });
  const payload = await incoming;

  expect(payload.media).toBe('audio');
  expect(payload.fromUserId).toBe(userA.id);

  const call = await prisma.call.findUnique({ where: { id: payload.callId } });
  expect(call?.status).toBe('ringing');
  expect(call?.media).toBe('audio');
  expect(call?.callerId).toBe(userA.id);
});

test('call:invite answers the caller with the callId so the caller can cancel', async () => {
  const ack = await new Promise<{ callId?: string }>((resolve) =>
    sockA.emit('call:invite', { toUserId: userB.id, conversationId: convId, media: 'audio' }, resolve)
  );
  expect(ack.callId).toBeTruthy();

  const call = await prisma.call.findUnique({ where: { id: ack.callId! } });
  expect(call?.status).toBe('ringing');
});

test('caller who cancels before the callee answers ends the call as ended, never missed', async () => {
  const ack = await new Promise<{ callId?: string }>((resolve) =>
    sockA.emit('call:invite', { toUserId: userB.id, conversationId: convId, media: 'audio' }, resolve)
  );
  const callId = ack.callId!;

  const endedForCallee = waitForEvent<{ callId: string }>(sockB, 'call:ended');
  sockA.emit('call:end', { callId, toUserId: userB.id });

  expect((await endedForCallee).callId).toBe(callId);
  const call = await prisma.call.findUnique({ where: { id: callId } });
  expect(call?.status).toBe('ended');
  expect(call?.endedAt).toBeTruthy();
});

test('call:accept moves the call to ongoing and tells the caller', async () => {
  const callId = await inviteCall();
  const accepted = waitForEvent<{ callId: string }>(sockA, 'call:accepted');
  sockB.emit('call:accept', { callId, toUserId: userA.id });

  expect(await accepted).toEqual({ callId });
  const call = await prisma.call.findUnique({ where: { id: callId } });
  expect(call?.status).toBe('ongoing');
});

test('call:reject ends the call and tells the caller', async () => {
  const callId = await inviteCall();
  const rejected = waitForEvent<{ callId: string }>(sockA, 'call:rejected');
  sockB.emit('call:reject', { callId, toUserId: userA.id });

  expect(await rejected).toEqual({ callId });
  const call = await prisma.call.findUnique({ where: { id: callId } });
  // Ditolak saat masih berdering = tidak pernah terjawab.
  expect(call?.status).toBe('missed');
  expect(call?.endedAt).toBeTruthy();
});

test('call:signal relays sdp to the other user', async () => {
  const callId = await inviteCall();
  const signal = waitForEvent<{ fromUserId: string; data: { sdp: { type: string } } }>(sockB, 'call:signal');
  sockA.emit('call:signal', { toUserId: userB.id, data: { sdp: { type: 'offer', sdp: 'v=0' } } });

  const payload = await signal;
  expect(payload.fromUserId).toBe(userA.id);
  expect(payload.data.sdp.type).toBe('offer');
});

test('call:end closes the call for both sides', async () => {
  const callId = await inviteCall();
  sockB.emit('call:accept', { callId, toUserId: userA.id });
  await flush(100);

  const ended = waitForEvent<{ callId: string }>(sockB, 'call:ended');
  sockA.emit('call:end', { callId, toUserId: userB.id });

  expect(await ended).toEqual({ callId });
  const call = await prisma.call.findUnique({ where: { id: callId } });
  expect(call?.status).toBe('ended');
  expect(call?.endedAt).toBeTruthy();
});

test('an unanswered call becomes missed after 30 seconds', async () => {
  const callId = await inviteCall('video');
  const ended = waitForEvent<{ callId: string }>(sockA, 'call:ended', 40000);

  const payload = await ended;
  expect(payload.callId).toBe(callId);

  const call = await prisma.call.findUnique({ where: { id: callId } });
  expect(call?.status).toBe('missed');
}, 45000);

test('GET /api/calls reports direction, name and duration from the caller id', async () => {
  const callId = await inviteCall('video');
  sockB.emit('call:accept', { callId, toUserId: userA.id });
  await flush(150);
  sockA.emit('call:end', { callId, toUserId: userB.id });
  await flush(150);

  const asCaller = await request(app).get('/api/calls').set('Authorization', `Bearer ${tokenA}`);
  expect(asCaller.status).toBe(200);
  expect(asCaller.body[0].direction).toBe('outgoing');
  expect(asCaller.body[0].displayName).toBe('callb');
  expect(asCaller.body[0].media).toBe('video');
  expect(typeof asCaller.body[0].durationSeconds).toBe('number');

  const asCallee = await request(app).get('/api/calls').set('Authorization', `Bearer ${tokenB}`);
  expect(asCallee.body[0].direction).toBe('incoming');
  expect(asCallee.body[0].displayName).toBe('calla');
});

test('GET /api/calls requires authentication', async () => {
  const res = await request(app).get('/api/calls');
  expect(res.status).toBe(401);
});
