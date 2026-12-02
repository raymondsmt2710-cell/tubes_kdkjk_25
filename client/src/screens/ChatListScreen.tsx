import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../store/auth';
import { useChat, type ConversationSummary } from '../store/chat';
import { Avatar } from '../components/Avatar';
import { formatListTime } from '../lib/format';
import { api } from '../lib/api';
import { NewGroupScreen } from './NewGroupScreen';
import { ProfileScreen } from './ProfileScreen';

interface Props {
  activeTab: 'chats' | 'calls';
  onChangeTab: (tab: 'chats' | 'calls') => void;
}

export function ChatListScreen({ activeTab, onChangeTab }: Props) {
  const user = useAuth.getState().user;
  const logout = useAuth((s) => s.logout);
  const { conversations, activeId, presence, openConversation, startPrivate, loading } = useChat();

  const [query, setQuery] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<{ id: string; username: string; email: string; avatarUrl?: string | null }[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.displayName.toLowerCase().includes(q));
  }, [conversations, query]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setFound([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get<{ id: string; username: string; email: string; avatarUrl?: string | null }[]>(
          `/users/search?q=${encodeURIComponent(q)}`
        );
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

  function otherMember(conv: ConversationSummary) {
    return conv.members.find((m) => m.id !== user?.id);
  }

  return (
    <aside className="sidebar">
      <header className="sidebar-header">
        <div className="sidebar-user">
          <button className="avatar-btn" onClick={() => setShowProfile(true)} title="Ubah foto profil">
            <Avatar name={user?.username ?? '?'} size={38} src={user?.avatarUrl} />
          </button>
          <div>
            <strong>{user?.username}</strong>
            <span className="muted">Online</span>
          </div>
        </div>
        <div className="sidebar-actions">
          <button className="icon-btn" title="Buat grup" onClick={() => setShowNewGroup(true)}>
            ðŸ‘¥
          </button>
          <button className="icon-btn" title="Keluar" onClick={logout}>
            âŽ‹
          </button>
        </div>
      </header>

      <nav className="tabs">
        <button className={activeTab === 'chats' ? 'active' : ''} onClick={() => onChangeTab('chats')}>
          Chat
        </button>
        <button className={activeTab === 'calls' ? 'active' : ''} onClick={() => onChangeTab('calls')}>
          Panggilan
        </button>
      </nav>

      <div className="search-box">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari atau mulai chat baruâ€¦"
          aria-label="Cari percakapan atau user"
        />
      </div>

      <div className="conv-list">
        {searching && <p className="muted pad">Mencariâ€¦</p>}

        {found.length > 0 && (
          <div className="search-results">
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
              </button>
            ))}
          </div>
        )}

        {!loading && filtered.length === 0 && found.length === 0 && (
          <p className="muted pad">
            Belum ada percakapan. Cari username di atas untuk memulai chat.
          </p>
        )}

        {filtered.map((conv) => {
          const other = otherMember(conv);
          const online = other ? presence[other.id] : undefined;
          return (
            <button
              key={conv.id}
              className={`conv-item ${conv.id === activeId ? 'active' : ''}`}
              onClick={() => void openConversation(conv.id)}
            >
              <Avatar name={conv.displayName} src={conv.type === 'PRIVATE' ? other?.avatarUrl : null} online={conv.type === 'PRIVATE' ? Boolean(online) : undefined} />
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
                  <span className="conv-preview">
                    {conv.lastMessage
                      ? conv.lastMessage.type === 'image'
                        ? 'ðŸ“· Foto'
                        : conv.lastMessage.content
                      : 'Belum ada pesan'}
                  </span>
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

