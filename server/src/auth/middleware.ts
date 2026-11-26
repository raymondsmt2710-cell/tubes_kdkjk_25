import type { NextFunction, Request, Response } from 'express';
import { verifyToken } from './token';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

/** Verifikasi header `Authorization: Bearer <token>` dan isi req.userId. */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

  if (!token) {
    res.status(401).json({ error: 'Tidak terautentikasi' });
    return;
  }

  try {
    const { sub } = verifyToken(token);
    req.userId = sub;
    next();
  } catch {
    res.status(401).json({ error: 'Tidak terautentikasi' });
  }
}
