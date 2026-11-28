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
import { resetGroupCalls } from '../socket/groupcall';

const app = createTestApp();

let server: TestServer;
let sockA: ClientSocket;
let sockB: ClientSocket;
let sockC: ClientSocket;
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
  sockC?.close();
  await server.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  sockA?.close();
  sockB?.close();
  sockC?.close();
  await resetDb();
  resetGroupCalls();

  const a = await registerUser(app, 'grpa', 'grpa@example.com', 'rahasia123');
  const b = await registerUser(app, 'grpb', 'grpb@example.com', 'rahasia123');
  const c = await registerUser(app, 'grpe', 'grpe@example.com', 'rahasia123');
  tokenA = a.token;
  tokenB = b.token;
  userA = a.user;
  userB = b.user;

  const group = await request(app).post('/api/conversations/group')
    .set('Authorization', `Bearer ${a.token}`)
    .send({ name: 'Grup Panggilan', memberIds: [b.user.id, c.user.id] });
  convId = group.body.id;

  sockA = await connectClient(server.port, a.token);
  sockB = await connectClient(server.port, b.token);
  sockC = await connectClient(server.port, c.token);
  await flush(100);
});

test('token endpoint returns 503 when LiveKit is not configured', async () => {
  const res = await request(app).post(`/api/calls/${convId}/token`)
    .set('Authorization', `Bearer ${tokenA}`);
  expect(res.status).toBe(503);
  expect(res.body.error).toBe('LiveKit tidak dikonfigurasi');
});

test('token endpoint refuses non-members (403)', async () => {
  const outsider = await registerUser(app, 'grpc', 'grpc@example.com', 'rahasia123');
  const res = await request(app).post(`/api/calls/${convId}/token`)
    .set('Authorization', `Bearer ${outsider.token}`);
  expect(res.status).toBe(403);
});

test('GET /api/calls/config reports mesh when LiveKit env is empty', async () => {
  const res = await request(app).get('/api/calls/config').set('Authorization', `Bearer ${tokenA}`);
  expect(res.status).toBe(200);
  expect(res.body.mode).toBe('mesh');
});

test('groupcall:start notifies every member of the group', async () => {
  const incoming = waitForEvent<{ callId: string; conversationId: string; media: string }>(
    sockB,
    'groupcall:incoming'
  );
  sockA.emit('groupcall:start', { conversationId: convId, media: 'video' });

  const payload = await incoming;
  expect(payload.media).toBe('video');
  expect(payload.conversationId).toBe(convId);

  const call = await prisma.call.findUnique({ where: { id: payload.callId } });
  expect(call?.media).toBe('video');
  expect(call?.status).toBe('ongoing');
});

test('groupcall:join returns the existing peers to the newcomer', async () => {
  const started = waitForEvent<{ callId: string }>(sockB, 'groupcall:incoming');
  sockA.emit('groupcall:start', { conversationId: convId, media: 'audio' });
  const { callId } = await started;

  sockA.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);

  const joined = waitForEvent<{ peers: string[]; callId: string }>(sockB, 'groupcall:joined');
  sockB.emit('groupcall:join', { callId, conversationId: convId });

  const payload = await joined;
  expect(payload.callId).toBe(callId);
  expect(payload.peers).toContain(userA.id);
});

test('groupcall:signal relays between participants', async () => {
  const started = waitForEvent<{ callId: string }>(sockB, 'groupcall:incoming');
  sockA.emit('groupcall:start', { conversationId: convId, media: 'audio' });
  const { callId } = await started;

  sockA.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);
  sockB.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);

  const signal = waitForEvent<{ fromUserId: string; data: { sdp: { type: string } } }>(
    sockB,
    'groupcall:signal'
  );
  sockA.emit('groupcall:signal', {
    callId,
    toUserId: userB.id,
    data: { sdp: { type: 'offer' } },
  });

  const payload = await signal;
  expect(payload.fromUserId).toBe(userA.id);
  expect(payload.data.sdp.type).toBe('offer');
});

