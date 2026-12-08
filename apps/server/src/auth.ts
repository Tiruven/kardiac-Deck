import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  validateDisplayName,
  type AuthSession,
  type UserProfile,
} from '@card-game/shared';

interface StoredUser {
  profile: UserProfile;
  passwordHash: string | null;
}

export class AuthError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export class AuthService {
  private readonly usersById = new Map<string, StoredUser>();
  private readonly userIdByEmail = new Map<string, string>();
  private readonly userIdByFriendCode = new Map<string, string>();
  private readonly secret: string;
  private readonly supabase: SupabaseClient | null;

  constructor(secret = process.env.AUTH_SECRET ?? 'dev-card-game-secret') {
    this.secret = secret;
    const sbUrl = process.env.SUPABASE_URL;
    const sbKey = process.env.SUPABASE_ANON_KEY;
    this.supabase = sbUrl && sbKey ? createClient(sbUrl, sbKey) : null;
  }

  private signToken(userId: string): string {
    const payload = Buffer.from(JSON.stringify({ sub: userId }), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  private verifyLocalToken(token: string): string | null {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = createHmac('sha256', this.secret).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        sub?: string;
      };
      return parsed.sub ?? null;
    } catch {
      return null;
    }
  }

  private assertValidName(name: string): string {
    const clean = name.trim();
    const check = validateDisplayName(clean);
    if (!check.valid) {
      throw new AuthError(`Invalid display name: ${check.reason}`, 400);
    }
    return clean;
  }

  createGuest(name?: string, language: 'en' | 'fr' | 'mfe' = 'en'): AuthSession {
    const id = randomUUID();
    const cleanName = name
      ? this.assertValidName(name)
      : `Guest-${id.slice(0, 4).toUpperCase()}`;

    const friendCode = id.slice(0, 6).toUpperCase();
    const profile: UserProfile = {
      id,
      name: cleanName,
      avatar: 'spade',
      language,
      isGuest: true,
      friendCode,
      selectedTitleId: null,
      email: null,
      preferredSettings: {},
    };
    this.usersById.set(id, { profile, passwordHash: null });
    this.userIdByFriendCode.set(friendCode, id);
    return { token: this.signToken(id), user: profile };
  }

  registerEmail(
    email: string,
    password: string,
    name?: string,
    language: 'en' | 'fr' | 'mfe' = 'en',
  ): AuthSession {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail.includes('@') || password.length < 6) {
      throw new AuthError('Valid email and password (min 6 chars) required', 400);
    }
    if (this.userIdByEmail.has(normalizedEmail)) {
      throw new AuthError('Email is already registered', 409);
    }

