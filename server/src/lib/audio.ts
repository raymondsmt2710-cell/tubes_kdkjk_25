import { z } from 'zod';

/**
 * Pesan voice note disimpan pada kolom `content` yang sama dengan tipe lain.
 *
 * Skema database mengikuti PDF apa adanya (tanpa kolom durasi), jadi durasi
 * disimpan sebagai JSON di dalam `content`:
 *   { "url": "/uploads/abc.webm", "duration": 7.4 }
 * Format lama (string URL saja) tetap didukung saat membaca.
 */
export interface AudioPayload {
  url: string;
  duration: number;
}

const audioJsonSchema = z.object({
  url: z.string().regex(/^\/uploads\/[A-Za-z0-9._-]+$/),
  duration: z.number().min(0).max(600),
});

export function encodeAudio(payload: AudioPayload): string {
  return JSON.stringify({ url: payload.url, duration: Math.round(payload.duration * 10) / 10 });
}

/** Baca payload audio; mengembalikan null bila tidak valid. */
export function decodeAudio(content: string): AudioPayload | null {
  try {
    const parsed = JSON.parse(content);
    const result = audioJsonSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    // Format lama: content berisi URL langsung tanpa durasi.
    if (/^\/uploads\/[A-Za-z0-9._-]+$/.test(content)) return { url: content, duration: 0 };
    return null;
  }
}

/** Format detik menjadi "0:07". */
export function formatAudioDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