test('groupcall:leave removes the peer and ends the call when nobody is left', async () => {
  const started = waitForEvent<{ callId: string }>(sockB, 'groupcall:incoming');
  sockA.emit('groupcall:start', { conversationId: convId, media: 'audio' });
  const { callId } = await started;

  // Keduanya bergabung dulu, seperti aplikasi sungguhan (start lalu join).
  sockA.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);
  sockB.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);

  const left = waitForEvent<{ userId: string }>(sockB, 'groupcall:peer_left');
  sockA.emit('groupcall:leave', { callId });
  expect((await left).userId).toBe(userA.id);

  // B masih di dalam, jadi panggilan belum berakhir.
  const stillRunning = await prisma.call.findUnique({ where: { id: callId } });
  expect(stillRunning?.status).toBe('ongoing');

  // Peserta terakhir keluar -> panggilan berakhir.
  sockB.emit('groupcall:leave', { callId });
  await flush(200);
  const call = await prisma.call.findUnique({ where: { id: callId } });
  expect(call?.status).toBe('ended');
  expect(call?.endedAt).toBeTruthy();
});

test('groupcall:signal from someone who never joined is not relayed', async () => {
  const started = waitForEvent<{ callId: string }>(sockB, 'groupcall:incoming');
  sockA.emit('groupcall:start', { conversationId: convId, media: 'audio' });
  const { callId } = await started;

  sockA.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);

  const received: unknown[] = [];
  sockB.on('groupcall:signal', (p) => received.push(p));
  // C tidak pernah join, B juga belum join: relay harus ditolak.
  sockC.emit('groupcall:signal', { callId, toUserId: userB.id, data: { sdp: { type: 'offer' } } });
  await flush(250);

  expect(received).toEqual([]);
});

test('a participant who closes the socket is removed from the group call', async () => {
  const started = waitForEvent<{ callId: string }>(sockB, 'groupcall:incoming');
  sockA.emit('groupcall:start', { conversationId: convId, media: 'audio' });
  const { callId } = await started;

  sockA.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);
  sockB.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);

  const left = waitForEvent<{ userId: string }>(sockB, 'groupcall:peer_left');
  sockA.close(); // seperti menutup tab: tidak mengirim groupcall:leave

  expect((await left).userId).toBe(userA.id);
});

test('closing the last socket ends the group call instead of leaving it ongoing', async () => {
  const started = waitForEvent<{ callId: string }>(sockB, 'groupcall:incoming');
  sockA.emit('groupcall:start', { conversationId: convId, media: 'audio' });
  const { callId } = await started;

  sockA.emit('groupcall:join', { callId, conversationId: convId });
  await flush(150);

  sockA.close();
  await flush(500);

  const call = await prisma.call.findUnique({ where: { id: callId } });
  expect(call?.status).toBe('ended');
  expect(call?.endedAt).toBeTruthy();
});

test('a LiveKit group call is not ended by a participant leaving', async () => {
  const started = waitForEvent<{ callId: string }>(sockB, 'groupcall:incoming');
  sockA.emit('groupcall:start', { conversationId: convId, media: 'video', mode: 'livekit' });
  const { callId } = await started;

  // Peserta kedua keluar duluan: server tidak boleh menutup Call LiveKit,
  // karena server tidak tahu siapa saja yang masih ada di room SFU.
  sockB.emit('groupcall:leave', { callId });
  await flush(300);

  const stillRunning = await prisma.call.findUnique({ where: { id: callId } });
  expect(stillRunning?.status).toBe('ongoing');

  // Pembuat panggilan yang keluar mengakhirinya.
  sockA.emit('groupcall:leave', { callId });
  await flush(300);

  const call = await prisma.call.findUnique({ where: { id: callId } });
  expect(call?.status).toBe('ended');
});

test('groupcall:start is refused for a conversation you are not in', async () => {
  const outsider = await registerUser(app, 'grpd', 'grpd@example.com', 'rahasia123');
  const sockD = await connectClient(server.port, outsider.token);

  const events: unknown[] = [];
  sockB.on('groupcall:incoming', (p) => events.push(p));
  sockD.emit('groupcall:start', { conversationId: convId, media: 'audio' });
  await flush(200);

  expect(events).toEqual([]);
  sockD.close();
});
