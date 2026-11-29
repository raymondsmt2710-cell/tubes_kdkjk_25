import { io, type Socket } from 'socket.io-client';

/**
 * Socket.IO disalurkan lewat origin halaman yang sama (proxy Vite di dev,
 * atau tunnel HTTPS saat demo beda jaringan). Ini penting karena:
 *  - di `localhost` port 4000 terbuka, tapi
 *  - lewat tunnel (ngrok/cloudflared) hanya SATU port yang diekspos, jadi
 *    koneksi ke :4000 akan gagal.
 * Dengan memakai origin yang sama, websocket ikut ter-proxy dan tetap
 * memakai HTTPS/WSS sehingga kamera & mikrofon tidak diblokir browser.
 */
export const SOCKET_URL = window.location.origin;

let socket: Socket | null = null;

/** Koneksi lewat origin yang sama dengan halaman, di-proxy ke server Socket.IO. */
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
