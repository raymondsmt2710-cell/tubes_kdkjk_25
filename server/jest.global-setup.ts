// Jest globalSetup: jalankan SEKALI sebelum semua test file.
//
// Kenapa di sini dan bukan di beforeEach: `prisma migrate deploy` butuh ~10 detik.
// Kalau dijalankan di dalam hook, timeout hook Jest (20 detik) bisa terlampaui saat
// seluruh suite berjalan berurutan. Di globalSetup tidak ada batas waktu hook.
import { execSync } from 'node:child_process';

export default function globalSetup(): void {
  execSync('npx prisma migrate deploy', {
    cwd: process.cwd(),
    stdio: 'ignore',
    env: { ...process.env, DATABASE_URL: 'file:./test.db' },
  });
}
