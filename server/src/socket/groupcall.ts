import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { prisma } from '../prisma';
import { assertMember } from '../lib/membership';

const startSchema = z.object({
  conversationId: z.string().min(1),
  media: z.enum(['audio', 'video']),
  mode: z.enum(['mesh', 'livekit']).optional(),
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

/**
 * Mode panggilan grup yang masih berjalan. Penting untuk membedakan jalur:
 * server tidak tahu siapa saja yang ada di room LiveKit, jadi panggilan LiveKit
 * hanya boleh diakhiri oleh pembuatnya — bukan oleh peserta pertama yang keluar.
 */
const activeGroupCalls = new Map<string, { mode: 'mesh' | 'livekit'; callerId: string }>();

export function registerGroupCallHandlers(io: Server, socket: Socket): void {
  const userId = socket.data.userId as string;

  const isMeshCall = (callId: string): boolean => {
    const info = activeGroupCalls.get(callId);
    // Panggilan yang tidak dikenal diperlakukan sebagai mesh agar test lama tetap
    // berperilaku sama; panggilan LiveKit selalu punya entri di activeGroupCalls.
    return info ? info.mode === 'mesh' : true;
  };

  socket.on('groupcall:start', async (raw: unknown) => {
    const parsed = startSchema.safeParse(raw);
    if (!parsed.success) return;
    const { conversationId, media, mode } = parsed.data;

    if (!(await assertMember(userId, conversationId))) return;

    try {
      const call = await prisma.call.create({
        data: { conversationId, callerId: userId, media, status: 'ongoing' },
      });
      activeGroupCalls.set(call.id, { mode: mode ?? 'mesh', callerId: userId });

      io.to(conversationId).emit('groupcall:incoming', {
        callId: call.id,
        conversationId,
        fromUserId: userId,
        media,
        mode: mode ?? 'mesh',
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

    // Jalur LiveKit tidak memakai relay ini.
    if (!isMeshCall(callId)) return;
    // Relay hanya antar peserta yang benar-benar ada di panggilan yang sama.
    const set = meshParticipants.get(callId);
    if (!set?.has(userId) || !set.has(toUserId)) return;

    io.to(`user:${toUserId}`).emit('groupcall:signal', { callId, fromUserId: userId, data });
  });

  socket.on('groupcall:leave', async (raw: unknown) => {
    const parsed = callRefSchema.safeParse(raw);
    if (!parsed.success) return;
    const { callId } = parsed.data;

    await leaveGroupCall(io, socket, callId, userId);
  });
}

/**
 * Keluar dari panggilan grup. Dipakai juga saat socket terputus, supaya
 * peserta yang menutup tab tidak meninggalkan tile beku dan Call yang menggantung.
 */
export async function leaveGroupCall(
  io: Server,
  socket: Socket,
  callId: string,
  userId: string
): Promise<void> {
  const set = meshParticipants.get(callId);
  const wasInMesh = set?.has(userId) ?? false;
  set?.delete(userId);

  // Beri tahu peer SEBELUM keluar room; setelah leave, socket.to() tidak menjangkau mereka.
  if (wasInMesh) {
    socket.to(`groupcall:${callId}`).emit('groupcall:peer_left', { callId, userId });
  }
  socket.leave(`groupcall:${callId}`);

  const info = activeGroupCalls.get(callId);
  if (!info) return;

  // Mesh: panggilan berakhir hanya saat benar-benar tidak ada peserta tersisa.
  // LiveKit: server tidak melacak isi room SFU, jadi hanya pembuat yang mengakhirinya.
  const shouldEnd =
    info.mode === 'livekit' ? info.callerId === userId : !meshParticipants.get(callId)?.size;

  if (!shouldEnd) return;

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

/** Dipakai saat socket terputus: keluarkan user dari semua panggilan grup yang diikutinya. */
export async function leaveAllGroupCalls(io: Server, socket: Socket, userId: string): Promise<void> {
  const callIds = Array.from(meshParticipants.entries())
    .filter(([, set]) => set.has(userId))
    .map(([callId]) => callId);

  for (const callId of callIds) {
    await leaveGroupCall(io, socket, callId, userId);
  }
}

/** Dipakai test agar tiap file mulai bersih. */
export function resetGroupCalls(): void {
  meshParticipants.clear();
  activeGroupCalls.clear();
}
