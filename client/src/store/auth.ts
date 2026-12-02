import { create } from 'zustand';
import { api } from '../lib/api';
import { connectSocket, disconnectSocket } from '../lib/socket';
import { clearAuth, loadAuth, saveAuth } from '../lib/storage';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  avatarUrl?: string | null;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  error: string | null;
  busy: boolean;
  hydrate: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  /** Simpan foto profil baru (atau null untuk menghapus). */
  setAvatar: (avatarUrl: string | null) => Promise<void>;
  logout: () => void;
}

export const useAuth = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  error: null,
  busy: false,

  hydrate: () => {
    const stored = loadAuth();
    if (!stored) return;
    set({ token: stored.token, user: stored.user });
    connectSocket(stored.token);
  },

  login: async (email, password) => {
    set({ busy: true, error: null });
    try {
      const res = await api.post<{ token: string; user: AuthUser }>('/auth/login', { email, password });
      saveAuth({ token: res.token, user: res.user });
      connectSocket(res.token);
      set({ token: res.token, user: res.user, busy: false });
    } catch (err) {
      set({ error: (err as Error).message, busy: false });
    }
  },

  register: async (username, email, password) => {
    set({ busy: true, error: null });
    try {
      await api.post('/auth/register', { username, email, password });
      const res = await api.post<{ token: string; user: AuthUser }>('/auth/login', { email, password });
      saveAuth({ token: res.token, user: res.user });
      connectSocket(res.token);
      set({ token: res.token, user: res.user, busy: false });
    } catch (err) {
      set({ error: (err as Error).message, busy: false });
    }
  },

  setAvatar: async (avatarUrl) => {
    const { token, user } = get();
    if (!token || !user) return;

    const updated = await api.put<AuthUser>('/auth/me', { avatarUrl });
    const nextUser = { ...user, avatarUrl: updated.avatarUrl ?? null };
    saveAuth({ token, user: nextUser });
    set({ user: nextUser });
  },

  logout: () => {
    disconnectSocket();
    clearAuth();
    set({ token: null, user: null, error: null });
  },
}));
