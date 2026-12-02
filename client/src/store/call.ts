import { create } from 'zustand';
import type { Socket } from 'socket.io-client';
import { getSocket } from '../lib/socket';
import { useAuth } from './auth';
import { useChat } from './chat';
import { createPeer, getLocalStream, stopStream, describeMediaError, type PeerHandle } from '../webrtc/peer';
import { GroupMesh } from '../webrtc/mesh';
import { api } from '../lib/api';

export type CallMedia = 'audio' | 'video';

export interface ActiveCall {
  callId: string;
  peerId: string;
  conversationId: string;
  media: CallMedia;
  role: 'caller' | 'callee';
  startedAt: number;
  connected: boolean;
}

export interface IncomingCall {
  callId: string;
  fromUserId: string;
  conversationId: string;
  media: CallMedia;
}

export interface GroupParticipant {
  userId: string;
  name: string;
  stream?: MediaStream;
  speaking?: boolean;
}

export interface GroupCallState {
  conversationId: string;
  callId: string;
  mode: 'livekit' | 'mesh';
  media: CallMedia;
  joined: boolean;
  participants: GroupParticipant[];
}

interface CallState {
  call: ActiveCall | null;
  incoming: IncomingCall | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  error: string | null;
  groupCall: GroupCallState | null;

  bindSocket: () => void;
  startCall: (peerId: string, conversationId: string, media: CallMedia) => Promise<void>;
  accept: () => Promise<void>;
  reject: () => void;
  hangup: () => void;
  toggleMic: () => void;
  toggleCam: () => void;
  startGroupCall: (conversationId: string, media: CallMedia) => Promise<void>;
  joinGroupCall: (incoming: {
    callId: string;
    conversationId: string;
    media: CallMedia;
    stream?: MediaStream;
  }) => Promise<void>;
  leaveGroupCall: () => void;
  reset: () => void;
}

let peer: PeerHandle | null = null;
let mesh: GroupMesh | null = null;
let livekitRoom: {
  disconnect: () => Promise<void>;
  localParticipant: {
    setMicrophoneEnabled: (v: boolean) => Promise<unknown>;
    setCameraEnabled: (v: boolean) => Promise<unknown>;
  };
  on: (event: string, cb: (...args: unknown[]) => void) => void;
} | null = null;
let bound = false;

