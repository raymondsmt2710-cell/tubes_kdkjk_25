import { useEffect, useRef } from 'react';

/**
 * Memutar audio dari stream lawan bicara.
 *
 * Kenapa komponen terpisah: elemen <video> tidak bisa diandalkan untuk memutar
 * audio pada panggilan suara (tidak ada video track -> sebagian browser tidak
 * memutar audio sama sekali). Karena itu audio selalu diputar lewat <audio>
 * tersendiri, terpisah dari elemen video.
 */
export function RemoteAudio({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    el.srcObject = stream;
    if (stream) {
      // Autoplay bisa diblokir; panggilan diawali klik pengguna sehingga biasanya diizinkan.
      void el.play().catch((err) => {
        console.warn('audio lawan bicara gagal diputar otomatis:', err?.name);
      });
    }

    return () => {
      el.srcObject = null;
    };
  }, [stream]);

  // hidden tapi tetap di DOM: elemen display:none bisa membuat browser tidak memutar audio.
  return <audio ref={ref} autoPlay playsInline style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />;
}
