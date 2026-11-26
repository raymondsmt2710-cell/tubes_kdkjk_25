import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../app';
import { prisma } from '../prisma';

/** Hapus seluruh data uji. Urutan penting karena ada foreign key. */
export async function resetDb(): Promise<void> {
  await prisma.call.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversationMember.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.user.deleteMany();
}

export function createTestApp(): Express {
  return createApp();
}

export interface TestUser {
  token: string;
  user: { id: string; username: string; email: string };
}

/** Daftarkan lalu login satu user uji. */
export async function registerUser(
  app: Express,
  username: string,
  email: string,
  password: string
): Promise<TestUser> {
  await request(app).post('/api/auth/register').send({ username, email, password });
  const login = await request(app).post('/api/auth/login').send({ email, password });
  return { token: login.body.token, user: login.body.user };
}
