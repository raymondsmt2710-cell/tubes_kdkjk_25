import { Router } from 'express';
import { prisma } from '../prisma';
import { requireAuth } from '../auth/middleware';

export const usersRouter = Router();

/** Cari user lain berdasarkan username atau email (untuk menambah kontak/anggota grup). */
usersRouter.get('/search', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (q === '') return res.json([]);

    const users = await prisma.user.findMany({
      where: {
        AND: [
          { id: { not: req.userId! } },
          {
            OR: [
              { username: { contains: q } },
              { email: { contains: q } },
            ],
          },
        ],
      },
      take: 20,
      select: { id: true, username: true, email: true, avatarUrl: true },
    });

    return res.json(users);
  } catch (err) {
    next(err);
  }
});
