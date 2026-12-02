import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../store/auth';
import { useChat, type ChatMessage, type MessageStatus } from '../store/chat';
import { Avatar } from '../components/Avatar';
import { api, mediaUrl } from '../lib/api';
import { formatDay, formatTime } from '../lib/format';
import { GroupInfoScreen } from './GroupInfoScreen';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { AudioPlayer } from '../components/AudioPlayer';

/** Ikon garis sederhana agar UI tidak bergantung pada emoji (emoji tampil beda tiap OS). */
const Icon = {
  Phone: () => (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6.6 3.5h2.2l1.7 4.2-2 1.4a12 12 0 0 0 6.4 6.4l1.4-2 4.2 1.7v2.2a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z" />
    </svg>
  ),
  Video: () => (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="6" width="12" height="12" rx="2.5" />
      <path d="M15 10.5 21 7v10l-6-3.5" />
    </svg>
  ),
  Info: () => (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.6v.2" />
    </svg>
  ),
  Clip: () => (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 11.5 12.2 19.3a4.6 4.6 0 0 1-6.5-6.5l8-8a3.1 3.1 0 0 1 4.4 4.4l-8 8a1.6 1.6 0 0 1-2.2-2.2l7.3-7.3" />
    </svg>
  ),
  Mic: () => (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </svg>
  ),
  Send: () => (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      <path d="M3.4 20.6 21 12 3.4 3.4l.1 6.9 12.4 1.7-12.4 1.7Z" />
    </svg>
  ),
};

function Ticks({ status, isGroup }: { status: MessageStatus; isGroup?: boolean }) {
  if (status === 'sending') return <span className="ticks" title="Mengirim">🕘</span>;
  if (status === 'failed') return <span className="ticks failed" title="Gagal terkirim">⚠</span>;
  // Di grup server belum melaporkan siapa yang membaca, jadi jangan tampilkan ✓✓ biru.
  if (status === 'read' && !isGroup) return <span className="ticks read" title="Dibaca">✓✓</span>;
  return <span className="ticks" title="Terkirim">✓</span>;
}

interface ChatRoomProps {
  isMobile?: boolean;
  onBack?: () => void;
}

export function ChatRoomScreen({ isMobile, onBack }: ChatRoomProps = {}) {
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
    error: storeError,
  } = useChat();

  const [draft, setDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showRecorder, setShowRecorder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<number | null>(null);

  const conversation = conversations.find((c) => c.id === activeId);
  const list = activeId ? messages[activeId] ?? [] : [];
  const whoTyping = (activeId ? typing[activeId] ?? [] : []).filter((id) => id !== me?.id);

  useEffect(() => {
    if (conversation) document.title = `${conversation.displayName} — chatapp`;
    return () => {
      document.title = 'chatapp';
    };
  }, [conversation]);

  // Gulir ke bawah saat berganti percakapan atau ada pesan baru.
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [activeId]);

  useEffect(() => {
    setDraft('');
    setError(null);
    setShowRecorder(false);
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

  async function onLoadMore() {
    if (!activeId || loadingMore) return;
    setLoadingMore(true);
    try {
      await loadMore(activeId);
    } finally {
      setLoadingMore(false);
    }
  }

  if (!conversation) {
    return (
      <section className="room empty">
        <div className="empty-state">
          <div className="empty-badge">💬</div>
          <h2>Pilih percakapan</h2>
          <p>Pilih chat di kiri, atau cari username untuk memulai percakapan baru.</p>
        </div>
      </section>
    );
  }

  const other = conversation.members.find((m) => m.id !== me?.id);
  const isOnline = other ? presence[other.id] : undefined;
  const isGroup = conversation.type === 'GROUP';

  const subtitle = isGroup
    ? whoTyping.length > 0
      ? `${whoTyping.map((id) => conversation.members.find((m) => m.id === id)?.username ?? 'Seseorang').join(', ')} sedang mengetik…`
      : `${conversation.members.length} anggota`
    : whoTyping.length > 0
      ? 'sedang mengetik…'
      : isOnline
        ? 'Online'
        : 'Terakhir dilihat baru-baru ini';

  return (
    <section className="room">
      <header className="room-header">
        {isMobile && onBack && (
          <button className="icon-btn back-btn" onClick={onBack} title="Kembali" aria-label="Kembali">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        )}
        <Avatar
          name={conversation.displayName}
          size={40}
          src={isGroup ? null : other?.avatarUrl}
          online={isGroup ? undefined : Boolean(isOnline)}
        />
        <div className="room-title">
          <strong>{conversation.displayName}</strong>
          <span className={`room-sub ${whoTyping.length > 0 ? 'typing' : ''}`}>{subtitle}</span>
        </div>
        <div className="room-actions">
          {!isGroup && other && (
            <>
              <button className="icon-btn" title="Telepon suara" onClick={() => useCallHook.startCall(other.id, conversation.id, 'audio')}>
                <Icon.Phone />
              </button>
              <button className="icon-btn" title="Panggilan video" onClick={() => useCallHook.startCall(other.id, conversation.id, 'video')}>
                <Icon.Video />
              </button>
            </>
          )}
          {isGroup && (
            <button className="icon-btn" title="Mulai panggilan grup" onClick={() => useCallHook.startGroupCall(conversation.id, 'video')}>
              <Icon.Video />
            </button>
          )}
          {isGroup && (
            <button className="icon-btn" title="Info grup" onClick={() => setShowInfo(true)}>
              <Icon.Info />
            </button>
          )}
        </div>
      </header>

      <div className="messages" ref={listRef}>
        {list.length === 0 && !isGroup && (
          <div className="chat-empty">
            <p>Belum ada pesan.</p>
            <small>Kirim pesan pertama untuk memulai percakapan dengan {conversation.displayName}.</small>
          </div>
        )}

        {list.length === 0 && isGroup && (
          <div className="chat-empty">
            <p>Grup ini masih kosong.</p>
            <small>
              Ajak anggota lain mengobrol. Ada {conversation.members.length} anggota di grup ini.
            </small>
          </div>
        )}

        {renderMessages(list, me?.id ?? '', conversation, () => void onLoadMore(), loadingMore)}

        {whoTyping.length > 0 && (
          <div className="typing-indicator">
            <span className="dot" />
            <span className="dot" />
            <span className="dot" />
          </div>
        )}
      </div>

      {(error ?? storeError) && <p className="form-error chat-error">{error ?? storeError}</p>}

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
        <button type="button" className="icon-btn" title="Lampirkan file" onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? <span className="spinner" /> : <Icon.Clip />}
        </button>
        <button
          type="button"
          className={`icon-btn ${showRecorder ? 'active' : ''}`}
          title="Rekam pesan suara"
          onClick={() => setShowRecorder((v) => !v)}
        >
          <Icon.Mic />
        </button>
        <input ref={fileRef} type="file" hidden onChange={pickFile} accept="image/*,application/pdf,.zip,.doc,.docx" />

        <div className="composer-field">
          <textarea
            className="composer-input"
            value={draft}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submit(e as unknown as React.FormEvent);
              }
            }}
            placeholder="Tulis pesan"
            rows={1}
            aria-label="Tulis pesan"
          />
        </div>

        <button className="send-btn" type="submit" disabled={!draft.trim()} title="Kirim">
          <Icon.Send />
        </button>
      </form>

      {showInfo && isGroup && (
        <GroupInfoScreen conversation={conversation} onClose={() => setShowInfo(false)} />
      )}
    </section>
  );
}