export const useCall = create<CallState>((set, get) => {
  function cleanup(): void {
    peer?.close();
    peer = null;
    stopStream(get().localStream);
    stopStream(get().remoteStream);
    set({ localStream: null, remoteStream: null, call: null, micOn: true, camOn: true });
  }

  return {
    call: null,
    incoming: null,
    localStream: null,
    remoteStream: null,
    micOn: true,
    camOn: true,
    error: null,
    groupCall: null,

    bindSocket: () => {
      if (bound) return;
      const socket = getSocket();
      if (!socket) return;
      bound = true;
      attachCallListeners(socket, set, get);
    },

    startCall: async (peerId, conversationId, media) => {
      const socket = getSocket();
      if (!socket) return;

      // Jangan pernah meninggalkan panggilan sebelumnya berjalan diam-diam:
      // stream lamanya tidak lagi direferensikan, jadi mic/kamera tetap menyala.
      if (get().call) get().hangup();
      if (get().groupCall) get().leaveGroupCall();

      set({ error: null });
      set({
        call: {
          callId: '',
          peerId,
          conversationId,
          media,
          role: 'caller',
          startedAt: Date.now(),
          connected: false,
        },
      });

      socket.emit(
        'call:invite',
        { toUserId: peerId, conversationId, media },
        (ack: { callId?: string; error?: string }) => {
          const current = get().call;
          // Abaikan ack untuk panggilan yang sudah dibatalkan/diganti.
          if (!current || current.peerId !== peerId) return;
          if (ack?.callId) {
            set({ call: { ...current, callId: ack.callId } });
          } else {
            set({ call: null, error: 'Panggilan gagal dimulai' });
          }
        }
      );
    },

    accept: async () => {
      const socket = getSocket();
      const incoming = get().incoming;
      if (!socket || !incoming) return;

      socket.emit('call:accept', { callId: incoming.callId, toUserId: incoming.fromUserId });
      set({
        incoming: null,
        call: {
          callId: incoming.callId,
          peerId: incoming.fromUserId,
          conversationId: incoming.conversationId,
          media: incoming.media,
          role: 'callee',
          startedAt: Date.now(),
          connected: false,
        },
      });
    },

    reject: () => {
      const socket = getSocket();
      const incoming = get().incoming;
      if (socket && incoming) {
        socket.emit('call:reject', { callId: incoming.callId, toUserId: incoming.fromUserId });
      }
      set({ incoming: null });
    },

    hangup: () => {
      const socket = getSocket();
      const call = get().call;
      if (socket && call?.callId) {
        socket.emit('call:end', { callId: call.callId, toUserId: call.peerId });
      }
      cleanup();
    },

    toggleMic: () => {
      const stream = get().localStream;
      if (!stream) return;
      const next = !get().micOn;
      stream.getAudioTracks().forEach((t) => (t.enabled = next));
      set({ micOn: next });
      if (livekitRoom) void livekitRoom.localParticipant.setMicrophoneEnabled(next);
    },

    toggleCam: () => {
      const stream = get().localStream;
      if (!stream) return;
      const next = !get().camOn;
      stream.getVideoTracks().forEach((t) => (t.enabled = next));
      set({ camOn: next });
      if (livekitRoom) void livekitRoom.localParticipant.setCameraEnabled(next);
    },

    startGroupCall: async (conversationId, media) => {
      const socket = getSocket();
      if (!socket) return;

      if (get().call) get().hangup();
      if (get().groupCall) get().leaveGroupCall();
      set({ error: null });

      try {
        const { mode } = await api.get<{ mode: 'livekit' | 'mesh' }>('/calls/config');

        // Minta izin kamera/mikrofon lebih dulu: kalau ditolak, jangan pernah
        // mengumumkan panggilan ke seluruh grup.
        const stream = await getLocalStream(media);
        set({ localStream: stream });

        socket.emit('groupcall:start', { conversationId, media, mode });
        await get().joinGroupCall({ callId: '', conversationId, media, stream });
      } catch (err) {
        set({ error: describeMediaError(err) });
        stopStream(get().localStream);
        set({ localStream: null, groupCall: null });
      }
    },

    joinGroupCall: async ({ callId, conversationId, media, stream: provided }) => {
      const socket = getSocket();
      const me = useAuth.getState().user;
      if (!socket || !me) return;

      set({
        groupCall: {
          conversationId,
          callId,
          mode: 'mesh',
          media,
          joined: false,
          participants: [{ userId: me.id, name: me.username }],
        },
      });

      const { mode } = await api.get<{ mode: 'livekit' | 'mesh' }>('/calls/config');

      try {
        const stream = provided ?? (await getLocalStream(media));
        stopStream(get().localStream);
        set({ localStream: stream });

        if (mode === 'livekit') {
          await joinWithLiveKit(conversationId, media, set);
        } else {
          const conversation = useChat.getState().conversations.find((c) => c.id === conversationId);
          const names: Record<string, string> = {};
          conversation?.members.forEach((m) => (names[m.id] = m.username));

          mesh = new GroupMesh({
            callId,
            conversationId,
            selfId: me.id,
            socket,
            localStream: stream,
            names,
            onPeersChanged: (peers) => {
              set((state) =>
                state.groupCall
                  ? {
                      groupCall: {
                        ...state.groupCall,
                        participants: [
                          { userId: me.id, name: me.username },
                          ...peers
                            .filter((p) => p.userId !== me.id)
                            .map((p) => ({ userId: p.userId, name: p.name, stream: p.stream })),
                        ],
                      },
                    }
                  : {}
              );
            },
          });
          await mesh.join();
        }

        set((state) => (state.groupCall ? { groupCall: { ...state.groupCall, mode } } : {}));
      } catch (err) {
        set({ error: describeMediaError(err) });
        get().leaveGroupCall();
      }
    },

    leaveGroupCall: () => {
      const socket = getSocket();
      const groupCall = get().groupCall;
      if (socket && groupCall?.callId) {
        socket.emit('groupcall:leave', { callId: groupCall.callId });
      }
      mesh?.leave();
      mesh = null;
      if (livekitRoom) {
        void livekitRoom.disconnect();
        livekitRoom = null;
      }
      stopStream(get().localStream);
      set({ groupCall: null, localStream: null });
    },

    reset: () => {
      bound = false;
      cleanup();
      set({ incoming: null, groupCall: null, error: null });
    },
  };
});

