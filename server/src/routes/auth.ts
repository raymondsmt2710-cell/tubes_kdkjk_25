import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../prisma';
import { signToken } from '../auth/token';
import { requireAuth } from '../auth/middleware';

export const authRouter = Router();

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username minimal 3 karakter')
    .max(30, 'Username maksimal 30 karakter'),
  email: z.string().trim().email('Email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { username, email, password } = parsed.data;

    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) return res.status(409).json({ error: 'Email sudah terdaftar' });

    const existingUsername = await prisma.user.findUnique({ where: { username } });
    if (existingUsername) return res.status(409).json({ error: 'Username sudah dipakai' });

    const hash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { username, email, password: hash },
    });

    return res.status(201).json({ id: user.id, username: user.username, email: user.email });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Email atau password salah' });
    }

    const token = signToken(user.id);
    return res.json({
      token,
      user: { id: user.id, username: user.username, email: user.email, avatarUrl: user.avatarUrl },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { id: true, username: true, email: true, avatarUrl: true, lastSeen: true },
    });
    if (!user) return res.status(404).json({ error: 'User tidak ditemukan' });
    return res.json(user);
  } catch (err) {
    next(err);
  }
});

/**
 * Avatar hanya boleh berupa path hasil upload kita sendiri (`/uploads/<file>`).
 * Ini mencegah URL eksternal (pelacakan) dan skema berbahaya seperti `javascript:`.
 */
const avatarSchema = z.object({
  avatarUrl: z
    .string()
    .regex(/^\/uploads\/[A-Za-z0-9._-]+$/, 'Foto profil harus berasal dari unggahan aplikasi')
    .nullable(),
});

authRouter.put('/me', requireAuth, async (req, res, next) => {
  try {
    const parsed = avatarSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const user = await prisma.user.update({
      where: { id: req.userId! },
      data: { avatarUrl: parsed.data.avatarUrl },
      select: { id: true, username: true, email: true, avatarUrl: true },
    });

    return res.json(user);
  } catch (err) {
    next(err);
  }
});
