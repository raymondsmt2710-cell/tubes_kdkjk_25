import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth } from '../auth/middleware';
import { getMembership } from '../lib/membership';
import { serializeConversation } from '../lib/serialize';

export const conversationsRouter = Router();

const includeShape = {
  members: { include: { user: { select: { id: true, username: true, avatarUrl: true } } } },
  messages: { orderBy: { createdAt: 'desc' as const }, take: 1 },
};

const privateSchema = z.object({ userId: z.string().min(1, 'userId wajib diisi') });
const groupSchema = z.object({
  name: z.string().trim().min(1, 'Nama grup wajib diisi').max(60, 'Nama grup maksimal 60 karakter'),
  memberIds: z.array(z.string()).default([]),
});
const addMemberSchema = z.object({ userId: z.string().min(1, 'userId wajib diisi') });

/** Buat atau ambil kembali chat pribadi dengan userId lain (idempoten). */
conversationsRouter.post('/private', requireAuth, async (req, res, next) => {
  try {
    const parsed = privateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const me = req.userId!;
    const other = parsed.data.userId;

    if (other === me) return res.status(400).json({ error: 'Tidak bisa memulai chat dengan diri sendiri' });

    const otherUser = await prisma.user.findUnique({ where: { id: other } });
    if (!otherUser) return res.status(400).json({ error: 'User tidak ditemukan' });

    const candidates = await prisma.conversation.findMany({
      where: { type: 'PRIVATE', members: { some: { userId: me } } },
      include: includeShape,
    });
    const existing = candidates.find(
      (c) => c.members.length === 2 && c.members.some((m) => m.userId === other)
    );
    if (existing) return res.json(serializeConversation(existing, me));

    const created = await prisma.conversation.create({
      data: {
        type: 'PRIVATE',
        members: { create: [{ userId: me }, { userId: other }] },
      },
      include: includeShape,
    });

    return res.status(200).json(serializeConversation(created, me));
  } catch (err) {
    next(err);
  }
});

/** Buat grup. Pembuat otomatis menjadi admin. */
conversationsRouter.post('/group', requireAuth, async (req, res, next) => {
  try {
    const parsed = groupSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const me = req.userId!;
    const { name, memberIds } = parsed.data;
    const uniqueIds = Array.from(new Set(memberIds.filter((id) => id !== me)));

    if (uniqueIds.length > 0) {
      const found = await prisma.user.count({ where: { id: { in: uniqueIds } } });
      if (found !== uniqueIds.length) {
        return res.status(400).json({ error: 'Sebagian anggota tidak ditemukan' });
      }
    }

    const created = await prisma.conversation.create({
      data: {
        type: 'GROUP',
        name,
        members: {
          create: [{ userId: me, role: 'admin' }, ...uniqueIds.map((userId) => ({ userId }))],
        },
      },
      include: includeShape,
    });

    return res.status(201).json(serializeConversation(created, me));
  } catch (err) {
    next(err);
  }
});

/** Admin menambahkan anggota ke grup. */
conversationsRouter.post('/:id/members', requireAuth, async (req, res, next) => {
  try {
    const parsed = addMemberSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const me = req.userId!;
    const conversationId = req.params.id;

    const membership = await getMembership(me, conversationId);
    if (!membership) return res.status(403).json({ error: 'Anda bukan anggota percakapan ini' });
    if (membership.role !== 'admin') {
      return res.status(403).json({ error: 'Hanya admin yang bisa menambah anggota' });
    }

    const exists = await getMembership(parsed.data.userId, conversationId);
    if (exists) return res.status(409).json({ error: 'User sudah menjadi anggota' });

    const user = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
    if (!user) return res.status(400).json({ error: 'User tidak ditemukan' });

    await prisma.conversationMember.create({
      data: { userId: parsed.data.userId, conversationId },
    });

    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** Daftar percakapan milik user, terbaru lebih dulu. */
conversationsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId!;
    const convs = await prisma.conversation.findMany({
      where: { members: { some: { userId: me } } },
      include: includeShape,
    });

    const summaries = convs
      .map((c) => serializeConversation(c, me))
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

    return res.json(summaries);
  } catch (err) {
    next(err);
  }
});
