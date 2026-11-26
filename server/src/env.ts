import path from 'node:path';
import dotenv from 'dotenv';

// Muat .env dari root repo, lalu dari server/ sebagai cadangan.
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });
dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(
      `Environment variable ${name} belum diisi. Jalankan "npm run setup" di root repo, ` +
        `atau salin .env.example menjadi .env lalu isi nilainya.`
    );
  }
  return value;
}

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  JWT_SECRET: required('JWT_SECRET'),
  DATABASE_URL: process.env.DATABASE_URL ?? 'file:./dev.db',
  LIVEKIT_URL: process.env.LIVEKIT_URL || undefined,
  LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY || undefined,
  LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET || undefined,
};

/** LiveKit hanya dipakai bila ketiga kredensial tersedia. */
export function livekitConfigured(): boolean {
  return Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
}
