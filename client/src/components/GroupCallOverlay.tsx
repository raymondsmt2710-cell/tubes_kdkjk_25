import { useEffect, useState } from 'react';
import { useCall } from '../store/call';
import { useChat } from '../store/chat';
import { Avatar } from './Avatar';
import { VideoTile } from './CallOverlay';
import { RemoteAudio } from './RemoteAudio';
import { formatDuration } from '../lib/format';

export function GroupCallOverlay() {
  const { groupCall, localStream, micOn, camOn, toggleMic, toggleCam, leaveGroupCall, error } = useCall();
  const conversations = useChat((s) => s.conversations);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!groupCall) return null;

  const conversation = conversations.find((c) => c.id === groupCall.conversationId);
  const participants = groupCall.participants;
  const count = participants.length;
  const gridClass = count === 1 ? 'grid-1' : count === 2 ? 'grid-2' : count <= 4 ? 'grid-4' : 'grid-many';

  return (
    <div className="call-screen video group">
      <div className="group-top">
        <strong>{conversation?.displayName ?? 'Panggilan grup'}</strong>
        <span>
          {count} peserta · {formatDuration(elapsed)} · {groupCall.mode === 'livekit' ? 'LiveKit SFU' : 'Mesh P2P'}
        </span>
      </div>

      <div className={`group-grid ${gridClass}`}>
        {participants.map((p, index) => {
          // Peserta pertama selalu diri sendiri (lihat joinGroupCall).
          const stream = index === 0 ? localStream : p.stream;
          return (
            <div className={`group-tile ${p.speaking ? 'speaking' : ''}`} key={p.userId}>
              {stream ? (
                <VideoTile stream={stream} muted={index === 0} className="tile-video" />
              ) : (
                <div className="tile-placeholder">
                  <Avatar name={p.name} size={64} />
                </div>
              )}
              <span className="tile-name">{p.name}</span>
              {/* Audio tiap peserta diputar lewat elemen <audio> tersendiri. */}
              {index > 0 && <RemoteAudio stream={p.stream ?? null} />}
            </div>
          );
        })}
      </div>

      {error && <p className="call-error">{error}</p>}

      <div className="call-controls">
        <button className={`round-btn ${micOn ? '' : 'off'}`} onClick={toggleMic} title="Mikrofon">
          {micOn ? '🎤' : '🔇'}
        </button>
        <button className={`round-btn ${camOn ? '' : 'off'}`} onClick={toggleCam} title="Kamera">
          {camOn ? '📹' : '🚫'}
        </button>
        <button className="round-btn danger" onClick={leaveGroupCall} title="Keluar">
          ✕
        </button>
      </div>
    </div>
  );
}
