import { io, type Socket } from 'socket.io-client';

/**
 * Socket.IO mendengarkan di port 4000, berbeda dari port halaman (5173).
 * Memakai `window.location.hostname` membuatnya tetap benar di `localhost`
 * maupun saat dibuka dari laptop lain lewat IP LAN, tanpa perlu diubah manual.
 */
export const SOCKET_URL = `${window.location.protocol}//${window.location.hostname}:4000`;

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
