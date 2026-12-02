import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../store/auth';
import { useChat, type ChatMessage, type MessageStatus } from '../store/chat';
import { Avatar } from '../components/Avatar';
import { api, mediaUrl } from '../lib/api';
import { formatDay, formatTime } from '../lib/format';
import { GroupInfoScreen } from './GroupInfoScreen';
import { VoiceRecorder } from '../components/VoiceRecorder';

/** Baca payload voice note dari `content` (JSON) atau format lama (URL saja). */
function parseAudio(content: string): { url: string; duration: number } | null {
  try {
    const p = JSON.parse(content) as { url?: string; duration?: number };
    if (typeof p?.url === 'string') return { url: p.url, duration: Number(p.duration) || 0 };
  } catch {
    /* bukan JSON */
  }
  if (content.startsWith('/uploads/')) return { url: content, duration: 0 };
  return null;
}

function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function Ticks({ status, isGroup }: { status: MessageStatus; isGroup?: boolean }) {
  if (status === 'sending') return <span className="ticks" title="Mengirim">ðŸ•˜</span>;
  if (status === 'failed') return <span className="ticks failed" title="Gagal terkirim">âš </span>;
  // Di grup, server belum melaporkan siapa saja yang sudah membaca, jadi centang
  // biru "dibaca" hanya ditampilkan untuk chat pribadi agar tidak berbohong.
  if (status === 'read' && !isGroup) return <span className="ticks read" title="Dibaca">âœ“âœ“</span>;
  return <span className="ticks" title="Terkirim">âœ“</span>;
}

export function ChatRoomScreen() {
  const me = useAuth.getState().user;
  const {
    conversations,
    activeId,
    messages,
    typing,
    presence,
    sendMessage,
    sendVoiceNote,
    sendTyping,
    loadMore,
    startPrivate,
    error: storeError,
  } = useChat();

  const [draft, setDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [showRecorder, setShowRecorder] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimer = useRef<number | null>(null);

  const conversation = conversations.find((c) => c.id === activeId);
  const list = activeId ? messages[activeId] ?? [] : [];
  const whoTyping = (activeId ? typing[activeId] ?? [] : []).filter((id) => id !== me?.id);

  useEffect(() => {
    if (conversation) document.title = `${conversation.displayName} â€” chatapp`;
    return () => {
      document.title = 'chatapp â€” Chat, Telepon & Video Call';
    };
  }, [conversation]);

  useEffect(() => {
    setDraft('');
    setError(null);
  }, [activeId]);

  function onType(value: string) {
    setDraft(value);
    if (!activeId) return;
    sendTyping(activeId, true);
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => sendTyping(activeId, false), 1500);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeId) return;
    setDraft('');
    sendTyping(activeId, false);
    await sendMessage(activeId, text, 'text');
  }

  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeId) return;
    setUploading(true);
    setError(null);
    try {
      const res = await api.upload(file);
      await sendMessage(activeId, res.url, res.type === 'image' ? 'image' : 'file');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  if (!conversation) {
    return (
      <section className="room empty">
        <div className="empty-state">
          <span>ðŸ’¬</span>
          <h2>Pilih percakapan</h2>
          <p>Pilih chat di kiri, atau cari username untuk memulai percakapan baru.</p>
        </div>
      </section>
    );
  }

  const other = conversation.members.find((m) => m.id !== me?.id);
  const isOnline = other ? presence[other.id] : undefined;

  return (
    <section className="room">
      <header className="room-header">
        <Avatar name={conversation.displayName} size={40} src={conversation.type === 'PRIVATE' ? other?.avatarUrl : null} online={conversation.type === 'PRIVATE' ? Boolean(isOnline) : undefined} />
        <div className="room-title">
          <strong>{conversation.displayName}</strong>
          <span className="muted">
            {conversation.type === 'GROUP'
              ? `${conversation.members.length} anggota`
              : whoTyping.length > 0
                ? 'sedang mengetikâ€¦'
                : isOnline
                  ? 'Online'
                  : 'Offline'}
          </span>
        </div>
        <div className="room-actions">
          {conversation.type === 'PRIVATE' && other && (
            <>
              <button
                className="icon-btn"
                title="Telepon suara"
                onClick={() => useCallHook.startCall(other.id, conversation.id, 'audio')}
              >
                ðŸ“ž
              </button>
              <button
                className="icon-btn"
                title="Panggilan video"
                onClick={() => useCallHook.startCall(other.id, conversation.id, 'video')}
              >
                ðŸŽ¥
              </button>
            </>
          )}
          {conversation.type === 'GROUP' && (
            <button
              className="icon-btn"
              title="Mulai panggilan grup"
              onClick={() => useCallHook.startGroupCall(conversation.id, 'video')}
            >
              ðŸŽ¥
            </button>
          )}
          {conversation.type === 'GROUP' && (
            <button className="icon-btn" title="Info grup" onClick={() => setShowInfo(true)}>
              â„¹ï¸
            </button>
          )}
        </div>
      </header>

      <div className="messages" ref={listRef}>
        <button
          className="load-more"
          onClick={() => void loadMore(conversation.id)}
          disabled={list.length === 0}
        >
          Muat pesan lama
        </button>

        {renderMessages(list, me?.id ?? '', conversation)}

        {whoTyping.length > 0 && (
          <div className="typing-bubble">
            {conversation.type === 'GROUP'
              ? `${whoTyping.map((id) => conversation.members.find((m) => m.id === id)?.username ?? 'Seseorang').join(', ')} sedang mengetikâ€¦`
              : 'sedang mengetikâ€¦'}
          </div>
        )}
      </div>

      {(error ?? storeError) && <p className="form-error pad">{error ?? storeError}</p>}

      {showRecorder && (
        <VoiceRecorder
          onCancel={() => setShowRecorder(false)}
          onSend={async (audio) => {
            await sendVoiceNote(conversation.id, audio.blob, audio.duration);
            setShowRecorder(false);
          }}
        />
      )}

      <form className="composer" onSubmit={submit}>
        <button
          type="button"
          className="icon-btn"
          title="Lampirkan file"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? 'â³' : 'ðŸ“Ž'}
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Rekam pesan suara"
          onClick={() => setShowRecorder((v) => !v)}
        >
          ðŸŽ¤
        </button>
        <input ref={fileRef} type="file" hidden onChange={pickFile} accept="image/*,application/pdf,.zip,.doc,.docx" />
        <input
          className="composer-input"
          value={draft}
          onChange={(e) => onType(e.target.value)}
          placeholder="Tulis pesanâ€¦"
          aria-label="Tulis pesan"
        />
        <button className="btn-primary" type="submit" disabled={!draft.trim()}>
          Kirim
        </button>
      </form>

      {showInfo && conversation.type === 'GROUP' && (
        <GroupInfoScreen conversation={conversation} onClose={() => setShowInfo(false)} />
      )}
    </section>
  );
}