type CallHook = {
  startCall: (peerId: string, conversationId: string, media: 'audio' | 'video') => void;
  startGroupCall: (conversationId: string, media: 'audio' | 'video') => void;
};

// Diisi oleh App lewat registerCallHook agar layar chat tidak bergantung pada store panggilan.
let useCallHook: CallHook = {
  startCall: () => undefined,
  startGroupCall: () => undefined,
};

export function registerCallHook(hook: CallHook): void {
  useCallHook = hook;
}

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

function renderMessages(
  list: ChatMessage[],
  myId: string,
  conversation: { type: string; members: { id: string; username: string }[] },
  onLoadMore: () => void,
  loadingMore: boolean
) {
  const nodes: React.ReactNode[] = [];
  let lastDay = '';

  // Daftar dibalik: index 0 = pesan terbaru (kolom memakai flex-direction: column-reverse).
  const ordered = [...list].reverse();

  ordered.forEach((msg, index) => {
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
    const audio = msg.type === 'audio' ? parseAudio(msg.content) : null;

    // Tampilkan nama pengirim hanya bila berbeda dari pesan sebelumnya (grup).
    const prev = ordered[index - 1];
    const showSender = !mine && conversation.type === 'GROUP' && (!prev || prev.senderId !== msg.senderId);

    nodes.push(
      <div className={`bubble-row ${mine ? 'mine' : ''} ${showSender ? 'first-of-group' : ''}`} key={msg.id}>
        <div className={`bubble ${mine ? 'bubble-mine' : 'bubble-theirs'}`}>
          {showSender && <span className="bubble-sender">{senderName}</span>}

          {msg.type === 'image' ? (
            <img className="bubble-image" src={mediaUrl(msg.content)} alt="Gambar terkirim" loading="lazy" />
          ) : audio ? (
            <AudioPlayer url={audio.url} duration={audio.duration} />
          ) : msg.type === 'file' ? (
            <a className="bubble-file" href={mediaUrl(msg.content)} target="_blank" rel="noreferrer">
              <span className="file-icon">📄</span>
              <span className="file-name">{decodeURIComponent(msg.content.split('/').pop() ?? '')}</span>
            </a>
          ) : (
            <span className="bubble-text">{msg.content}</span>
          )}

          <span className="bubble-meta">
            <span className="bubble-time">{formatTime(msg.createdAt)}</span>
            {mine && <Ticks status={msg.status} isGroup={conversation.type === 'GROUP'} />}
          </span>
        </div>
      </div>
    );
  });

  // Tombol muat pesan lama diletakkan di paling atas daftar,
  // dan hanya muncul bila memang ada pesan.
  if (list.length > 0) {
    nodes.push(
      <div className="load-more-row" key="load-more">
        <button className="load-more" onClick={onLoadMore} disabled={loadingMore}>
          {loadingMore ? 'Memuat…' : 'Muat pesan lama'}
        </button>
      </div>
    );
  }

  return nodes;
}

