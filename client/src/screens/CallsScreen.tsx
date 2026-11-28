import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { useCall } from '../store/call';
import { useChat } from '../store/chat';
import { Avatar } from '../components/Avatar';
import { formatDuration, formatListTime } from '../lib/format';

interface CallRow {
  id: string;
  conversationId: string;
  displayName: string;
  media: 'audio' | 'video';
  status: 'ringing' | 'ongoing' | 'ended' | 'missed';
  startedAt: string;
  endedAt: string | null;
  direction: 'incoming' | 'outgoing';
  durationSeconds: number;
}

function label(status: CallRow['status'], direction: CallRow['direction']): string {
  if (status === 'missed') return direction === 'incoming' ? 'Tak terjawab' : 'Tidak dijawab';
  return direction === 'incoming' ? 'Masuk' : 'Keluar';
}

export function CallsScreen() {
  const [rows, setRows] = useState<CallRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const startCall = useCall((s) => s.startCall);
  const conversations = useChat((s) => s.conversations);

  useEffect(() => {
    let cancelled = false;
    api
      .get<CallRow[]>('/calls')
      .then((res) => {
        if (!cancelled) setRows(res);
      })
      .catch((err) => {
        if (!cancelled) setError((err as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function recall(row: CallRow) {
    const conv = conversations.find((c) => c.id === row.conversationId);
    if (!conv) return;
    if (conv.type === 'PRIVATE') {
      const me = useAuth.getState().user?.id;
      const other = conv.members.find((m) => m.id !== me);
      if (other) void startCall(other.id, conv.id, row.media);
    } else {
      void useCall.getState().startGroupCall(conv.id, row.media);
    }
  }

  return (
    <section className="room">
      <header className="room-header">
        <div className="room-title">
          <strong>Riwayat panggilan</strong>
          <span className="muted">{rows.length} panggilan terakhir</span>
        </div>
      </header>

      {error && <p className="form-error pad">{error}</p>}

      <div className="conv-list">
        {rows.length === 0 && <p className="muted pad">Belum ada riwayat panggilan.</p>}
        {rows.map((row) => (
          <div className="conv-item static" key={row.id}>
            <Avatar name={row.displayName} />
            <div className="conv-body">
              <div className="conv-top">
                <strong>{row.displayName}</strong>
                <span className="conv-time">{formatListTime(row.startedAt)}</span>
              </div>
              <div className="conv-bottom">
                <span className={`conv-preview ${row.status === 'missed' ? 'missed' : ''}`}>
                  {row.direction === 'outgoing' ? '↗' : '↙'} {label(row.status, row.direction)} ·{' '}
                  {row.media === 'video' ? 'Video' : 'Suara'}
                  {row.durationSeconds > 0 ? ` · ${formatDuration(row.durationSeconds)}` : ''}
                </span>
              </div>
            </div>
            <button className="btn-ghost small" onClick={() => recall(row)} title="Panggil lagi">
              {row.media === 'video' ? '🎥' : '📞'}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
