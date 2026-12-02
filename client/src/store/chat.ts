import { create } from 'zustand';
import type { Socket } from 'socket.io-client';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useAuth } from './auth';

export interface Member {
  id: string;
  username: string;
  avatarUrl: string | null;
  role: string;
}

export interface ConversationSummary {
  id: string;
  type: 'PRIVATE' | 'GROUP';
  name: string | null;
  displayName: string;
  avatarInitials: string;
  members: Member[];
  lastMessage: { id: string; content: string; type: string; createdAt: string; senderId: string } | null;
  unreadCount: number;
  lastReadAt: string | null;
  updatedAt: string;
}

export type MessageStatus = 'sending' | 'sent' | 'read' | 'failed';

export interface ChatMessage {
  id: string;
  tempId?: string;
  conversationId: string;
  senderId: string;
  senderUsername?: string;
  type: string;
  content: string;
  createdAt: string;
  status: MessageStatus;
}

interface ChatState {
  conversations: ConversationSummary[];
  activeId: string | null;
  messages: Record<string, ChatMessage[]>;
  typing: Record<string, string[]>;
  presence: Record<string, boolean>;
  loading: boolean;
  error: string | null;

  bindSocket: () => void;
  loadConversations: () => Promise<void>;
  loadMore: (conversationId: string) => Promise<void>;
  openConversation: (id: string) => Promise<void>;
  closeConversation: () => void;
  sendMessage: (conversationId: string, content: string, type: string) => Promise<void>;
  sendVoiceNote: (conversationId: string, blob: Blob, duration: number) => Promise<void>;
  sendTyping: (conversationId: string, isTyping: boolean) => void;
  startPrivate: (userId: string) => Promise<string>;
  createGroup: (name: string, memberIds: string[]) => Promise<string>;
  addMember: (conversationId: string, userId: string) => Promise<void>;
  reset: () => void;
}

let bound = false;

export const useChat = create<ChatState>((set, get) => ({
  conversations: [],
  activeId: null,
  messages: {},
  typing: {},
  presence: {},
  loading: false,
  error: null,

  bindSocket: () => {
    if (bound) return;
    const socket = getSocket();
    if (!socket) return;
    bound = true;
    attachListeners(socket, set, get);
  },

  loadConversations: async () => {
    set({ loading: true, error: null });
    try {
      const list = await api.get<ConversationSummary[]>('/conversations');
      set({ conversations: list, loading: false });
    } catch (err) {
      set({ error: (err as Error).message, loading: false });
    }
  },

  loadMore: async (conversationId) => {
    const existing = get().messages[conversationId] ?? [];
    const oldest = existing[existing.length - 1];
    if (!oldest) return;
    const older = await api.get<ChatMessage[]>(
      `/conversations/${conversationId}/messages?before=${encodeURIComponent(oldest.createdAt)}`
    );
    set((state) => ({
      messages: {
        ...state.messages,
        [conversationId]: [...existing, ...older.map((m) => ({ ...m, status: 'sent' as MessageStatus }))],
      },
    }));
  },

  openConversation: async (id) => {
    set({ activeId: id });
    try {
      const history = await api.get<ChatMessage[]>(`/conversations/${id}/messages`);
      set((state) => ({
        messages: {
          ...state.messages,
          [id]: history.map((m) => ({ ...m, status: 'sent' as MessageStatus })),
        },
      }));
      getSocket()?.emit('message:read', { conversationId: id });
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id === id ? { ...c, unreadCount: 0 } : c
        ),
      }));
    } catch (err) {
      set({ error: (err as Error).message });
    }
  },

  closeConversation: () => set({ activeId: null }),

  sendMessage: async (conversationId, content, type) => {
    const socket = getSocket();
    const me = useAuth.getState().user;
    if (!socket || !me) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimistic: ChatMessage = {
      id: tempId,
      tempId,
      conversationId,
      senderId: me.id,
      senderUsername: me.username,
      type,
      content,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };

    set((state) => ({
      messages: {
        ...state.messages,
        [conversationId]: [optimistic, ...(state.messages[conversationId] ?? [])],
      },
    }));

    socket.emit(
      'message:send',
      { conversationId, type, content, tempId },
      (ack: { ok?: boolean; id?: string; error?: string }) => {
        set((state) => ({
          messages: {
            ...state.messages,
            [conversationId]: (state.messages[conversationId] ?? []).map((m) =>
              m.tempId === tempId
                ? ack.ok && ack.id
                  ? { ...m, id: ack.id, status: 'sent' as MessageStatus }
                  : { ...m, status: 'failed' as MessageStatus }
                : m
            ),
          },
        }));
      }
    );
  },

  sendTyping: (conversationId, isTyping) => {
    getSocket()?.emit('typing', { conversationId, isTyping });
  },

  sendVoiceNote: async (conversationId, blob, duration) => {
    // Unggah ke server lalu kirim sebagai pesan bertipe 'audio'.
    // Durasi ikut dikirim karena skema database tidak punya kolom durasi.
    const upload = await api.upload(
      new File([blob], `voice-${Date.now()}.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`, {
        type: blob.type || 'audio/webm',
      })
    );
    await get().sendMessage(
      conversationId,
      JSON.stringify({ url: upload.url, duration: Math.round(duration * 10) / 10 }),
      'audio'
    );
  },

  startPrivate: async (userId) => {
    const conv = await api.post<ConversationSummary>('/conversations/private', { userId });
    set((state) => ({
      conversations: state.conversations.some((c) => c.id === conv.id)
        ? state.conversations
        : [conv, ...state.conversations],
    }));
    await get().openConversation(conv.id);
    return conv.id;
  },

  createGroup: async (name, memberIds) => {
    const conv = await api.post<ConversationSummary>('/conversations/group', { name, memberIds });
    set((state) => ({ conversations: [conv, ...state.conversations] }));
    await get().openConversation(conv.id);
    return conv.id;
  },

  addMember: async (conversationId, userId) => {
    await api.post(`/conversations/${conversationId}/members`, { userId });
    await get().loadConversations();
  },

  reset: () => {
    bound = false;
    set({ conversations: [], activeId: null, messages: {}, typing: {}, presence: {}, error: null });
  },
}));

