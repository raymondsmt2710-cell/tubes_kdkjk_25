import type { Server } from 'socket.io';
import { prisma } from '../prisma';
import { addSocket, removeSocket } from './presence';
import { authenticateHandshake, joinUserRooms, registerChatHandlers } from './chat';
import { registerCallHandlers } from './calls';

export function registerSocketHandlers(io: Server): void {
  io.use((socket, next) => {
    const userId = authenticateHandshake(socket);
    if (!userId) return next(new Error('unauthorized'));
    socket.data.userId = userId;
    next();
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId as string;

    await joinUserRooms(socket, userId);
    addSocket(userId, socket.id);
    socket.broadcast.emit('presence', { userId, online: true });

    registerChatHandlers(io, socket);
    registerCallHandlers(io, socket);

    socket.on('disconnect', async () => {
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
