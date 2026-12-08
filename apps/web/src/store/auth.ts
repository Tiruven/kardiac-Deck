import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UserProfile } from '@card-game/shared';
import { api } from '../services/api.js';

export interface AuthState {
  readonly token: string | null;
  readonly user: UserProfile | null;
  readonly loading: boolean;
  readonly error: string | null;
  clearError: () => void;
  loginAsGuest: (name?: string, language?: 'en' | 'fr' | 'mfe') => Promise<UserProfile>;
  registerEmail: (
    email: string,
    password: string,
    name?: string,
    language?: 'en' | 'fr' | 'mfe',
  ) => Promise<UserProfile>;
  loginEmail: (email: string, password: string) => Promise<UserProfile>;
  loginGoogle: (email: string, name?: string) => Promise<UserProfile>;
  upgradeGuest: (email: string, password: string, name?: string) => Promise<UserProfile>;
  updateProfile: (patch: {
    name?: string;
    avatar?: string;
    language?: 'en' | 'fr' | 'mfe';
  }) => Promise<UserProfile>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      loading: false,
      error: null,
      clearError: () => set({ error: null }),

      loginAsGuest: async (name, language = 'en') => {
        set({ loading: true, error: null });
        try {
          const session = await api.createGuest(name, language);
          set({ token: session.token, user: session.user, loading: false });
          return session.user;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed';
          set({ loading: false, error: message });
          throw err;
        }
      },

      registerEmail: async (email, password, name, language = 'en') => {
        set({ loading: true, error: null });
        try {
          const session = await api.registerEmail(email, password, name, language);
          set({ token: session.token, user: session.user, loading: false });
          return session.user;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed';
          set({ loading: false, error: message });
          throw err;
        }
      },

      loginEmail: async (email, password) => {
        set({ loading: true, error: null });
        try {
          const session = await api.loginEmail(email, password);
          set({ token: session.token, user: session.user, loading: false });
          return session.user;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed';
          set({ loading: false, error: message });
          throw err;
        }
      },

      loginGoogle: async (email, name) => {
        set({ loading: true, error: null });
        try {
          const session = await api.loginGoogle(email, name);
          set({ token: session.token, user: session.user, loading: false });
          return session.user;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed';
          set({ loading: false, error: message });
          throw err;
        }
      },

      upgradeGuest: async (email, password, name) => {
        const token = get().token;
        if (!token) throw new Error('Not signed in');
        set({ loading: true, error: null });
        try {
          const session = await api.upgradeGuest(token, email, password, name);
          set({ token: session.token, user: session.user, loading: false });
          return session.user;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed';
          set({ loading: false, error: message });
          throw err;
        }
      },

      updateProfile: async (patch) => {
        const token = get().token;
        if (!token) throw new Error('Not signed in');
        set({ loading: true, error: null });
        try {
          const { user } = await api.updateProfile(token, patch);
          set({ user, loading: false });
          return user;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed';
          set({ loading: false, error: message });
          throw err;
        }
      },

      logout: () => set({ token: null, user: null, error: null }),
    }),
    {
      name: 'card-game-auth-v1',
    },
  ),
);
