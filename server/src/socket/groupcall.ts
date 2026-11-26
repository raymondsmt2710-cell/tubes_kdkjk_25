import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { prisma } from '../prisma';
import { assertMember } from '../lib/membership';

const startSchema = z.object({
  conversationId: z.string().min(1),
  media: z.enum(['audio', 'video']),
});

const joinSchema = z.object({
  callId: z.string().min(1),
  conversationId: z.string().min(1),
});

const signalSchema = z.object({
  callId: z.string().min(1),
  toUserId: z.string().min(1),
  data: z.unknown(),
});

const callRefSchema = z.object({ callId: z.string().min(1) });

/** Peserta mesh per callId. Dipakai hanya untuk jalur mesh (tanpa LiveKit). */
const meshParticipants = new Map<string, Set<string>>();

/** Panggilan grup yang masih berjalan, untuk dibersihkan saat proses berakhir. */
const activeGroupCalls = new Set<string>();

export function registerGroupCallHandlers(io: Server, socket: Socket): void {
  const userId = socket.data.userId as string;

  socket.on('groupcall:start', async (raw: unknown) => {
    const parsed = startSchema.safeParse(raw);
    if (!parsed.success) return;
    const { conversationId, media } = parsed.data;

    if (!(await assertMember(userId, conversationId))) return;

    try {
      const call = await prisma.call.create({
        data: { conversationId, callerId: userId, media, status: 'ongoing' },
      });
      activeGroupCalls.add(call.id);

      io.to(conversationId).emit('groupcall:incoming', {
        callId: call.id,
        conversationId,
        fromUserId: userId,
        media,
      });
    } catch (err) {
      console.error('groupcall:start gagal', err);
    }
  });

  socket.on('groupcall:join', async (raw: unknown) => {
    const parsed = joinSchema.safeParse(raw);
    if (!parsed.success) return;
    const { callId, conversationId } = parsed.data;

    if (!(await assertMember(userId, conversationId))) return;

    const peers = Array.from(meshParticipants.get(callId) ?? new Set<string>());
    const set = meshParticipants.get(callId) ?? new Set<string>();
    set.add(userId);
    meshParticipants.set(callId, set);

    socket.join(`groupcall:${callId}`);
    socket.emit('groupcall:joined', { callId, peers });
    socket.to(`groupcall:${callId}`).emit('groupcall:peer_joined', { callId, userId });
  });

  socket.on('groupcall:signal', (raw: unknown) => {
    const parsed = signalSchema.safeParse(raw);
    if (!parsed.success) return;
    const { callId, toUserId, data } = parsed.data;

    io.to(`user:${toUserId}`).emit('groupcall:signal', { callId, fromUserId: userId, data });
  });

  socket.on('groupcall:leave', async (raw: unknown) => {
    const parsed = callRefSchema.safeParse(raw);
    if (!parsed.success) return;
    const { callId } = parsed.data;

    const set = meshParticipants.get(callId);
    set?.delete(userId);

    // Beri tahu peer SEBELUM keluar room; setelah leave, socket.to() tidak lagi menjangkau mereka.
    socket.to(`groupcall:${callId}`).emit('groupcall:peer_left', { callId, userId });
    socket.leave(`groupcall:${callId}`);

    if (!set || set.size === 0) {
      meshParticipants.delete(callId);
      activeGroupCalls.delete(callId);
      try {
        await prisma.call.update({
          where: { id: callId },
          data: { status: 'ended', endedAt: new Date() },
        });
      } catch {
        // Panggilan sudah tidak ada; abaikan.
      }
    }
  });
}

/** Dipakai test agar tiap file mulai bersih. */
export function resetGroupCalls(): void {
  meshParticipants.clear();
  activeGroupCalls.clear();
}
