import { io, type Socket } from 'socket.io-client';

export const SOCKET_URL = 'http://localhost:4000';

let socket: Socket | null = null;

/** Koneksi langsung ke server (bukan lewat proxy) supaya websocket selalu tersedia saat demo. */
export function connectSocket(token: string): Socket {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
  });
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}
