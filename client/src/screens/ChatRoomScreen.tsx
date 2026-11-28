import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../store/auth';
import { useChat, type ChatMessage, type MessageStatus } from '../store/chat';
import { Avatar } from '../components/Avatar';
import { api, mediaUrl } from '../lib/api';
import { formatDay, formatTime } from '../lib/format';
import { GroupInfoScreen } from './GroupInfoScreen';

function Ticks({ status, isGroup }: { status: MessageStatus; isGroup?: boolean }) {
  if (status === 'sending') return <span className="ticks" title="Mengirim">🕘</span>;
  if (status === 'failed') return <span className="ticks failed" title="Gagal terkirim">⚠</span>;
  // Di grup, server belum melaporkan siapa saja yang sudah membaca, jadi centang
  // biru "dibaca" hanya ditampilkan untuk chat pribadi agar tidak berbohong.
  if (status === 'read' && !isGroup) return <span className="ticks read" title="Dibaca">✓✓</span>;
  return <span className="ticks" title="Terkirim">✓</span>;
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
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimer = useRef<number | null>(null);

  const conversation = conversations.find((c) => c.id === activeId);
  const list = activeId ? messages[activeId] ?? [] : [];
  const whoTyping = (activeId ? typing[activeId] ?? [] : []).filter((id) => id !== me?.id);

  useEffect(() => {
    if (conversation) document.title = `${conversation.displayName} — chatapp`;
    return () => {
      document.title = 'chatapp — Chat, Telepon & Video Call';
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
          <span>💬</span>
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
        <Avatar name={conversation.displayName} size={40} online={conversation.type === 'PRIVATE' ? Boolean(isOnline) : undefined} />
        <div className="room-title">
          <strong>{conversation.displayName}</strong>
          <span className="muted">
            {conversation.type === 'GROUP'
              ? `${conversation.members.length} anggota`
              : whoTyping.length > 0
                ? 'sedang mengetik…'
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
                📞
              </button>
              <button
                className="icon-btn"
                title="Panggilan video"
                onClick={() => useCallHook.startCall(other.id, conversation.id, 'video')}
              >
                🎥
              </button>
            </>
          )}
          {conversation.type === 'GROUP' && (
            <button
              className="icon-btn"
              title="Mulai panggilan grup"
              onClick={() => useCallHook.startGroupCall(conversation.id, 'video')}
            >
              🎥
            </button>
          )}
          {conversation.type === 'GROUP' && (
            <button className="icon-btn" title="Info grup" onClick={() => setShowInfo(true)}>
              ℹ️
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
              ? `${whoTyping.map((id) => conversation.members.find((m) => m.id === id)?.username ?? 'Seseorang').join(', ')} sedang mengetik…`
              : 'sedang mengetik…'}
          </div>
        )}
      </div>

      {(error ?? storeError) && <p className="form-error pad">{error ?? storeError}</p>}

      <form className="composer" onSubmit={submit}>        <button
          type="button"
          className="icon-btn"
          title="Lampirkan file"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? '⏳' : '📎'}
        </button>
        <input ref={fileRef} type="file" hidden onChange={pickFile} accept="image/*,application/pdf,.zip,.doc,.docx" />
        <input
          className="composer-input"
          value={draft}
          onChange={(e) => onType(e.target.value)}
          placeholder="Tulis pesan…"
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

    nodes.push(
      <div className={`bubble-row ${mine ? 'mine' : ''}`} key={msg.id}>
        <div className={`bubble ${mine ? 'bubble-mine' : 'bubble-theirs'}`}>
          {!mine && conversation.type === 'GROUP' && <span className="bubble-sender">{senderName}</span>}
          {isImage ? (
            <img className="bubble-image" src={mediaUrl(msg.content)} alt="Gambar terkirim" />
          ) : msg.type === 'file' ? (
            <a className="bubble-file" href={mediaUrl(msg.content)} target="_blank" rel="noreferrer">
              📄 {msg.content.split('/').pop()}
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
