import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../store/auth';
import { useChat } from '../store/chat';
import { Avatar } from '../components/Avatar';
import { formatListTime } from '../lib/format';
import { api } from '../lib/api';
import { NewGroupScreen } from './NewGroupScreen';
import { ProfileScreen } from './ProfileScreen';

interface Props {
  activeTab: 'chats' | 'calls';
  onChangeTab: (tab: 'chats' | 'calls') => void;
}

interface SearchUser {
  id: string;
  username: string;
  email: string;
  avatarUrl?: string | null;
}

export function ChatListScreen({ activeTab, onChangeTab }: Props) {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const { conversations, activeId, presence, openConversation, startPrivate, loading } = useChat();

  const [query, setQuery] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [found, setFound] = useState<SearchUser[]>([]);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.displayName.toLowerCase().includes(q));
  }, [conversations, query]);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations]
  );

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setFound([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get<SearchUser[]>(`/users/search?q=${encodeURIComponent(q)}`);
        if (!cancelled) setFound(res);
      } catch {
        if (!cancelled) setFound([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  function otherMember(conv: (typeof conversations)[number]) {
    return conv.members.find((m) => m.id !== user?.id);
  }

  return (
    <aside className="sidebar">
      <header className="sidebar-header">
        <button className="avatar-btn" onClick={() => setShowProfile(true)} title="Ubah foto profil">
          <Avatar name={user?.username ?? '?'} size={40} src={user?.avatarUrl} />
        </button>
        <div className="sidebar-user-meta">
          <strong>{user?.username}</strong>
          <span className="muted">Online</span>
        </div>
        <div className="sidebar-actions">
          <button className="icon-btn" title="Buat grup" onClick={() => setShowNewGroup(true)}>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="9" cy="8.5" r="3.2" />
              <path d="M3.5 19.5c.6-3 2.9-4.6 5.5-4.6s4.9 1.6 5.5 4.6" />
              <path d="M16.5 6.2a2.8 2.8 0 0 1 0 5.4M18 19.5c-.2-1.8-.8-3.1-1.8-4" />
            </svg>
          </button>
          <button className="icon-btn" title="Keluar" onClick={logout}>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 12H4M8 8l-4 4 4 4" />
              <path d="M12 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" />
            </svg>
          </button>
        </div>
      </header>

      <nav className="tabs">
        <button className={activeTab === 'chats' ? 'active' : ''} onClick={() => onChangeTab('chats')}>
          Chat
          {totalUnread > 0 && activeTab !== 'chats' && <span className="tab-badge">{totalUnread}</span>}
        </button>
        <button className={activeTab === 'calls' ? 'active' : ''} onClick={() => onChangeTab('calls')}>
          Panggilan
        </button>
      </nav>

      <div className="search-box">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" className="search-icon">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari atau mulai chat baru"
          aria-label="Cari percakapan atau pengguna"
        />
        {query && (
          <button className="search-clear" onClick={() => setQuery('')} title="Hapus pencarian">
            ✕
          </button>
        )}
      </div>

      <div className="conv-list">
        {searching && (
          <div className="list-hint">
            <span className="spinner" /> Mencari…
          </div>
        )}

        {found.length > 0 && (
          <>
            <p className="section-label">Pengguna ditemukan</p>
            {found.map((u) => (
              <button
                key={u.id}
                className="conv-item"
                onClick={async () => {
                  await startPrivate(u.id);
                  setQuery('');
                  setFound([]);
                }}
              >
                <Avatar name={u.username} src={u.avatarUrl} />
                <div className="conv-body">
                  <div className="conv-top">
                    <strong>{u.username}</strong>
                  </div>
                  <span className="conv-preview">{u.email}</span>
                </div>
                <span className="conv-cta">Chat</span>
              </button>
            ))}
          </>
        )}

        {!loading && filtered.length === 0 && found.length === 0 && !searching && (
          <div className="empty-list">
            <p>{query ? 'Tidak ada percakapan yang cocok.' : 'Belum ada percakapan.'}</p>
            {!query && <small>Ketik minimal 2 huruf username untuk memulai chat baru.</small>}
          </div>
        )}

        {filtered.length > 0 && query === '' && <p className="section-label">Percakapan</p>}

        {filtered.map((conv) => {
          const other = otherMember(conv);
          const online = other ? presence[other.id] : undefined;
          const preview = conv.lastMessage
            ? conv.lastMessage.type === 'image'
              ? '📷 Foto'
              : conv.lastMessage.type === 'audio'
                ? '🎤 Pesan suara'
                : conv.lastMessage.type === 'file'
                  ? '📄 Dokumen'
                  : conv.lastMessage.content
            : 'Belum ada pesan';

          return (
            <button
              key={conv.id}
              className={`conv-item ${conv.id === activeId ? 'active' : ''}`}
              onClick={() => void openConversation(conv.id)}
            >
              <Avatar
                name={conv.displayName}
                src={conv.type === 'PRIVATE' ? other?.avatarUrl : null}
                online={conv.type === 'PRIVATE' ? Boolean(online) : undefined}
              />
              <div className="conv-body">
                <div className="conv-top">
                  <strong>
                    {conv.displayName}
                    {conv.type === 'GROUP' && <span className="badge-group">grup</span>}
                  </strong>
                  <span className="conv-time">
                    {conv.lastMessage ? formatListTime(conv.lastMessage.createdAt) : ''}
                  </span>
                </div>
                <div className="conv-bottom">
                  <span className={`conv-preview ${conv.unreadCount > 0 ? 'unread' : ''}`}>{preview}</span>
                  {conv.unreadCount > 0 && <span className="unread-badge">{conv.unreadCount}</span>}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {showNewGroup && <NewGroupScreen onClose={() => setShowNewGroup(false)} />}
      {showProfile && <ProfileScreen onClose={() => setShowProfile(false)} />}
    </aside>
  );
}
