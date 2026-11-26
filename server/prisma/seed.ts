import bcrypt from 'bcryptjs';
import { prisma } from '../src/prisma';

const PASSWORD = 'rahasia123';

async function main(): Promise<void> {
  const hash = await bcrypt.hash(PASSWORD, 10);

  const ani = await prisma.user.upsert({
    where: { email: 'ani@example.com' },
    update: {},
    create: { username: 'ani', email: 'ani@example.com', password: hash },
  });
  const budi = await prisma.user.upsert({
    where: { email: 'budi@example.com' },
    update: {},
    create: { username: 'budi', email: 'budi@example.com', password: hash },
  });
  const citra = await prisma.user.upsert({
    where: { email: 'citra@example.com' },
    update: {},
    create: { username: 'citra', email: 'citra@example.com', password: hash },
  });

  // Chat pribadi ani <-> budi, hanya dibuat sekali.
  const existingPrivate = await prisma.conversation.findFirst({
    where: { type: 'PRIVATE', members: { some: { userId: ani.id } } },
  });

  if (!existingPrivate) {
    const conv = await prisma.conversation.create({
      data: {
        type: 'PRIVATE',
        members: { create: [{ userId: ani.id }, { userId: budi.id }] },
      },
    });

    await prisma.message.createMany({
      data: [
        { conversationId: conv.id, senderId: ani.id, content: 'Halo Budi, sudah baca PDF tutorialnya?' },
        { conversationId: conv.id, senderId: budi.id, content: 'Sudah, arsitekturnya menarik.' },
        { conversationId: conv.id, senderId: ani.id, content: 'Nanti kita coba panggilan video-nya ya.' },
      ],
    });
  }

  // Grup untuk tiga user.
  const existingGroup = await prisma.conversation.findFirst({
    where: { type: 'GROUP', name: 'Tim Tubes' },
  });

  if (!existingGroup) {
    const group = await prisma.conversation.create({
      data: {
        type: 'GROUP',
        name: 'Tim Tubes',
        members: {
          create: [
            { userId: ani.id, role: 'admin' },
            { userId: budi.id },
            { userId: citra.id },
          ],
        },
      },
    });

    await prisma.message.create({
      data: {
        conversationId: group.id,
        senderId: ani.id,
        content: 'Selamat datang di grup Tim Tubes!',
      },
    });
  }

  console.log(`Seed selesai: ani, budi, citra (password: ${PASSWORD})`);
}

main()
  .catch((err) => {
    console.error('Seed gagal:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
