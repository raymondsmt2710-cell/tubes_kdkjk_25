/**
 * Presence: siapa yang sedang online.
 *
 * Untuk demo satu proses, cukup Map di memori. Bila REDIS_URL diisi,
 * pemanggil dapat menggantinya dengan implementasi Redis tanpa mengubah
 * antarmuka ini (lihat dokumentasi di README).
 */
const socketsByUser = new Map<string, Set<string>>();

export function addSocket(userId: string, socketId: string): void {
  const set = socketsByUser.get(userId) ?? new Set<string>();
  set.add(socketId);
  socketsByUser.set(userId, set);
}

/** Hapus satu socket. Mengembalikan true bila user sudah tidak punya socket tersisa. */
export function removeSocket(userId: string, socketId: string): boolean {
  const set = socketsByUser.get(userId);
  if (!set) return true;
  set.delete(socketId);
  if (set.size === 0) {
    socketsByUser.delete(userId);
    return true;
  }
  return false;
}

export function isOnline(userId: string): boolean {
  return (socketsByUser.get(userId)?.size ?? 0) > 0;
}

export function onlineUsers(): string[] {
  return Array.from(socketsByUser.keys());
}

/** Dipakai test agar setiap file test mulai dari keadaan bersih. */
export function resetPresence(): void {
  socketsByUser.clear();
}
