import { Router } from 'express';
import { prisma } from '../prisma';
import { requireAuth } from '../auth/middleware';
import { assertMember } from '../lib/membership';

export const messagesRouter = Router({ mergeParams: true });

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 50;

/** Riwayat pesan, terbaru lebih dulu, dengan cursor `before` (ISO timestamp). */
messagesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId!;
    const conversationId = req.params.id;

    if (!(await assertMember(me, conversationId))) {
      return res.status(403).json({ error: 'Anda bukan anggota percakapan ini' });
    }

    const rawLimit = Number(req.query.limit ?? DEFAULT_LIMIT);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, MAX_LIMIT) : DEFAULT_LIMIT;

    const beforeRaw = req.query.before;
    let before: Date | undefined;
    if (typeof beforeRaw === 'string' && beforeRaw !== '') {
      before = new Date(beforeRaw);
      if (Number.isNaN(before.getTime())) {
        return res.status(400).json({ error: 'Parameter before tidak valid' });
      }
    }

    const messages = await prisma.message.findMany({
      where: {
        conversationId,
        ...(before ? { createdAt: { lt: before } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { sender: { select: { username: true } } },
    });

    return res.json(
      messages.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        senderId: m.senderId,
        senderUsername: m.sender.username,
        type: m.type,
        content: m.content,
        createdAt: m.createdAt,
      }))
    );
  } catch (err) {
    next(err);
  }
});