async function joinWithLiveKit(
  conversationId: string,
  media: CallMedia,
  set: (partial: Partial<CallState> | ((s: CallState) => Partial<CallState>)) => void
): Promise<void> {
  const { token, url } = await api.post<{ token: string; url: string }>(`/calls/${conversationId}/token`);
  const { Room, RoomEvent } = await import('livekit-client');

  const room = new Room({ adaptiveStream: true, dynacast: true });
  livekitRoom = room as unknown as typeof livekitRoom;

  interface RemoteParticipant {
    identity: string;
    name?: string;
  }

  /** Tambah/ganti satu track remote ke tile peserta yang benar (berdasarkan identity). */
  function upsertRemoteTrack(participant: RemoteParticipant, mediaStreamTrack: MediaStreamTrack): void {
    const userId = participant.identity;
    set((state) => {
      if (!state.groupCall) return {};
      const existing = state.groupCall.participants.find((p) => p.userId === userId);

      if (!existing) {
        const stream = new MediaStream([mediaStreamTrack]);
        return {
          groupCall: {
            ...state.groupCall,
            participants: [
              ...state.groupCall.participants,
              { userId, name: participant.name || userId.slice(0, 6), stream },
            ],
          },
        };
      }

      const stream = existing.stream ?? new MediaStream();
      // Hindari track ganda bila event yang sama datang dua kali.
      if (!stream.getTracks().some((t) => t.id === mediaStreamTrack.id)) {
        stream.addTrack(mediaStreamTrack);
      }
      return {
        groupCall: {
          ...state.groupCall,
          participants: state.groupCall.participants.map((p) =>
            p.userId === userId ? { ...p, stream } : p
          ),
        },
      };
    });
  }

  room.on(RoomEvent.TrackSubscribed, (track, _pub, participant) => {
    upsertRemoteTrack(participant as unknown as RemoteParticipant, track.mediaStreamTrack);
  });

  room.on(RoomEvent.ParticipantDisconnected, (participant) => {
    const userId = (participant as unknown as RemoteParticipant).identity;
    set((state) =>
      state.groupCall
        ? {
            groupCall: {
              ...state.groupCall,
              participants: state.groupCall.participants.filter((p) => p.userId !== userId),
            },
          }
        : {}
    );
  });

  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    const speakingIds = new Set(
      (speakers as unknown as RemoteParticipant[]).map((s) => s.identity)
    );
    set((state) =>
      state.groupCall
        ? {
            groupCall: {
              ...state.groupCall,
              participants: state.groupCall.participants.map((p) => ({
                ...p,
                speaking: speakingIds.has(p.userId),
              })),
            },
          }
        : {}
    );
  });

  await room.connect(url, token);
  await room.localParticipant.setMicrophoneEnabled(true);
  await room.localParticipant.setCameraEnabled(media === 'video');

  // Daftarkan peserta yang sudah ada di room sebelum kita bergabung.
  const remote = (room as unknown as { remoteParticipants: Map<string, RemoteParticipant> })
    .remoteParticipants;
  if (remote) {
    set((state) => {
      if (!state.groupCall) return {};
      const known = new Set(state.groupCall.participants.map((p) => p.userId));
      const added = Array.from(remote.values())
        .filter((p) => !known.has(p.identity))
        .map((p) => ({ userId: p.identity, name: p.name || p.identity.slice(0, 6) }));
      return added.length > 0
        ? { groupCall: { ...state.groupCall, participants: [...state.groupCall.participants, ...added] } }
        : {};
    });
  }

  set((state) =>
    state.groupCall ? { groupCall: { ...state.groupCall, joined: true, mode: 'livekit' } } : {}
  );
}

