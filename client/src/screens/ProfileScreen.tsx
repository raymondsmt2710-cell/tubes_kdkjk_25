import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { useChat } from '../store/chat';
import { Avatar } from '../components/Avatar';

interface Props {
  onClose: () => void;
}

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export function ProfileScreen({ onClose }: Props) {
  const user = useAuth((s) => s.user);
  const setAvatar = useAuth((s) => s.setAvatar);
  const loadConversations = useChat((s) => s.loadConversations);

  const [preview, setPreview] = useState<string | null>(user?.avatarUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('Pilih file gambar (PNG, JPG, GIF, atau WebP).');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError('Ukuran foto maksimal 5 MB.');
      return;
    }

    setBusy(true);
    try {
      const uploaded = await api.upload(file);
      await setAvatar(uploaded.url);
      setPreview(uploaded.url);
      // Foto juga tampil di daftar anggota percakapan orang lain.
      await loadConversations();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await setAvatar(null);
      setPreview(null);
      await loadConversations();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2>Profil saya</h2>
          <button className="icon-btn" onClick={onClose} title="Tutup">
            ✕
          </button>
        </header>

        <div className="group-hero">
          <Avatar name={user?.username ?? '?'} size={104} src={preview} />
          <h3>{user?.username}</h3>
          <p className="muted">{user?.email}</p>
        </div>

        <div className="profile-actions">
          <button
            className="btn-primary"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
          >
            {busy ? 'Mengunggah…' : preview ? 'Ganti foto' : 'Pilih foto'}
          </button>
          {preview && (
            <button className="btn-ghost" onClick={remove} disabled={busy}>
              Hapus foto
            </button>
          )}
        </div>

        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden onChange={pick} />

        {error && <p className="form-error">{error}</p>}

        <p className="muted" style={{ textAlign: 'center' }}>
          Foto profil terlihat oleh semua orang yang mengobrol dengan Anda. Maksimal 5 MB.
        </p>
      </div>
    </div>
  );
}
