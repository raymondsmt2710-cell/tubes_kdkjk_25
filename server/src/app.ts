import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { conversationsRouter } from './routes/conversations';
import { messagesRouter } from './routes/messages';
import { uploadRouter } from './routes/upload';
import { callsRouter } from './routes/calls';
import { livekitRouter } from './routes/livekit';

export function createApp(): Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));
  app.use('/uploads', express.static('uploads'));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/conversations/:id/messages', messagesRouter);
  app.use('/api/upload', uploadRouter);
  app.use('/api/calls', callsRouter);
  app.use('/api/calls', livekitRouter);

  app.use((_req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan' }));

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  });

  return app;
}
