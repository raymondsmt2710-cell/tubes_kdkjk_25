import { create } from 'zustand';
import type { Socket } from 'socket.io-client';
import { getSocket } from '../lib/socket';
import { useAuth } from './auth';
import { useChat } from './chat';
import { createPeer, getLocalStream, stopStream, type PeerHandle } from '../webrtc/peer';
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
  joinGroupCall: (incoming: { callId: string; conversationId: string; media: CallMedia }) => Promise<void>;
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
      set({ error: null });
      socket.emit('call:invite', { toUserId: peerId, conversationId, media });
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
      set({ error: null });
      try {
        const { mode } = await api.get<{ mode: 'livekit' | 'mesh' }>('/calls/config');
        socket.emit('groupcall:start', { conversationId, media });
        await get().joinGroupCall({ callId: '', conversationId, media });
        set((state) => ({
          groupCall: state.groupCall ? { ...state.groupCall, mode } : null,
        }));
      } catch (err) {
        set({ error: (err as Error).message });
      }
    },

    joinGroupCall: async ({ callId, conversationId, media }) => {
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
        const stream = await getLocalStream(media);
        set({ localStream: stream });

        if (mode === 'livekit') {
          await joinWithLiveKit(conversationId, media, stream, set);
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
        set({ error: `Tidak bisa memakai kamera/mikrofon: ${(err as Error).message}` });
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
  stream: MediaStream,
  set: (partial: Partial<CallState> | ((s: CallState) => Partial<CallState>)) => void
): Promise<void> {
  const { token, url } = await api.post<{ token: string; url: string }>(`/calls/${conversationId}/token`);
  const { Room, RoomEvent } = await import('livekit-client');

  const room = new Room({ adaptiveStream: true, dynacast: true });
  livekitRoom = room as unknown as typeof livekitRoom;

  room.on(RoomEvent.TrackSubscribed, (track) => {
    const el = (track as { attach: () => HTMLMediaElement }).attach();
    const streamAttached = (el as HTMLMediaElement & { srcObject?: MediaStream }).srcObject;
    if (streamAttached) {
      set((state) =>
        state.groupCall
          ? {
              groupCall: {
                ...state.groupCall,
                participants: state.groupCall.participants.map((p) =>
                  p.stream ? p : { ...p, stream: streamAttached as MediaStream }
                ),
              },
            }
          : {}
      );
    }
  });

  await room.connect(url, token);
  await room.localParticipant.setMicrophoneEnabled(true);
  await room.localParticipant.setCameraEnabled(media === 'video');

  set((state) =>
    state.groupCall ? { groupCall: { ...state.groupCall, joined: true, mode: 'livekit' } } : {}
  );
  void stream;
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
    });

    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    socket.emit('call:signal', { toUserId: call.peerId, data: { sdp: peer.pc.localDescription } });
  } catch (err) {
    set({ error: `Tidak bisa memakai kamera/mikrofon: ${(err as Error).message}` });
    get().hangup();
  }
}

async function startCalleePeer(
  socket: Socket,
  call: ActiveCall,
  sdp: RTCSessionDescriptionInit,
  set: Setter
): Promise<void> {
  const stream = await getLocalStream(call.media);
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
          await startCalleePeer(socket, call, payload.data.sdp, set);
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
