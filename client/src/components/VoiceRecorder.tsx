import { useEffect, useRef, useState } from 'react';

export interface RecordedAudio {
  blob: Blob;
  duration: number;
  mimeType: string;
  /** URL sementara untuk diputar sebelum dikirim. */
  previewUrl: string;
}

interface Props {
  onSend: (audio: RecordedAudio) => Promise<void>;
  onCancel: () => void;
}

const MAX_SECONDS = 120;

/** Pilih format yang didukung browser. Chrome/Edge: webm/opus, Safari: mp4. */
function pickMimeType(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function fmt(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function VoiceRecorder({ onSend, onCancel }: Props) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<RecordedAudio | null>(null);
  const [sending, setSending] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);

  function stopTracks() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      startedAtRef.current = Date.now();

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const duration = (Date.now() - startedAtRef.current) / 1000;
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        setRecorded({ blob, duration, mimeType: type, previewUrl: URL.createObjectURL(blob) });
        stopTracks();
      };

      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - startedAtRef.current) / 1000;
        setSeconds(elapsed);
        if (elapsed >= MAX_SECONDS) stop();
      }, 200);
    } catch (err) {
      const name = (err as DOMException)?.name;
      setError(
        name === 'NotAllowedError'
          ? 'Izin mikrofon ditolak. Klik ikon kunci di address bar lalu izinkan mikrofon.'
          : 'Tidak bisa mengakses mikrofon. Pastikan perangkat punya mikrofon dan halaman dibuka di localhost/HTTPS.'
      );
    }
  }

  function stop() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function discard() {
    if (recorded) URL.revokeObjectURL(recorded.previewUrl);
    setRecorded(null);
    setSeconds(0);
    onCancel();
  }

  async function send() {
    if (!recorded) return;
    setSending(true);
    setError(null);
    try {
      await onSend(recorded);
      URL.revokeObjectURL(recorded.previewUrl);
      setRecorded(null);
      setSeconds(0);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  useEffect(() => () => stopTracks(), []);

  return (
    <div className="recorder">
      {!recorded && !recording && (
        <>
          <button className="btn-primary" onClick={start}>
            🎤 Mulai rekam
          </button>
          <button className="btn-ghost" onClick={onCancel}>
            Batal
          </button>
        </>
      )}

      {recording && (
        <>
          <span className="recording-dot" />
          <span className="recording-time">Merekam… {fmt(seconds)}</span>
          <button className="btn-primary" onClick={stop}>
            ⏹ Selesai
          </button>
          <button className="btn-ghost" onClick={discard}>
            Batal
          </button>
        </>
      )}

      {recorded && (
        <>
          <audio controls src={recorded.previewUrl} className="recorder-preview" />
          <span className="muted">{fmt(recorded.duration)}</span>
          <button className="btn-primary" onClick={send} disabled={sending}>
            {sending ? 'Mengirim…' : 'Kirim'}
          </button>
          <button className="btn-ghost" onClick={discard} disabled={sending}>
            Ulangi
          </button>
        </>
      )}

      {error && <span className="form-error recorder-error">{error}</span>}
    </div>
  );
}