type CallHook = {
  startCall: (peerId: string, conversationId: string, media: 'audio' | 'video') => void;
  startGroupCall: (conversationId: string, media: 'audio' | 'video') => void;
};

// Diisi oleh App lewat registerCallHook supaya layar chat tidak bergantung pada store panggilan.
let useCallHook: CallHook = {
  startCall: () => undefined,
  startGroupCall: () => undefined,
};

export function registerCallHook(hook: CallHook): void {
  useCallHook = hook;
}

function renderMessages(list: ChatMessage[], myId: string, conversation: { type: string; members: { id: string; username: string }[] }) {
  const nodes: React.ReactNode[] = [];
  let lastDay = '';
  // Daftar terbalik: index 0 adalah pesan terbaru.
  const ordered = [...list].reverse();

  for (const msg of ordered) {
    const day = formatDay(msg.createdAt);
    if (day !== lastDay) {
      lastDay = day;
      nodes.push(
        <div className="day-sep" key={`day-${msg.id}`}>
          <span>{day}</span>
        </div>
      );
    }

    const mine = msg.senderId === myId;
    const senderName = conversation.members.find((m) => m.id === msg.senderId)?.username ?? '';
    const isImage = msg.type === 'image';
    const audio = msg.type === 'audio' ? parseAudio(msg.content) : null;

    nodes.push(
      <div className={`bubble-row ${mine ? 'mine' : ''}`} key={msg.id}>
        <div className={`bubble ${mine ? 'bubble-mine' : 'bubble-theirs'}`}>
          {!mine && conversation.type === 'GROUP' && <span className="bubble-sender">{senderName}</span>}
          {isImage ? (
            <img className="bubble-image" src={mediaUrl(msg.content)} alt="Gambar terkirim" />
          ) : audio ? (
            <div className="bubble-audio">
              <audio controls preload="metadata" src={mediaUrl(audio.url)} className="audio-player" />
              <span className="audio-duration">ðŸŽ¤ {fmtDuration(audio.duration)}</span>
            </div>
          ) : msg.type === 'file' ? (
            <a className="bubble-file" href={mediaUrl(msg.content)} target="_blank" rel="noreferrer">
              ðŸ“„ {msg.content.split('/').pop()}
            </a>
          ) : (
            <span className="bubble-text">{msg.content}</span>
          )}
          <span className="bubble-meta">
            {formatTime(msg.createdAt)}
            {mine && <Ticks status={msg.status} isGroup={conversation.type === 'GROUP'} />}
          </span>
        </div>
      </div>
    );
  }

  return nodes;
}