    const defaultName = normalizedEmail.split('@')[0] || 'Player';
    const cleanName = this.assertValidName(name ?? defaultName);
    const id = randomUUID();
    const friendCode = id.slice(0, 6).toUpperCase();
    const profile: UserProfile = {
      id,
      name: cleanName,
      avatar: 'spade',
      language,
      isGuest: false,
      friendCode,
      selectedTitleId: null,
      email: normalizedEmail,
      preferredSettings: {},
    };
    this.usersById.set(id, { profile, passwordHash: hashPassword(password) });
    this.userIdByEmail.set(normalizedEmail, id);
    this.userIdByFriendCode.set(friendCode, id);
    return { token: this.signToken(id), user: profile };
  }

  loginEmail(email: string, password: string): AuthSession {
    const normalizedEmail = email.trim().toLowerCase();
    const id = this.userIdByEmail.get(normalizedEmail);
    if (!id) {
      throw new AuthError('Invalid email or password', 401);
    }
    const record = this.usersById.get(id);
    if (!record || !record.passwordHash || !verifyPassword(password, record.passwordHash)) {
      throw new AuthError('Invalid email or password', 401);
    }
    return { token: this.signToken(id), user: record.profile };
  }

  loginGoogle(googleEmail: string, displayName?: string): AuthSession {
    const normalizedEmail = googleEmail.trim().toLowerCase();
    if (!normalizedEmail.includes('@')) {
      throw new AuthError('Valid Google email required', 400);
    }
    const existingId = this.userIdByEmail.get(normalizedEmail);
    if (existingId) {
      const existing = this.usersById.get(existingId)!;
      return { token: this.signToken(existingId), user: existing.profile };
    }
    const cleanName = this.assertValidName(displayName ?? normalizedEmail.split('@')[0] ?? 'Player');
    const id = randomUUID();
    const friendCode = id.slice(0, 6).toUpperCase();
    const profile: UserProfile = {
      id,
      name: cleanName,
      avatar: 'heart',
      language: 'en',
      isGuest: false,
      friendCode,
      selectedTitleId: null,
      email: normalizedEmail,
      preferredSettings: {},
    };
    this.usersById.set(id, { profile, passwordHash: null });
    this.userIdByEmail.set(normalizedEmail, id);
    this.userIdByFriendCode.set(friendCode, id);
    return { token: this.signToken(id), user: profile };
  }

  upgradeGuest(userId: string, email: string, password: string, name?: string): AuthSession {
    const record = this.usersById.get(userId);
    if (!record) {
      throw new AuthError('User not found', 404);
    }
    if (!record.profile.isGuest) {
      throw new AuthError('Account is already upgraded', 400);
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail.includes('@') || password.length < 6) {
      throw new AuthError('Valid email and password (min 6 chars) required', 400);
    }
    if (this.userIdByEmail.has(normalizedEmail)) {
      throw new AuthError('Email is already registered', 409);
    }
    const nextName = name ? this.assertValidName(name) : record.profile.name;
    const nextProfile: UserProfile = {
      ...record.profile,
      name: nextName,
      isGuest: false,
      email: normalizedEmail,
    };
    this.usersById.set(userId, {
      profile: nextProfile,
      passwordHash: hashPassword(password),
    });
    this.userIdByEmail.set(normalizedEmail, userId);
    return { token: this.signToken(userId), user: nextProfile };
  }

  getProfile(userId: string): UserProfile | null {
    return this.usersById.get(userId)?.profile ?? null;
  }

  findUserByFriendCode(code: string): UserProfile | null {
    const clean = code.trim().toUpperCase();
    const id = this.userIdByFriendCode.get(clean);
    return id ? this.getProfile(id) : null;
  }

  searchUsers(query: string, excludeUserId?: string): UserProfile[] {
    const q = query.trim().toLowerCase();
    const results: UserProfile[] = [];
    for (const { profile } of this.usersById.values()) {
      if (excludeUserId && profile.id === excludeUserId) continue;
      if (
        !q ||
        profile.name.toLowerCase().includes(q) ||
        (profile.friendCode?.toLowerCase().includes(q) ?? false)
      ) {
        results.push(profile);
      }
      if (results.length >= 20) break;
    }
    return results;
  }

  setSelectedTitle(userId: string, titleId: string | null): UserProfile | null {
    const record = this.usersById.get(userId);
    if (!record) return null;
    const nextProfile: UserProfile = { ...record.profile, selectedTitleId: titleId };
    this.usersById.set(userId, { ...record, profile: nextProfile });
    return nextProfile;
  }

  updateProfile(
    userId: string,
    patch: {
      name?: string;
      avatar?: string;
      language?: 'en' | 'fr' | 'mfe';
      preferredSettings?: Record<string, unknown>;
    },
  ): UserProfile {
    const record = this.usersById.get(userId);
    if (!record) {
      throw new AuthError('User not found', 404);
    }
    const nextName = patch.name !== undefined ? this.assertValidName(patch.name) : record.profile.name;
    const nextProfile: UserProfile = {
      ...record.profile,
      name: nextName,
      avatar: patch.avatar ?? record.profile.avatar,
      language: patch.language ?? record.profile.language,
      preferredSettings: patch.preferredSettings ?? record.profile.preferredSettings,
    };
    this.usersById.set(userId, {
      ...record,
      profile: nextProfile,
    });
    return nextProfile;
  }

  async verifyToken(token: string): Promise<UserProfile | null> {
    const localId = this.verifyLocalToken(token);
    if (localId) {
      return this.getProfile(localId);
    }
    if (this.supabase) {
      const { data, error } = await this.supabase.auth.getUser(token);
      if (error || !data.user) {
        return null;
      }
      const existing = this.getProfile(data.user.id);
      if (existing) {
        return existing;
      }
      const email = data.user.email ?? null;
      const fallbackName = email ? email.split('@')[0]! : `User-${data.user.id.slice(0, 4)}`;
      const profile: UserProfile = {
        id: data.user.id,
        name: fallbackName,
        avatar: 'spade',
        language: 'en',
        isGuest: Boolean(data.user.is_anonymous),
        email,
        preferredSettings: {},
      };
      this.usersById.set(profile.id, { profile, passwordHash: null });
      return profile;
    }
    return null;
  }
}
