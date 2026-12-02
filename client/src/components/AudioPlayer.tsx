import { useEffect, useRef, useState } from 'react';
import { mediaUrl } from '../lib/api';

/**
 * Pemutar voice note.
 *
 * Kenapa tidak memakai <audio controls> polos:
 *  - Durasi sering tampil 0:00 karena metadata belum termuat saat elemen tampil.
 *    Di sini durasi dari pesan ditampilkan lebih dulu (tidak menunggu metadata).
 *  - Kalau berkas rusak / tidak bisa diputar, dulu tidak ada penjelasan apa pun.
 *    Sekarang muncul pesan yang bisa ditindaklanjuti.
 */
export function AudioPlayer({ url, duration }: { url: string; duration: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  // Bila URL berubah, reset status gagal.
  useEffect(() => {
    setFailed(false);
    setPlaying(false);
  }, [url]);

  function fmt(s: number): string {
    const v = Math.max(0, Math.round(s));
    return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
  }

  async function toggle() {
    const el = ref.current;
    if (!el) return;
    if (el.paused) {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setFailed(true);
      }
    } else {
      el.pause();
      setPlaying(false);
    }
  }

  return (
    <div className="vp">
      <button
        type="button"
        className="vp-play"
        onClick={toggle}
        disabled={failed}
        title={failed ? 'Rekaman tidak bisa diputar' : playing ? 'Jeda' : 'Putar'}
      >
        {failed ? '⚠' : playing ? '⏸' : '▶'}
      </button>

      <div className="vp-body">
        <div className="vp-bar">
          <div className={`vp-fill ${playing ? 'is-playing' : ''}`} />
        </div>
        <div className="vp-meta">
          <span>🎤 Pesan suara</span>
          <span>{fmt(duration)}</span>
        </div>
      </div>

      <audio
        ref={ref}
        src={mediaUrl(url)}
        preload="metadata"
        onEnded={() => setPlaying(false)}
        onError={() => setFailed(true)}
        className="vp-audio"
      />

      {failed && <span className="vp-error">Rekaman ini rusak dan tidak bisa diputar.</span>}
    </div>
  );
}
