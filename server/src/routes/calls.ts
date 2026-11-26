import { Router } from 'express';
import { prisma } from '../prisma';
import { requireAuth } from '../auth/middleware';

export const callsRouter = Router();

/** Riwayat panggilan milik user. Arah & durasi dihitung, bukan disimpan. */
callsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const me = req.userId!;

    const calls = await prisma.call.findMany({
      where: { conversation: { members: { some: { userId: me } } } },
      orderBy: { startedAt: 'desc' },
      take: 100,
      include: {
        conversation: {
          include: {
            members: {
              include: { user: { select: { id: true, username: true } } },
            },
          },
        },
      },
    });

    return res.json(
      calls.map((call) => {
        const others = call.conversation.members.filter((m) => m.userId !== me);
        const displayName =
          call.conversation.type === 'GROUP'
            ? call.conversation.name ?? 'Grup tanpa nama'
            : others[0]?.user.username ?? 'Tidak diketahui';

        const durationSeconds =
          call.endedAt && call.status !== 'missed'
            ? Math.max(
                0,
                Math.round((call.endedAt.getTime() - call.startedAt.getTime()) / 1000)
              )
            : 0;

        return {
          id: call.id,
          conversationId: call.conversationId,
          displayName,
          media: call.media,
          status: call.status,
          startedAt: call.startedAt,
          endedAt: call.endedAt,
          direction: call.callerId === me ? 'outgoing' : 'incoming',
          durationSeconds,
        };
      })
    );
  } catch (err) {
    next(err);
  }
});
