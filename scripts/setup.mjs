// Menyalin .env.example -> .env bila belum ada, lalu menyiapkan database.
// Dipakai oleh `npm run setup`. Tidak menyentuh file .env yang sudah ada.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const serverDir = resolve(root, 'server');

function copyEnvIfMissing(from, to) {
  if (existsSync(to)) {
    console.log(`OK  ${to.split(/[\\/]/).slice(-2).join('/')} sudah ada, tidak diubah`);
    return;
  }
  copyFileSync(from, to);
  console.log(`OK  ${to.split(/[\\/]/).slice(-2).join('/')} dibuat dari .env.example`);
}

copyEnvIfMissing(resolve(root, '.env.example'), resolve(root, '.env'));
copyEnvIfMissing(resolve(root, '.env.example'), resolve(serverDir, '.env'));

const steps = [
  ['prisma generate', ['npx', ['prisma', 'generate']]],
  ['prisma migrate deploy', ['npx', ['prisma', 'migrate', 'deploy']]],
  ['seed', ['npm', ['run', 'seed']]],
];

for (const [label, [cmd, args]] of steps) {
  console.log(`\n==> ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: serverDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\nGAGAL pada langkah: ${label}`);
    process.exit(result.status ?? 1);
  }
}

console.log('\nSetup selesai. Jalankan: npm run dev');
