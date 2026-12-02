import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { prisma } from '../prisma';

const inviteSchema = z.object({
  toUserId: z.string().min(1),
  conversationId: z.string().min(1),
  media: z.enum(['audio', 'video']),
});

const callRefSchema = z.object({
  callId: z.string().min(1),
  toUserId: z.string().min(1),
});

const signalSchema = z.object({
  toUserId: z.string().min(1),
  data: z.unknown(),
});

/** Panggilan yang masih berdering, beserta timer "tidak dijawab". */
const ringTimers = new Map<string, NodeJS.Timeout>();

const MISSED_AFTER_MS = 30_000;

function clearRingTimer(callId: string): void {
  const timer = ringTimers.get(callId);
  if (timer) {
    clearTimeout(timer);
    ringTimers.delete(callId);
  }
}

async function finishCall(callId: string, status: 'ended' | 'missed'): Promise<void> {
  clearRingTimer(callId);
  try {
    await prisma.call.update({
      where: { id: callId },
      data: { status, endedAt: new Date() },
    });
  } catch {
    // Panggilan sudah tidak ada; abaikan.
  }
}

export function registerCallHandlers(io: Server, socket: Socket): void {
  const userId = socket.data.userId as string;

  socket.on('call:invite', async (raw: unknown, ack?: (payload: { callId?: string; error?: string }) => void) => {
    const parsed = inviteSchema.safeParse(raw);
    if (!parsed.success) return ack?.({ error: 'invalid' });
    const { toUserId, conversationId, media } = parsed.data;

    // Tidak masuk akal menelepon diri sendiri.
    if (toUserId === userId) return ack?.({ error: 'self' });

    try {
      // Kedua pihak harus anggota percakapan yang sama, dan lawan bicaranya
      // harus benar-benar ada di percakapan itu.
      const members = await prisma.conversationMember.findMany({
        where: { conversationId },
        select: { userId: true },
      });
      const memberIds = members.map((m) => m.userId);
      if (!memberIds.includes(userId) || !memberIds.includes(toUserId)) {
        return ack?.({ error: 'forbidden' });
      }

      const call = await prisma.call.create({
        data: { conversationId, callerId: userId, media, status: 'ringing' },
      });

      // Penelepon butuh callId untuk bisa membatalkan panggilan sebelum dijawab.
      ack?.({ callId: call.id });

      io.to(`user:${toUserId}`).emit('call:incoming', {
        callId: call.id,
        fromUserId: userId,
        conversationId,
        media,
      });

      const timer = setTimeout(async () => {
        const current = await prisma.call.findUnique({ where: { id: call.id } });
        if (current?.status === 'ringing') {
          await finishCall(call.id, 'missed');
          io.to(`user:${toUserId}`).emit('call:ended', { callId: call.id });
          io.to(`user:${userId}`).emit('call:ended', { callId: call.id });
        }
        ringTimers.delete(call.id);
      }, MISSED_AFTER_MS);

      // Timer tidak boleh menahan proses tetap hidup saat test selesai.
      if (typeof timer.unref === 'function') timer.unref();
      ringTimers.set(call.id, timer);
    } catch (err) {
      console.error('call:invite gagal', err);
      ack?.({ error: 'failed' });
    }
  });

  socket.on('call:accept', async (raw: unknown) => {
    const parsed = callRefSchema.safeParse(raw);
    if (!parsed.success) return;
    const { callId, toUserId } = parsed.data;

    clearRingTimer(callId);
    try {
      await prisma.call.update({ where: { id: callId }, data: { status: 'ongoing' } });
    } catch {
      return;
    }
    io.to(`user:${toUserId}`).emit('call:accepted', { callId });
  });

  socket.on('call:reject', async (raw: unknown) => {
    const parsed = callRefSchema.safeParse(raw);
    if (!parsed.success) return;
    const { callId, toUserId } = parsed.data;

    // Panggilan yang ditolak dicatat 'missed' agar riwayat menampilkan
    // "Tak terjawab", bukan seolah-olah panggilan berlangsung.
    const current = await prisma.call.findUnique({ where: { id: callId } });
    await finishCall(callId, current?.status === 'ringing' ? 'missed' : 'ended');
    io.to(`user:${toUserId}`).emit('call:rejected', { callId });
  });

  // Relay buta: server tidak membaca isi SDP/candidate.
  socket.on('call:signal', (raw: unknown) => {
    const parsed = signalSchema.safeParse(raw);
    if (!parsed.success) return;
    const { toUserId, data } = parsed.data;
    io.to(`user:${toUserId}`).emit('call:signal', { fromUserId: userId, data });
  });

  socket.on('call:end', async (raw: unknown) => {
    const parsed = callRefSchema.safeParse(raw);
    if (!parsed.success) return;
    const { callId, toUserId } = parsed.data;

    await finishCall(callId, 'ended');
    io.to(`user:${toUserId}`).emit('call:ended', { callId });
  });
}