type Setter = (partial: Partial<CallState> | ((s: CallState) => Partial<CallState>)) => void;

async function startCallerPeer(
  socket: Socket,
  call: ActiveCall,
  set: Setter,
  get: () => CallState
): Promise<void> {
  try {
    const stream = await getLocalStream(call.media);
    stopStream(get().localStream); // lepaskan stream lama agar mic/kamera lama padam
    set({ localStream: stream });

    peer = createPeer(stream, {
      onIceCandidate: (candidate) =>
        socket.emit('call:signal', { toUserId: call.peerId, data: { candidate } }),
      onTrack: (remote) => set({ remoteStream: remote }),
      onConnectionState: (state) => {
        if (state === 'connected') {
          set((s) => (s.call ? { call: { ...s.call, connected: true } } : {}));
        }
      },
      onFailure: (message) => set({ error: message }),
    });

    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    socket.emit('call:signal', { toUserId: call.peerId, data: { sdp: peer.pc.localDescription } });
  } catch (err) {
    set({ error: describeMediaError(err) });
    get().hangup();
  }
}

async function startCalleePeer(
  socket: Socket,
  call: ActiveCall,
  sdp: RTCSessionDescriptionInit,
  set: Setter,
  get: () => CallState
): Promise<void> {
  const stream = await getLocalStream(call.media);
  stopStream(get().localStream); // lepaskan stream lama agar mic/kamera lama padam
  set({ localStream: stream });

  peer = createPeer(stream, {
    onIceCandidate: (candidate) =>
      socket.emit('call:signal', { toUserId: call.peerId, data: { candidate } }),
    onTrack: (remote) => set({ remoteStream: remote }),
    onConnectionState: (state) => {
      if (state === 'connected') {
        set((s) => (s.call ? { call: { ...s.call, connected: true } } : {}));
      }
    },
    onFailure: (message) => set({ error: message }),
  });

  await peer.pc.setRemoteDescription(sdp);
  const answer = await peer.pc.createAnswer();
  await peer.pc.setLocalDescription(answer);
  socket.emit('call:signal', { toUserId: call.peerId, data: { sdp: peer.pc.localDescription } });
}

function attachCallListeners(socket: Socket, set: Setter, get: () => CallState): void {
  socket.on('call:incoming', (payload: IncomingCall) => {
    set({ incoming: payload });
  });

  socket.on('call:accepted', (payload: { callId: string }) => {
    const call = get().call;
    if (!call) return;
    const updated: ActiveCall = { ...call, callId: payload.callId, startedAt: Date.now() };
    set({ call: updated });
    void startCallerPeer(socket, updated, set, get);
  });

  socket.on('call:rejected', () => {
    set({ call: null, error: 'Panggilan ditolak' });
    stopStream(get().localStream);
    set({ localStream: null });
  });

  socket.on('call:ended', () => {
    peer?.close();
    peer = null;
    stopStream(get().localStream);
    stopStream(get().remoteStream);
    set({ call: null, localStream: null, remoteStream: null, incoming: null });
  });

  socket.on('call:signal', async (payload: { fromUserId: string; data: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } }) => {
    const call = get().call;
    if (!call) return;

    try {
      if (payload.data.sdp) {
        if (payload.data.sdp.type === 'offer' && call.role === 'callee' && !peer) {
          await startCalleePeer(socket, call, payload.data.sdp, set, get);
        } else if (peer) {
          await peer.pc.setRemoteDescription(payload.data.sdp);
        }
      } else if (payload.data.candidate && peer) {
        await peer.pc.addIceCandidate(payload.data.candidate);
      }
    } catch (err) {
      console.error('gagal memproses sinyal', err);
    }
  });

  socket.on('groupcall:incoming', (payload: { callId: string; conversationId: string; media: CallMedia }) => {
    if (get().groupCall) return;
    set({ incoming: null });
    // Bergabung otomatis: panggilan grup tidak berdering, hanya muncul tawaran gabung.
    void get().joinGroupCall(payload);
  });
}
