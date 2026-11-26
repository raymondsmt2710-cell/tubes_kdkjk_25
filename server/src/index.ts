import { createServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { createApp } from './app';
import { env } from './env';
import { registerSocketHandlers } from './socket';

const app = createApp();
const httpServer = createServer(app);

const io = new SocketServer(httpServer, {
  cors: { origin: 'http://localhost:5173', credentials: true },
});

registerSocketHandlers(io);

httpServer.listen(env.PORT, () => {
  console.log(`Server berjalan di http://localhost:${env.PORT}`);
});
