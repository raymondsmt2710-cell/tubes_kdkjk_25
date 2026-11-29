import { createServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { createApp } from './app';
import { env } from './env';
import { registerSocketHandlers } from './socket';

const app = createApp();
const httpServer = createServer(app);

const io = new SocketServer(httpServer, {
  // Origin dibuka lebar supaya laptop lain di WiFi yang sama bisa tersambung
  // (aplikasi ini hanya untuk demo di jaringan lokal, bukan produksi).
  cors: { origin: true, credentials: true },
});

registerSocketHandlers(io);

// Dengarkan di semua antarmuka (0.0.0.0), bukan hanya localhost,
// agar laptop lain bisa mengakses http://<IP-laptop-server>:4000.
httpServer.listen(env.PORT, '0.0.0.0', () => {
  console.log(`Server berjalan di http://localhost:${env.PORT}`);
  console.log(`Akses dari laptop lain: http://<IP-laptop-ini>:${env.PORT}`);
});