type Setter = (partial: Partial<ChatState> | ((state: ChatState) => Partial<ChatState>)) => void;

function attachListeners(socket: Socket, set: Setter, get: () => ChatState): void {
  socket.on('message:new', (msg: ChatMessage) => {
    const { activeId, messages, conversations } = get();
    const mine = useAuth.getState().user?.id === msg.senderId;

    set((state) => ({
      messages: {
        ...state.messages,
        [msg.conversationId]: [
          { ...msg, status: mine || msg.conversationId === activeId ? 'sent' : 'sent' },
          ...(messages[msg.conversationId] ?? []).filter((m) => m.id !== msg.id && m.tempId !== msg.id),
        ],
      },
    }));

    if (msg.conversationId === activeId && !mine) {
      socket.emit('message:read', { conversationId: msg.conversationId });
    }

    set((state) => ({
      conversations: state.conversations
        .map((c) =>
          c.id === msg.conversationId
            ? {
                ...c,
                lastMessage: {
                  id: msg.id,
                  content: msg.content,
                  type: msg.type,
                  createdAt: msg.createdAt,
                  senderId: msg.senderId,
                },
                updatedAt: msg.createdAt,
                unreadCount:
                  msg.conversationId === activeId || mine ? 0 : c.unreadCount + 1,
              }
            : c
        )
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    }));
  });

  socket.on('typing', (payload: { conversationId: string; userId: string; isTyping: boolean }) => {
    set((state) => {
      const current = state.typing[payload.conversationId] ?? [];
      const next = payload.isTyping
        ? Array.from(new Set([...current, payload.userId]))
        : current.filter((id) => id !== payload.userId);
      return { typing: { ...state.typing, [payload.conversationId]: next } };
    });
  });

  socket.on('message:read', (payload: { conversationId: string; userId: string }) => {
    const me = useAuth.getState().user?.id;
    if (!me || payload.userId === me) return;
    set((state) => ({
      messages: {
        ...state.messages,
        [payload.conversationId]: (state.messages[payload.conversationId] ?? []).map((m) =>
          m.senderId === me ? { ...m, status: 'read' as MessageStatus } : m
        ),
      },
    }));
  });

  socket.on('presence', (payload: { userId: string; online: boolean }) => {
    set((state) => ({ presence: { ...state.presence, [payload.userId]: payload.online } }));
  });
}
