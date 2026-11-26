import { createServer, type Server as HttpServer } from 'node:http';
import type { Express } from 'express';
import { Server as SocketServer } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { prisma } from '../prisma';
import { registerSocketHandlers } from '../socket';

export interface TestServer {
  httpServer: HttpServer;
  io: SocketServer;
  port: number;
  close: () => Promise<void>;
}

/** Server HTTP + Socket.IO di port acak, untuk diuji dengan socket.io-client. */
export async function createTestServer(app: Express): Promise<TestServer> {
  const httpServer = createServer(app);
  const io = new SocketServer(httpServer, { cors: { origin: '*' } });
  registerSocketHandlers(io);

  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const address = httpServer.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  return {
    httpServer,
    io,
    port,
    close: async () => {
      io.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    },
  };
}

/** Hubungkan client lalu tunggu event `connect`. */
export function connectClient(port: number, token: string): Promise<ClientSocket> {
  const socket = ioClient(`http://localhost:${port}`, {
    auth: { token },
    transports: ['websocket'],
    forceNew: true,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout menunggu connect')), 5000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

/** Tunggu satu event, dengan batas waktu supaya test tidak menggantung. */
export function waitForEvent<T = unknown>(socket: ClientSocket, event: string, ms = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout menunggu event ${event}`)), ms);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

/** Kirim event dan tunggu ack, dengan batas waktu supaya test tidak menggantung. */
export function emitWithAck<T = unknown>(
  socket: ClientSocket,
  event: string,
  payload: unknown,
  ms = 5000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`timeout menunggu ack ${event} (socket connected: ${socket.connected})`)),
      ms
    );
    socket.emit(event, payload, (ack: T) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

/** Beri kesempatan event socket lain diproses. */
export function flush(ms = 150): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function cleanupSockets(...sockets: (ClientSocket | undefined)[]): Promise<void> {
  for (const s of sockets) s?.close();
  await flush(100);
  await prisma.$disconnect();
}
