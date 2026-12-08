import { createServer, type Server as HttpServer } from 'node:http';
import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { AuthError, AuthService } from './auth.js';
import { PresenceService } from './presence.js';
import { MatchPersistenceService } from './persistence.js';
import { RoomDirectory } from './rooms/RoomDirectory.js';
import { PlatformLobbyRoom } from './rooms/PlatformLobbyRoom.js';
import { CardGameRoom } from './rooms/CardGameRoom.js';

export interface PlatformServerOptions {
  readonly port?: number;
  readonly auth?: AuthService;
  readonly presence?: PresenceService;
  readonly persistence?: MatchPersistenceService;
}

export interface PlatformServerInstance {
  readonly app: Express;
  readonly httpServer: HttpServer;
  readonly gameServer: Server;
  readonly auth: AuthService;
  readonly presence: PresenceService;
  readonly persistence: MatchPersistenceService;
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

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, rooms: directory.listPublic().length });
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

  const httpServer = createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
  });

  gameServer.define('lobby', PlatformLobbyRoom, { directory });
  gameServer.define('game_room', CardGameRoom, { auth, presence, directory, persistence });

  return {
    app,
    httpServer,
    gameServer,
    auth,
    presence,
    persistence,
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
