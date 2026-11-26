import { env } from '../env';
import { prisma } from '../prisma';

test('env exposes PORT 4000 and non-empty JWT_SECRET', () => {
  expect(env.PORT).toBe(4000);
  expect(env.JWT_SECRET.length).toBeGreaterThan(10);
});

test('prisma client can connect and count users', async () => {
  await expect(prisma.user.count()).resolves.toBeGreaterThanOrEqual(0);
});
