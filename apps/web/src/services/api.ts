import { Client } from 'colyseus.js';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthSession, PublicRoomSummary, UserProfile } from '@card-game/shared';

export const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://127.0.0.1:2567';

export const WS_URL =
  (import.meta.env.VITE_WS_URL as string | undefined) ?? 'ws://127.0.0.1:2567';

const sbUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const sbAnon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseClient: SupabaseClient | null =
  sbUrl && sbAnon ? createClient(sbUrl, sbAnon) : null;

export function createColyseusClient(): Client {
  return new Client(WS_URL);
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  createGuest(name?: string, language: 'en' | 'fr' | 'mfe' = 'en'): Promise<AuthSession> {
    return apiRequest<AuthSession>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ name, language }),
    });
  },

  registerEmail(
    email: string,
    password: string,
    name?: string,
    language: 'en' | 'fr' | 'mfe' = 'en',
  ): Promise<AuthSession> {
    return apiRequest<AuthSession>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name, language }),
    });
  },

  loginEmail(email: string, password: string): Promise<AuthSession> {
    return apiRequest<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  loginGoogle(email: string, name?: string): Promise<AuthSession> {
    return apiRequest<AuthSession>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    });
  },

  upgradeGuest(
    token: string,
    email: string,
    password: string,
    name?: string,
  ): Promise<AuthSession> {
    return apiRequest<AuthSession>('/api/auth/upgrade', {
      method: 'POST',
      token,
      body: JSON.stringify({ email, password, name }),
    });
  },

  updateProfile(
    token: string,
    patch: {
      name?: string;
      avatar?: string;
      language?: 'en' | 'fr' | 'mfe';
      preferredSettings?: Record<string, unknown>;
    },
  ): Promise<{ user: UserProfile }> {
    return apiRequest<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      token,
      body: JSON.stringify(patch),
    });
  },

  listRooms(gameId?: string): Promise<{ rooms: PublicRoomSummary[] }> {
    const query = gameId ? `?gameId=${encodeURIComponent(gameId)}` : '';
    return apiRequest<{ rooms: PublicRoomSummary[] }>(`/api/rooms${query}`);
  },

  findRoomByCode(code: string): Promise<{ room: PublicRoomSummary }> {
    return apiRequest<{ room: PublicRoomSummary }>(
      `/api/rooms/code/${encodeURIComponent(code.trim().toUpperCase())}`,
    );
  },

  quickPlay(gameId?: string): Promise<{ room: PublicRoomSummary }> {
    return apiRequest<{ room: PublicRoomSummary }>('/api/rooms/quick-play', {
      method: 'POST',
      body: JSON.stringify({ gameId }),
    });
  },
};
