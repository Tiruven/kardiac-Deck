import { createServer, type Server as HttpServer } from 'node:http';
import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { AuthError, AuthService } from './auth.js';
import { PresenceService } from './presence.js';
import { MatchPersistenceService } from './persistence.js';
import { MetaService } from './meta.js';
import { RoomDirectory } from './rooms/RoomDirectory.js';
import { PlatformLobbyRoom } from './rooms/PlatformLobbyRoom.js';
import { CardGameRoom } from './rooms/CardGameRoom.js';

export interface PlatformServerOptions {
  readonly port?: number;
  readonly auth?: AuthService;
  readonly presence?: PresenceService;
  readonly persistence?: MatchPersistenceService;
  readonly meta?: MetaService;
}

export interface PlatformServerInstance {
  readonly app: Express;
  readonly httpServer: HttpServer;
  readonly gameServer: Server;
  readonly auth: AuthService;
  readonly presence: PresenceService;
  readonly persistence: MatchPersistenceService;
  readonly meta: MetaService;
  readonly directory: RoomDirectory;
  listen: () => Promise<number>;
  close: () => Promise<void>;
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice(7).trim();
}

export function createPlatformServer(
  options: PlatformServerOptions = {},
): PlatformServerInstance {
  const port = options.port ?? Number(process.env.PORT ?? 2567);
  const auth = options.auth ?? new AuthService();
  const presence = options.presence ?? new PresenceService();
  const persistence = options.persistence ?? new MatchPersistenceService();
  const directory = new RoomDirectory();
  const meta = options.meta ?? new MetaService(auth, presence, persistence, directory);
  const startedAtMs = Date.now();
  const telemetryEvents: Array<{ type: string; payload: Record<string, unknown>; ts: number }> = [];

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    const mem = process.memoryUsage();
    res.json({
      ok: true,
      service: 'kardiac-deck-server',
      rooms: directory.listPublic().length,
      uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
      memoryMb: Math.round(mem.rss / (1024 * 1024)),
      telemetryCount: telemetryEvents.length,
    });
  });

  app.post('/api/auth/guest', async (req: Request, res: Response) => {
    const ipKey = `auth-guest:${req.ip ?? 'local'}`;
    const rl = await presence.consumeRateLimit(ipKey, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Rate limit exceeded' });
      return;
    }
    try {
      const body = (req.body ?? {}) as { name?: string; language?: 'en' | 'fr' | 'mfe' };
      const session = auth.createGuest(body.name, body.language);
      await presence.setStatus(session.user.id, 'online');
      res.json(session);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const rl = await presence.consumeRateLimit(`auth-reg:${req.ip ?? 'local'}`, 20, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Rate limit exceeded' });
      return;
    }
    try {
      const body = (req.body ?? {}) as {
        email?: string;
        password?: string;
        name?: string;
        language?: 'en' | 'fr' | 'mfe';
      };
      const session = auth.registerEmail(
        body.email ?? '',
        body.password ?? '',
        body.name,
        body.language,
      );
      await presence.setStatus(session.user.id, 'online');
      res.json(session);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const rl = await presence.consumeRateLimit(`auth-login:${req.ip ?? 'local'}`, 30, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Rate limit exceeded' });
      return;
    }
    try {
      const body = (req.body ?? {}) as { email?: string; password?: string };
      const session = auth.loginEmail(body.email ?? '', body.password ?? '');
      await presence.setStatus(session.user.id, 'online');
      res.json(session);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { email?: string; name?: string };
      const session = auth.loginGoogle(body.email ?? '', body.name);
      await presence.setStatus(session.user.id, 'online');
      res.json(session);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/auth/upgrade', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const body = (req.body ?? {}) as { email?: string; password?: string; name?: string };
      const session = auth.upgradeGuest(
        user.id,
        body.email ?? '',
        body.password ?? '',
        body.name,
      );
      res.json(session);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.get('/api/profile', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    res.json({ user });
  });

  app.patch('/api/profile', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const body = (req.body ?? {}) as {
        name?: string;
        avatar?: string;
        language?: 'en' | 'fr' | 'mfe';
        preferredSettings?: Record<string, unknown>;
      };
      const updated = auth.updateProfile(user.id, body);
      res.json({ user: updated });
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.get('/api/rooms', (req: Request, res: Response) => {
    const gameId = typeof req.query.gameId === 'string' ? req.query.gameId : undefined;
    res.json({ rooms: directory.listPublic(gameId) });
  });

  app.get('/api/rooms/code/:code', (req: Request, res: Response) => {
    const code = String(req.params.code ?? '');
    const room = directory.findByCode(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json({ room });
  });

  app.post('/api/rooms/quick-play', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { gameId?: string };
    const room = directory.findQuickPlay(body.gameId);
    if (!room) {
      res.status(404).json({ error: 'No open public room found' });
      return;
    }
    res.json({ room });
  });

  app.get('/api/presence/:userId', async (req: Request, res: Response) => {
    const userId = String(req.params.userId ?? '');
    const status = await presence.getStatus(userId);
    res.json({ userId, status });
  });

  // Phase 8: Friends, Meta Profile, Titles, Leaderboards, Replays, Moderation
  app.get('/api/friends', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const friends = await meta.listFriends(user.id);
    const invites = meta.listInvites(user.id);
    res.json({ friends, invites });
  });

  app.get('/api/friends/search', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const q = String(req.query.q ?? '');
    const users = auth
      .searchUsers(q, user.id)
      .filter((u) => !meta.isBlocked(user.id, u.id))
      .map((u) => ({
        userId: u.id,
        name: u.name,
        avatar: u.avatar,
        friendCode: u.friendCode ?? u.id.slice(0, 6).toUpperCase(),
        selectedTitleId: u.selectedTitleId ?? null,
      }));
    res.json({ users });
  });

  app.post('/api/friends/request', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const body = (req.body ?? {}) as { target?: string };
    const result = meta.sendFriendRequest(user.id, body.target ?? '');
    if (!result.ok) {
      res.status(400).json({ error: result.code });
      return;
    }
    res.json(result);
  });

  app.post('/api/friends/respond', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const body = (req.body ?? {}) as { fromUserId?: string; accept?: boolean };
    const result = meta.respondFriendRequest(user.id, body.fromUserId ?? '', Boolean(body.accept));
    res.json(result);
  });

  app.post('/api/friends/block', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const body = (req.body ?? {}) as { targetUserId?: string; unblock?: boolean };
    if (!body.targetUserId) {
      res.status(400).json({ error: 'targetUserId required' });
      return;
    }
    if (body.unblock) meta.unblockUser(user.id, body.targetUserId);
    else meta.blockUser(user.id, body.targetUserId);
    res.json({ ok: true });
  });

  app.post('/api/friends/invite', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const body = (req.body ?? {}) as {
      toUserId?: string;
      roomId?: string;
      roomCode?: string;
      gameId?: string;
    };
    const result = meta.sendInvite(
      user.id,
      body.toUserId ?? '',
      body.roomId ?? '',
      body.roomCode ?? '',
      body.gameId ?? 'blackjack',
    );
    if (!result.ok) {
      res.status(400).json({ error: result.code });
      return;
    }
    res.json(result);
  });

  app.get('/api/meta/profile', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const profile = meta.getPlayerMetaProfile(user.id);
    res.json({ profile, titles: meta.getTitleDefinitions() });
  });

  app.post('/api/meta/title', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const body = (req.body ?? {}) as { titleId?: string | null };
    const ok = meta.selectTitle(user.id, body.titleId ?? null);
    if (!ok) {
      res.status(400).json({ error: 'Title not unlocked' });
      return;
    }
    res.json({ ok: true, user: auth.getProfile(user.id) });
  });

  app.get('/api/leaderboards', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    const user = token ? await auth.verifyToken(token) : null;
    const scope = (typeof req.query.scope === 'string' ? req.query.scope : 'global') as
      | 'global'
      | 'friends'
      | 'weekly';
    const gameId = typeof req.query.gameId === 'string' ? req.query.gameId : 'all';
    const entries = meta.getLeaderboard({ scope, gameId, viewerId: user?.id });
    res.json({ entries });
  });

  app.get('/api/matches/:matchId/replay', (req: Request, res: Response) => {
    const matchId = String(req.params.matchId ?? '');
    const replay = persistence.replayMatchFromSeed(matchId);
    if (!replay) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    res.json({ replay });
  });

  app.get('/api/admin/reports', (_req: Request, res: Response) => {
    res.json({
      reports: persistence.getReports().map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  });

  app.patch('/api/admin/reports/:id', (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    const body = (req.body ?? {}) as { status?: 'open' | 'reviewed' | 'dismissed' };
    const updated = persistence.updateReportStatus(id, body.status ?? 'reviewed');
    if (!updated) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    res.json({ report: { ...updated, createdAt: updated.createdAt.toISOString() } });
  });

  app.post('/api/telemetry/event', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { type?: string; payload?: Record<string, unknown> };
    if (body.type) {
      telemetryEvents.push({
        type: String(body.type).slice(0, 64),
        payload: body.payload ?? {},
        ts: Date.now(),
      });
      if (telemetryEvents.length > 500) telemetryEvents.shift();
    }
    res.json({ ok: true });
  });

  const httpServer = createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
  });

  gameServer.define('lobby', PlatformLobbyRoom, { directory });
  gameServer.define('game_room', CardGameRoom, { auth, presence, directory, persistence, meta });

  return {
    app,
    httpServer,
    gameServer,
    auth,
    presence,
    persistence,
    meta,
    directory,
    async listen(): Promise<number> {
      await gameServer.listen(port);
      const addr = httpServer.address();
      return typeof addr === 'object' && addr ? addr.port : port;
    },
    async close(): Promise<void> {
      await gameServer.gracefullyShutdown(false);
    },
  };
}
