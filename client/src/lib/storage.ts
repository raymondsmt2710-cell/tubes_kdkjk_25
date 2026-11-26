const TOKEN_KEY = 'chatapp.auth';

export interface StoredAuth {
  token: string;
  user: { id: string; username: string; email: string; avatarUrl?: string | null };
}

export function loadAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuth;
    if (!parsed?.token) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuth(auth: StoredAuth): void {
  localStorage.setItem(TOKEN_KEY, JSON.stringify(auth));
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
}
