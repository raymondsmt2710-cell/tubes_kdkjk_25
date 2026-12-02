import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { useChat, type ConversationSummary } from '../store/chat';
import { Avatar } from '../components/Avatar';

interface Props {
  conversation: ConversationSummary;
  onClose: () => void;
}

export function GroupInfoScreen({ conversation, onClose }: Props) {
  const me = useAuth.getState().user;
  const addMember = useChat((s) => s.addMember);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ id: string; username: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const myRole = conversation.members.find((m) => m.id === me?.id)?.role;
  const isAdmin = myRole === 'admin';

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const found = await api.get<{ id: string; username: string }[]>(`/users/search?q=${encodeURIComponent(q)}`);
        setResults(found.filter((u) => !conversation.members.some((m) => m.id === u.id)));
      } catch {
        setResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, conversation.members]);

  async function invite(userId: string) {
    setBusy(userId);
    setError(null);
    try {
      await addMember(conversation.id, userId);
      setQuery('');
      setResults([]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2>Info grup</h2>
          <button className="icon-btn" onClick={onClose} title="Tutup">
            ✕
          </button>
        </header>

        <div className="group-hero">
          <Avatar name={conversation.displayName} size={72} />
          <h3>{conversation.displayName}</h3>
          <p className="muted">{conversation.members.length} anggota</p>
        </div>

        <p className="section-label">Anggota</p>
        <div className="pick-list">
          {conversation.members.map((m) => (
            <div className="conv-item static" key={m.id}>
              <Avatar name={m.username} size={36} src={m.avatarUrl} />
              <div className="conv-body">
                <div className="conv-top">
                  <strong>
                    {m.username}
                    {m.id === me?.id && <span className="muted"> (Anda)</span>}
                  </strong>
                </div>
              </div>
              {m.role === 'admin' && <span className="badge-admin">admin</span>}
            </div>
          ))}
        </div>

        {isAdmin ? (
          <>
            <p className="section-label">Tambah anggota</p>
            <input
              className="full-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari username…"
            />
            <div className="pick-list">
              {results.map((u) => (
                <div className="conv-item static" key={u.id}>
                  <Avatar name={u.username} size={36} />
                  <div className="conv-body">
                    <div className="conv-top">
                      <strong>{u.username}</strong>
                    </div>
                  </div>
                  <button className="btn-ghost small" onClick={() => invite(u.id)} disabled={busy === u.id}>
                    {busy === u.id ? '…' : 'Tambah'}
                  </button>
                </div>
              ))}
              {query.trim().length >= 2 && results.length === 0 && (
                <p className="muted pad">Tidak ada pengguna yang bisa ditambahkan.</p>
              )}
            </div>
          </>
        ) : (
          <p className="muted pad">Hanya admin yang bisa menambah anggota.</p>
        )}

        {error && <p className="form-error">{error}</p>}
      </div>
    </div>
  );
}
