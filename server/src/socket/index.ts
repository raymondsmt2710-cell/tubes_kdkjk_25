import type { Server } from 'socket.io';
import { prisma } from '../prisma';
import { addSocket, removeSocket } from './presence';
import { authenticateHandshake, joinUserRooms, registerChatHandlers } from './chat';
import { registerCallHandlers } from './calls';
import { registerGroupCallHandlers, leaveAllGroupCalls } from './groupcall';

export function registerSocketHandlers(io: Server): void {
  io.use((socket, next) => {
    const userId = authenticateHandshake(socket);
    if (!userId) return next(new Error('unauthorized'));
    socket.data.userId = userId;
    next();
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId as string;

    // Handler dipasang SEBELUM await apa pun. Kalau dipasang setelah `await`,
    // client yang langsung mengirim pesan tepat saat 'connect' kehilangan event.
    registerChatHandlers(io, socket);
    registerCallHandlers(io, socket);
    registerGroupCallHandlers(io, socket);

    await joinUserRooms(socket, userId);
    addSocket(userId, socket.id);
    socket.broadcast.emit('presence', { userId, online: true });

    socket.on('disconnect', async () => {
      // Peserta yang menutup tab harus keluar dari panggilan grup, bukan hanya dari presence.
      try {
        await leaveAllGroupCalls(io, socket, userId);
      } catch (err) {
        console.error('gagal keluar dari panggilan grup saat disconnect', err);
      }

      const wentOffline = removeSocket(userId, socket.id);
      if (wentOffline) {
        try {
          await prisma.user.update({ where: { id: userId }, data: { lastSeen: new Date() } });
        } catch {
          // User mungkin sudah dihapus; abaikan.
        }
        socket.broadcast.emit('presence', { userId, online: false });
      }
    });
  });
}

export * from './presence';
