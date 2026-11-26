import request from 'supertest';
import type { Express } from 'express';
import { spawnSync } from 'node:child_process';
import { createApp } from '../app';
import { prisma } from '../prisma';

let schemaReady = false;

/**
 * Pastikan database test punya tabel. Dijalankan sekali per proses test,
 * supaya `npm test` bekerja di clone bersih tanpa langkah manual.
 */
async function ensureTestSchema(): Promise<void> {
  if (schemaReady) return;
  try {
    await prisma.user.count();
    schemaReady = true;
    return;
  } catch {
    const result = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
      cwd: process.cwd(),
      shell: process.platform === 'win32',
      encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: 'file:./test.db' },
    });
    if (result.status !== 0) {
      throw new Error(`Gagal menyiapkan database test:\n${result.stdout}\n${result.stderr}`);
    }
    schemaReady = true;
  }
}

/** Hapus seluruh data uji. Urutan penting karena ada foreign key. */
export async function resetDb(): Promise<void> {
  await ensureTestSchema();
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

/** Daftarkan lalu login satu user uji. Melempar error bila salah satu langkah gagal. */
export async function registerUser(
  app: Express,
  username: string,
  email: string,
  password: string
): Promise<TestUser> {
  const register = await request(app).post('/api/auth/register').send({ username, email, password });
  if (register.status !== 201) {
    throw new Error(
      `registerUser gagal untuk ${username}: ${register.status} ${JSON.stringify(register.body)}`
    );
  }
  const login = await request(app).post('/api/auth/login').send({ email, password });
  if (login.status !== 200) {
    throw new Error(
      `login gagal untuk ${username}: ${login.status} ${JSON.stringify(login.body)}`
    );
  }
  return { token: login.body.token, user: login.body.user };
}
