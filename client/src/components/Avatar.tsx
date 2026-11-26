import { useMemo } from 'react';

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
}

export function Avatar({ name, size = 44, online }: AvatarProps) {
  const bg = useMemo(() => colorFor(name), [name]);
  const initial = name.trim().slice(0, 1).toUpperCase() || '?';

  return (
    <div
      className="avatar"
      style={{ width: size, height: size, background: bg, fontSize: size * 0.42 }}
      aria-label={name}
    >
      {initial}
      {online !== undefined && (
        <span className={`avatar-dot ${online ? 'is-online' : ''}`} title={online ? 'Online' : 'Offline'} />
      )}
    </div>
  );
}
