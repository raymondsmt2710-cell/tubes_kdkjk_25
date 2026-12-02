import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { env } from '../env';
import { prisma } from '../prisma';
import { assertMember } from '../lib/membership';
import { decodeAudio } from '../lib/audio';
import { addSocket, removeSocket } from './presence';

const messageTypeSchema = z.enum(['text', 'image', 'file', 'audio', 'system']);

const sendSchema = z.object({
  conversationId: z.string().min(1),
  type: messageTypeSchema,
  // `.trim()` lalu `min(1)` menolak pesan yang hanya berisi spasi atau baris kosong.
  content: z.string().trim().min(1).max(8000),
  tempId: z.string().optional(),
});

const typingSchema = z.object({
  conversationId: z.string().min(1),
  isTyping: z.boolean(),
});

const readSchema = z.object({
  conversationId: z.string().min(1),
});

type Ack = (payload: Record<string, unknown>) => void;

interface SocketData {
  userId: string;
}

export function registerChatHandlers(io: Server, socket: Socket): void {
  const userId = (socket.data as SocketData).userId;

  socket.on('message:send', async (raw: unknown, ack?: Ack) => {
    let replied = false;
    const respond: Ack = (payload) => {
      if (replied) return;
      replied = true;
      if (typeof ack === 'function') ack(payload);
    };

    try {
      const parsed = sendSchema.safeParse(raw);
      if (!parsed.success) return respond({ error: 'invalid' });

      const { conversationId, type, content, tempId } = parsed.data;

      // Voice note: durasi disimpan bersama URL di dalam `content` (lihat lib/audio.ts).
      // Media tetap harus berasal dari unggahan kita sendiri.
      if (type === 'audio' && !decodeAudio(content)) {
        return respond({ error: 'invalid' });
      }
      if (type === 'image' || type === 'file') {
        if (!/^\/uploads\/[A-Za-z0-9._-]+$/.test(content)) return respond({ error: 'invalid' });
      }

      // Cek ke database, bukan cache koneksi: anggota baru langsung bisa kirim,
      // anggota yang dikeluarkan langsung kehilangan akses.
      if (!(await assertMember(userId, conversationId))) {
        return respond({ error: 'forbidden' });
      }

      const msg = await prisma.message.create({
        data: { conversationId, senderId: userId, type, content },
        include: { sender: { select: { username: true } } },
      });

      const payload = {
        id: msg.id,
        conversationId: msg.conversationId,
        senderId: msg.senderId,
        senderUsername: msg.sender.username,
        type: msg.type,
        content: msg.content,
        createdAt: msg.createdAt,
      };

      io.to(conversationId).emit('message:new', payload);
      respond({ ok: true, id: msg.id, tempId });
    } catch (err) {
      console.error('message:send gagal', err);
      respond({ error: 'failed' });
    }
  });

  socket.on('typing', async (raw: unknown) => {
    const parsed = typingSchema.safeParse(raw);
    if (!parsed.success) return;
    const { conversationId, isTyping } = parsed.data;

    // Tanpa pemeriksaan ini, siapa pun bisa mengirim "sedang mengetik" ke
    // percakapan orang lain bila mengetahui conversationId-nya.
    if (!(await assertMember(userId, conversationId))) return;

    socket.to(conversationId).emit('typing', { conversationId, userId, isTyping });
  });

  socket.on('message:read', async (raw: unknown) => {
    const parsed = readSchema.safeParse(raw);
    if (!parsed.success) return;
    const { conversationId } = parsed.data;

    if (!(await assertMember(userId, conversationId))) return;

    try {
      await prisma.conversationMember.update({
        where: { userId_conversationId: { userId, conversationId } },
        data: { lastReadAt: new Date() },
      });
      socket.to(conversationId).emit('message:read', { conversationId, userId });
    } catch {
      // Anggota mungkin sudah dihapus; abaikan.
    }
  });
}

/** Sambungkan user ke semua room percakapannya + room pribadi `user:<id>`. */
export async function joinUserRooms(socket: Socket, userId: string): Promise<void> {
  socket.join(`user:${userId}`);
  const memberships = await prisma.conversationMember.findMany({
    where: { userId },
    select: { conversationId: true },
  });
  memberships.forEach((m) => socket.join(m.conversationId));
}

export function authenticateHandshake(socket: Socket): string | null {
  const token = (socket.handshake.auth as { token?: string } | undefined)?.token;
  if (!token) return null;
  try {
    const { sub } = jwt.verify(token, env.JWT_SECRET) as { sub: string };
    return sub;
  } catch {
    return null;
  }
}

export { addSocket, removeSocket };
