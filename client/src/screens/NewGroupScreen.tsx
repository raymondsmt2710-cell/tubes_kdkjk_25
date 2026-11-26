import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useChat } from '../store/chat';
import { Avatar } from '../components/Avatar';

interface Props {
  onClose: () => void;
}

export function NewGroupScreen({ onClose }: Props) {
  const createGroup = useChat((s) => s.createGroup);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ id: string; username: string }[]>([]);
  const [selected, setSelected] = useState<{ id: string; username: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setResults(await api.get<{ id: string; username: string }[]>(`/users/search?q=${encodeURIComponent(q)}`));
      } catch {
        setResults([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  function toggle(u: { id: string; username: string }) {
    setSelected((prev) => (prev.some((s) => s.id === u.id) ? prev.filter((s) => s.id !== u.id) : [...prev, u]));
  }

  async function submit() {
    if (!name.trim() || selected.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await createGroup(name.trim(), selected.map((s) => s.id));
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2>Buat grup baru</h2>
          <button className="icon-btn" onClick={onClose} title="Tutup">
            ✕
          </button>
        </header>

        <label className="field">
          <span>Nama grup</span>
          <input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="mis. Rapat Tubes"
          />
        </label>

        <label className="field">
          <span>Tambahkan anggota</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari username…"
          />
        </label>

        {selected.length > 0 && (
          <div className="chips">
            {selected.map((s) => (
              <button key={s.id} className="chip" onClick={() => toggle(s)}>
                {s.username} ✕
              </button>
            ))}
          </div>
        )}

        <div className="pick-list">
          {results.map((u) => (
            <button
              key={u.id}
              className={`conv-item ${selected.some((s) => s.id === u.id) ? 'active' : ''}`}
              onClick={() => toggle(u)}
            >
              <Avatar name={u.username} size={36} />
              <div className="conv-body">
                <strong>{u.username}</strong>
              </div>
              <span>{selected.some((s) => s.id === u.id) ? '✓' : '+'}</span>
            </button>
          ))}
          {query.trim().length >= 2 && results.length === 0 && <p className="muted pad">Tidak ada user.</p>}
        </div>

        {error && <p className="form-error">{error}</p>}

        <footer className="modal-footer">
          <button className="btn-ghost" onClick={onClose}>
            Batal
          </button>
          <button className="btn-primary" onClick={submit} disabled={busy || !name.trim() || selected.length === 0}>
            {busy ? 'Membuat…' : 'Buat grup'}
          </button>
        </footer>
      </div>
    </div>
  );
}
