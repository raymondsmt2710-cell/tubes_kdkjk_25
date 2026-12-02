import { useEffect, useRef, useState } from 'react';
import { useCall } from '../store/call';
import { useChat } from '../store/chat';
import { useAuth } from '../store/auth';
import { Avatar } from './Avatar';
import { RemoteAudio } from './RemoteAudio';
import { formatDuration } from '../lib/format';

/** Video tile: srcObject harus dipasang lewat ref, bukan prop (React tidak bisa diff MediaStream). */
export function VideoTile({
  stream,
  muted,
  className,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) void el.play().catch(() => undefined);
    return () => {
      el.srcObject = null;
    };
  }, [stream]);

  return <video ref={ref} className={className} autoPlay playsInline muted={muted} />;
}

export function CallOverlay() {
  const { call, localStream, remoteStream, micOn, camOn, toggleMic, toggleCam, hangup, error } = useCall();
  const [elapsed, setElapsed] = useState(0);
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const conversations = useChat((s) => s.conversations);
  const me = useAuth((s) => s.user);

  const peer = conversations.flatMap((c) => c.members).find((m) => m.id === call?.peerId);

  useEffect(() => {
    if (!call) return;
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - call.startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [call]);

  if (!call) return null;

  const isVideo = call.media === 'video';

  return (
    <div className={`call-screen ${isVideo ? 'video' : 'audio'}`}>
      {/* PENTING: audio lawan bicara harus diputar lewat elemen <audio> tersendiri.
          Elemen <video> tidak bisa diandalkan untuk memutar audio pada panggilan suara. */}
      <RemoteAudio stream={remoteStream} />

      {isVideo ? (
        <>
          <VideoTile stream={remoteStream} className="remote-video" />
          <VideoTile stream={localStream} muted className="local-video" />
        </>
      ) : (
        <div className="audio-body">
          <Avatar name={peer?.username ?? 'Panggilan'} size={120} />
          <h2>{peer?.username ?? 'Panggilan'}</h2>
          <p className="call-subtitle">
            {call.connected ? formatDuration(elapsed) : 'Menghubungkan…'}
          </p>
        </div>
      )}

      {isVideo && (
        <div className="call-top">
          <strong>{peer?.username ?? 'Panggilan'}</strong>
          <span>{call.connected ? formatDuration(elapsed) : 'Menghubungkan…'}</span>
        </div>
      )}

      {error && (
        <div className="call-error">
          <p>{error}</p>
          <button className="btn-ghost small" onClick={() => setShowDiagnostic((v) => !v)}>
            {showDiagnostic ? 'Sembunyikan' : 'Cara memperbaiki'}
          </button>
          {showDiagnostic && (
            <ol className="diagnostic">
              <li>Pastikan halaman dibuka di <code>localhost</code> atau <code>https://</code>.</li>
              <li>Klik ikon 🔒 di address bar → izinkan kamera &amp; mikrofon.</li>
              <li>Tutup aplikasi lain yang memakai kamera (Zoom, Teams, OBS).</li>
              <li>Untuk dua perangkat berbeda jaringan, koneksi media butuh TURN — sudah dikonfigurasi, tapi jaringan kantor/kampus tertentu bisa memblokirnya.</li>
              <li>Cara paling pasti untuk demo: dua jendela di komputer yang sama.</li>
            </ol>
          )}
        </div>
      )}

      <div className="call-controls">
        <button className={`round-btn ${micOn ? '' : 'off'}`} onClick={toggleMic} title={micOn ? 'Matikan mikrofon' : 'Nyalakan mikrofon'}>
          {micOn ? '🎤' : '🔇'}
        </button>
        {isVideo && (
          <button className={`round-btn ${camOn ? '' : 'off'}`} onClick={toggleCam} title={camOn ? 'Matikan kamera' : 'Nyalakan kamera'}>
            {camOn ? '📹' : '🚫'}
          </button>
        )}
        <button className="round-btn danger" onClick={hangup} title="Tutup">
          ✕
        </button>
      </div>

      {!isVideo && <span className="sr-only">{me?.username}</span>}
    </div>
  );
}
