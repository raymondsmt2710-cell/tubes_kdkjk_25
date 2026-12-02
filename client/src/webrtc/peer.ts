/**
 * Konfigurasi ICE untuk WebRTC.
 *
 * MASALAH YANG DISELESAIKAN
 * STUN saja tidak cukup. Bila kedua perangkat berada di jaringan berbeda
 * (WiFi kampus vs data seluler, atau NAT simetris), koneksi media gagal:
 * panggilan tampak "tersambung" tetapi sunyi dan tanpa gambar.
 * TURN menyelesaikan itu dengan meneruskan media lewat relay.
 *
 * TENTANG TURN PUBLIK
 * TURN publik gratis (mis. openrelay.metered.ca) sudah TIDAK BERFUNGSI —
 * domainnya kini mengarah ke alamat contoh 192.0.2.1. Sudah diuji di browser
 * dan tidak menghasilkan satu pun kandidat "relay". Karena itu daftar TURN
 * di bawah dikosongkan secara default, dan diisi lewat env bila tersedia.
 *
 * CARA MENGAKTIFKAN TURN (opsional, untuk demo dua jaringan berbeda)
 * 1. Daftar gratis di https://www.metered.ca/stun-turn atau pakai coturn sendiri.
 * 2. Isi di file .env pada folder client:
 *      VITE_TURN_URL=turn:relay-anda:3478
 *      VITE_TURN_USERNAME=user
 *      VITE_TURN_CREDENTIAL=rahasia
 * 3. Restart `npm run dev`.
 * Lihat PANDUAN-PANGGILAN.md untuk cara memeriksa apakah TURN aktif.
 */

/** STUN publik: membuka jalur langsung antar-perangkat. Tidak menyimpan data. */
const STUN: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

function turnFromEnv(): RTCIceServer[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const env = (import.meta as any).env ?? {};
  const raw: string | undefined = env.VITE_TURN_URL;
  if (!raw) return [];

  // Dukung beberapa URL dipisah koma, mis. "turn:x:3478,turn:x:443?transport=tcp"
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((url) => ({
      urls: url,
      username: env.VITE_TURN_USERNAME as string | undefined,
      credential: env.VITE_TURN_CREDENTIAL as string | undefined,
    }));
}

export const ICE_SERVERS: RTCIceServer[] = [...STUN, ...turnFromEnv()];

/** Apakah TURN dikonfigurasi? Dipakai untuk memberi peringatan di UI. */
export const TURN_CONFIGURED = turnFromEnv().length > 0;

export interface PeerHandle {
  pc: RTCPeerConnection;
  close: () => void;
}

interface CreatePeerOptions {
  onIceCandidate: (candidate: RTCIceCandidate) => void;
  onTrack: (stream: MediaStream) => void;
  onConnectionState?: (state: RTCPeerConnectionState) => void;
  /** Dipanggil saat koneksi media gagal, dengan pesan siap tampil. */
  onFailure?: (message: string) => void;
}

/** Buat RTCPeerConnection dengan track lokal terpasang. */
export function createPeer(
  localStream: MediaStream,
  { onIceCandidate, onTrack, onConnectionState, onFailure }: CreatePeerOptions
): PeerHandle {
  const pc = new RTCPeerConnection({
    iceServers: ICE_SERVERS,
    iceCandidatePoolSize: 4,
  });

  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

  pc.onicecandidate = (e) => {
    if (e.candidate) onIceCandidate(e.candidate);
  };

  pc.ontrack = (e) => {
    if (e.streams[0]) onTrack(e.streams[0]);
  };

  pc.onconnectionstatechange = () => {
    onConnectionState?.(pc.connectionState);

    if (pc.connectionState === 'failed') {
      onFailure?.(
        TURN_CONFIGURED
          ? 'Koneksi media gagal meski TURN dikonfigurasi. Jaringan mungkin memblokirnya, atau kredensial TURN salah.'
          : 'Koneksi media gagal: kedua perangkat tidak bisa saling menjangkau. ' +
            'Ini biasa terjadi bila berbeda jaringan dan TURN belum diatur — lihat PANDUAN-PANGGILAN.md. ' +
            'Untuk demo, dua jendela di komputer yang sama selalu berhasil.'
      );
    }
  };

  pc.onicecandidateerror = (e) => {
    const err = e as RTCPeerConnectionIceErrorEvent;
    console.warn(`ICE error ${err.errorCode}: ${err.errorText} (${err.url ?? '-'})`);
  };

  return {
    pc,
    close: () => {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.onicecandidateerror = null;
      pc.close();
    },
  };
}

/**
 * Ambil stream kamera/mikrofon.
 *
 * Bila kamera gagal karena sedang dipakai aplikasi/jendela lain
 * (NotReadableError), panggilan tetap dilanjutkan dengan audio saja
 * alih-alih gagal total — pengalaman yang jauh lebih baik.
 */
export async function getLocalStream(media: 'audio' | 'video'): Promise<MediaStream> {
  if (media === 'audio') {
    return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: { width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch (err) {
    const name = (err as DOMException)?.name;
    if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
      console.warn('Kamera sedang dipakai proses lain, melanjutkan dengan audio saja:', name);
      return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    throw err;
  }
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

/** Ubah kegagalan getUserMedia menjadi pesan yang bisa ditindaklanjuti. */
export function describeMediaError(err: unknown): string {
  const name = (err as DOMException)?.name ?? '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Izin kamera/mikrofon ditolak. Klik ikon kunci di address bar, lalu izinkan kamera dan mikrofon, kemudian muat ulang halaman.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'Tidak ada kamera atau mikrofon yang terdeteksi di perangkat ini.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Kamera/mikrofon sedang dipakai aplikasi lain (Zoom, Teams, OBS). Tutup aplikasi itu lalu coba lagi.';
    case 'SecurityError':
      return 'Kamera hanya bisa dipakai di localhost atau alamat HTTPS. Buka lewat localhost atau tunnel HTTPS.';
    default:
      return (
        'Tidak bisa mengakses kamera/mikrofon' +
        (name ? ` (${name})` : '') +
        '. Pastikan halaman dibuka di localhost atau HTTPS dan izin sudah diberikan.'
      );
  }
}
