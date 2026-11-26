import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { requireAuth } from '../auth/middleware';

export const uploadRouter = Router();

const UPLOAD_DIR = join(process.cwd(), 'uploads');
if (!existsSync(UPLOAD_DIR)) mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_SIZE = 25 * 1024 * 1024;
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    // Ekstensi disanitasi: hanya huruf/angka, maksimal 10 karakter.
    const raw = extname(file.originalname).toLowerCase();
    const ext = /^\.[a-z0-9]{1,10}$/.test(raw) ? raw : '';
    cb(null, `${randomUUID()}${ext}`);
  },
});

const upload = multer({ storage, limits: { fileSize: MAX_SIZE } });

// requireAuth dipasang lebih dulu supaya request tanpa token tidak pernah menulis file.
uploadRouter.post('/', requireAuth, (req: Request, res: Response, next: NextFunction) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'Ukuran file maksimal 25 MB' });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) return next(err);

    const file = req.file;
    if (!file) return res.status(400).json({ error: 'File tidak ditemukan' });

    const ext = extname(file.filename).toLowerCase();
    return res.status(201).json({
      url: `/uploads/${file.filename}`,
      type: IMAGE_EXT.has(ext) ? 'image' : 'file',
      size: file.size,
      name: file.originalname,
    });
  });
});
