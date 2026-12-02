import { useMemo } from 'react';
import { mediaUrl } from '../lib/api';

const COLORS = [
  '#128c7e',
  '#075e54',
  '#25d366',
  '#34b7f1',
  '#5b6ee1',
  '#a05bd6',
  '#d65b8f',
  '#d68a5b',
  '#7ba05b',
];

function colorFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 9973;
  return COLORS[hash % COLORS.length];
}

interface AvatarProps {
  name: string;
  size?: number;
  online?: boolean;
  /** Path foto profil (mis. `/uploads/xxx.png`). Bila kosong, tampilkan inisial. */
  src?: string | null;
}

export function Avatar({ name, size = 44, online, src }: AvatarProps) {
  const bg = useMemo(() => colorFor(name), [name]);
  const initial = name.trim().slice(0, 1).toUpperCase() || '?';
  const hasPhoto = Boolean(src);

  return (
    <div
      className={`avatar ${hasPhoto ? 'has-photo' : ''}`}
      style={{ width: size, height: size, background: bg, fontSize: size * 0.42 }}
      aria-label={name}
    >
      {hasPhoto ? (
        <img
          src={mediaUrl(src as string)}
          alt={name}
          className="avatar-img"
          // Bila file foto hilang, kembali ke inisial agar tidak ada ikon rusak.
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      ) : (
        initial
      )}
      {online !== undefined && (
        <span className={`avatar-dot ${online ? 'is-online' : ''}`} title={online ? 'Online' : 'Offline'} />
      )}
    </div>
  );
}
