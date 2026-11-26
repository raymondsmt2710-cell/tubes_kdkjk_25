import { Router } from 'express';
import { AccessToken } from 'livekit-server-sdk';
import { prisma } from '../prisma';
import { requireAuth } from '../auth/middleware';
import { env, livekitConfigured } from '../env';

export const livekitRouter = Router();

/** Client memakai ini untuk memilih jalur: SFU LiveKit atau mesh P2P. */
livekitRouter.get('/config', requireAuth, (_req, res) => {
  return res.json({ mode: livekitConfigured() ? 'livekit' : 'mesh' });
});

/** Terbitkan token LiveKit. Hanya anggota grup yang boleh masuk. */
livekitRouter.post('/:conversationId/token', requireAuth, async (req, res, next) => {
  try {
    const userId = req.userId!;
    const { conversationId } = req.params;

    const member = await prisma.conversationMember.findUnique({
      where: { userId_conversationId: { userId, conversationId } },
    });
    if (!member) return res.status(403).json({ error: 'Anda bukan anggota percakapan ini' });

    if (!livekitConfigured()) {
      return res.status(503).json({ error: 'LiveKit tidak dikonfigurasi' });
    }
    const at = new AccessToken(env.LIVEKIT_API_KEY!, env.LIVEKIT_API_SECRET!, {
      identity: userId,
    });
    at.addGrant({ room: conversationId, roomJoin: true, canPublish: true, canSubscribe: true });

    return res.json({ token: await at.toJwt(), url: env.LIVEKIT_URL });
  } catch (err) {
    next(err);
  }
});
