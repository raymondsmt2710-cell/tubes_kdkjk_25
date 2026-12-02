import { useEffect, useRef } from 'react';
import { useCall } from '../store/call';
import { useChat } from '../store/chat';
import { Avatar } from './Avatar';

export function IncomingCall() {
  const incoming = useCall((s) => s.incoming);
  const accept = useCall((s) => s.accept);
  const reject = useCall((s) => s.reject);
  const conversations = useChat((s) => s.conversations);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const caller = conversations
    .flatMap((c) => c.members)
    .find((m) => m.id === incoming?.fromUserId);

  useEffect(() => {
    if (!incoming) return;
    const el = audioRef.current;
    if (!el) return;
    el.loop = true;
    el.volume = 0.4;
    // Autoplay bisa diblokir browser; abaikan kegagalan, layar tetap tampil.
    void el.play().catch(() => undefined);
    return () => {
      el.pause();
      el.currentTime = 0;
    };
  }, [incoming]);

  if (!incoming) return null;

  return (
    <div className="call-screen incoming">
      <audio ref={audioRef} src="/ringtone.wav" preload="auto" />
      <div className="incoming-body">
        <Avatar name={caller?.username ?? 'Penelepon'} size={110} src={caller?.avatarUrl} />
        <h2>{caller?.username ?? 'Penelepon'}</h2>
        <p className="call-subtitle">
          {incoming.media === 'video' ? 'Panggilan video masuk' : 'Telepon masuk'}
        </p>
      </div>
      <div className="incoming-actions">
        <button className="round-btn danger" onClick={reject} title="Tolak">
          âœ•
        </button>
        <button className="round-btn success" onClick={() => void accept()} title="Terima">
          ðŸ“ž
        </button>
      </div>
    </div>
  );
}

