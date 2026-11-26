import { prisma } from '../prisma';

/** Apakah user adalah anggota percakapan ini? */
export async function assertMember(userId: string, conversationId: string): Promise<boolean> {
  const member = await prisma.conversationMember.findUnique({
    where: { userId_conversationId: { userId, conversationId } },
  });
  return Boolean(member);
}

/** Ambil baris keanggotaan lengkap (untuk mengecek peran admin). */
export async function getMembership(userId: string, conversationId: string) {
  return prisma.conversationMember.findUnique({
    where: { userId_conversationId: { userId, conversationId } },
  });
}
