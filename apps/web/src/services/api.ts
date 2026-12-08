import { Client } from 'colyseus.js';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminReportEntry,
  AuthSession,
  FriendSummary,
  LeaderboardEntry,
  LeaderboardScope,
  MatchReplayResult,
  PlayerMetaProfile,
  PublicRoomSummary,
  RoomInvite,
  TitleDefinition,
  UserProfile,
} from '@card-game/shared';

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

  getFriends(token: string): Promise<{ friends: FriendSummary[]; invites: RoomInvite[] }> {
    return apiRequest<{ friends: FriendSummary[]; invites: RoomInvite[] }>('/api/friends', { token });
  },

  searchUsers(
    token: string,
    q: string,
  ): Promise<{
    users: Array<{
      userId: string;
      name: string;
      avatar: string;
      friendCode: string;
      selectedTitleId: string | null;
    }>;
  }> {
    return apiRequest(`/api/friends/search?q=${encodeURIComponent(q)}`, { token });
  },

  sendFriendRequest(token: string, target: string): Promise<{ ok: boolean; status: string }> {
    return apiRequest('/api/friends/request', {
      method: 'POST',
      token,
      body: JSON.stringify({ target }),
    });
  },

  respondFriendRequest(token: string, fromUserId: string, accept: boolean): Promise<{ ok: boolean }> {
    return apiRequest('/api/friends/respond', {
      method: 'POST',
      token,
      body: JSON.stringify({ fromUserId, accept }),
    });
  },

  blockUser(token: string, targetUserId: string, unblock = false): Promise<{ ok: boolean }> {
    return apiRequest('/api/friends/block', {
      method: 'POST',
      token,
      body: JSON.stringify({ targetUserId, unblock }),
    });
  },

  sendInvite(
    token: string,
    payload: { toUserId: string; roomId: string; roomCode: string; gameId: string },
  ): Promise<{ ok: boolean; invite: RoomInvite }> {
    return apiRequest('/api/friends/invite', {
      method: 'POST',
      token,
      body: JSON.stringify(payload),
    });
  },

  getMetaProfile(
    token: string,
  ): Promise<{ profile: PlayerMetaProfile | null; titles: TitleDefinition[] }> {
    return apiRequest('/api/meta/profile', { token });
  },

  selectTitle(token: string, titleId: string | null): Promise<{ ok: boolean; user: UserProfile }> {
    return apiRequest('/api/meta/title', {
      method: 'POST',
      token,
      body: JSON.stringify({ titleId }),
    });
  },

  getLeaderboard(
    params: { scope: LeaderboardScope; gameId?: string },
    token?: string | null,
  ): Promise<{ entries: LeaderboardEntry[] }> {
    const query = new URLSearchParams({
      scope: params.scope,
      gameId: params.gameId ?? 'all',
    }).toString();
    return apiRequest(`/api/leaderboards?${query}`, { token });
  },

  getMatchReplay(matchId: string): Promise<{ replay: MatchReplayResult }> {
    return apiRequest(`/api/matches/${encodeURIComponent(matchId)}/replay`);
  },

  getAdminReports(): Promise<{ reports: AdminReportEntry[] }> {
    return apiRequest('/api/admin/reports');
  },

  updateAdminReport(
    id: string,
    status: 'open' | 'reviewed' | 'dismissed',
  ): Promise<{ report: AdminReportEntry }> {
    return apiRequest(`/api/admin/reports/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  sendTelemetry(type: string, payload: Record<string, unknown>): Promise<{ ok: boolean }> {
    return apiRequest('/api/telemetry/event', {
      method: 'POST',
      body: JSON.stringify({ type, payload }),
    });
  },
};
