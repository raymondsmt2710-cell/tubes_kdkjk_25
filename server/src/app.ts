import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { conversationsRouter } from './routes/conversations';
import { messagesRouter } from './routes/messages';
import { uploadRouter } from './routes/upload';
import { callsRouter } from './routes/calls';
import { livekitRouter } from './routes/livekit';

/**
 * Ekstensi .webm dipetakan ke "video/webm" oleh mime bawaan, padahal berkas itu
 * berisi voice note (hanya audio). Chrome menolak memutar "video" tanpa track
 * video, sehingga pemutar menampilkan 0:00 dan tombol play tidak bereaksi.
 * Karena itu Content-Type-nya ditentukan sendiri di sini.
 */
const MEDIA_CONTENT_TYPES: Record<string, string> = {
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function contentTypeFor(path: string): string | undefined {
  const match = /\.[a-z0-9]+$/i.exec(path);
  return match ? MEDIA_CONTENT_TYPES[match[0].toLowerCase()] : undefined;
}

export function createApp(): Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.use(
    '/uploads',
    express.static('uploads', {
      setHeaders: (res, filePath) => {
        const type = contentTypeFor(filePath);
        if (type) res.setHeader('Content-Type', type);
      },
    })
  );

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
