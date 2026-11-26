import type { Socket } from 'socket.io-client';
import { ICE_SERVERS } from './peer';

export interface MeshPeer {
  userId: string;
  name: string;
  stream?: MediaStream;
}

interface GroupMeshOptions {
  callId: string;
  conversationId: string;
  selfId: string;
  socket: Socket;
  localStream: MediaStream;
  /** Peta userId -> username, supaya tile menampilkan nama, bukan potongan id. */
  names?: Record<string, string>;
  onPeersChanged: (peers: MeshPeer[]) => void;
}

/**
 * Mesh P2P untuk panggilan grup: satu RTCPeerConnection per peserta.
 *
 * Negosiasi memakai pola "polite peer": hanya sisi dengan id lebih kecil yang
 * membuat offer, sehingga tidak ada glare ketika dua peserta bergabung bersamaan.
 */
export class GroupMesh {
  private readonly opts: GroupMeshOptions;
  private readonly peers = new Map<string, RTCPeerConnection>();
  private readonly remoteStreams = new Map<string, MediaStream>();
  private readonly names = new Map<string, string>();

  constructor(opts: GroupMeshOptions) {
    this.opts = opts;
    Object.entries(opts.names ?? {}).forEach(([id, name]) => this.names.set(id, name));
  }

  async join(): Promise<void> {
    const { socket, callId, conversationId } = this.opts;

    socket.on('groupcall:joined', this.handleJoined);
    socket.on('groupcall:peer_joined', this.handlePeerJoined);
    socket.on('groupcall:signal', this.handleSignal);
    socket.on('groupcall:peer_left', this.handlePeerLeft);

    const joined = new Promise<void>((resolve) => {
      socket.once('groupcall:joined', () => resolve());
    });
    socket.emit('groupcall:join', { callId, conversationId });
    await joined;
  }

  private emitPeers(): void {
    this.opts.onPeersChanged(
      Array.from(this.peers.keys()).map((userId) => ({
        userId,
        name: this.peerName(userId),
        stream: this.remoteStreams.get(userId),
      }))
    );
  }

  private peerName(userId: string): string {
    return this.names.get(userId) ?? userId.slice(0, 6);
  }

  private readonly handleJoined = async (payload: { peers: string[] }): Promise<void> => {
    for (const peerId of payload.peers) {
      if (peerId === this.opts.selfId) continue;
      // Kita pendatang baru: kitalah yang menawarkan ke peer lama.
      await this.addPeer(peerId, true);
    }
    this.emitPeers();
  };

  private readonly handlePeerJoined = async (payload: { userId: string }): Promise<void> => {
    if (payload.userId === this.opts.selfId) return;
    await this.addPeer(payload.userId, false);
    this.emitPeers();
  };

  private readonly handlePeerLeft = (payload: { userId: string }): void => {
    this.removePeer(payload.userId);
    this.emitPeers();
  };

  private readonly handleSignal = async (payload: {
    fromUserId: string;
    data: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
  }): Promise<void> => {
    let pc = this.peers.get(payload.fromUserId);
    if (!pc) {
      await this.addPeer(payload.fromUserId, false);
      pc = this.peers.get(payload.fromUserId);
    }
    if (!pc) return;

    try {
      if (payload.data.sdp) {
        await pc.setRemoteDescription(payload.data.sdp);
        if (payload.data.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.opts.socket.emit('groupcall:signal', {
            callId: this.opts.callId,
            toUserId: payload.fromUserId,
            data: { sdp: pc.localDescription },
          });
        }
      } else if (payload.data.candidate) {
        await pc.addIceCandidate(payload.data.candidate);
      }
    } catch (err) {
      console.error('mesh: gagal memproses sinyal', err);
    }
  };

  private async addPeer(userId: string, initiator: boolean): Promise<void> {
    if (this.peers.has(userId)) return;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.peers.set(userId, pc);

    this.opts.localStream.getTracks().forEach((track) => pc.addTrack(track, this.opts.localStream));

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.opts.socket.emit('groupcall:signal', {
          callId: this.opts.callId,
          toUserId: userId,
          data: { candidate: e.candidate },
        });
      }
    };

    pc.ontrack = (e) => {
      if (e.streams[0]) {
        this.remoteStreams.set(userId, e.streams[0]);
        this.emitPeers();
      }
    };

    if (initiator) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.opts.socket.emit('groupcall:signal', {
          callId: this.opts.callId,
          toUserId: userId,
          data: { sdp: pc.localDescription },
        });
      } catch (err) {
        console.error('mesh: gagal membuat offer', err);
      }
    }
  }

  private removePeer(userId: string): void {
    const pc = this.peers.get(userId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.close();
      this.peers.delete(userId);
    }
    this.remoteStreams.delete(userId);
  }

  leave(): void {
    const { socket } = this.opts;

    socket.off('groupcall:joined', this.handleJoined);
    socket.off('groupcall:peer_joined', this.handlePeerJoined);
    socket.off('groupcall:signal', this.handleSignal);
    socket.off('groupcall:peer_left', this.handlePeerLeft);

    Array.from(this.peers.keys()).forEach((id) => this.removePeer(id));
    this.names.clear();
  }
}
