import { randomInt, randomUUID } from 'node:crypto';
import { Room, ServerError, type Client } from 'colyseus';
import { createRng, gameRegistry, type AnyGameModule } from '@card-game/engine';
import { chooseBotActionForGame } from '@card-game/bots';
import { getHintForGame, type HintLevel } from '@card-game/hints';
import {
  EMOTE_IDS,
  QUICK_PHRASES,
  SATAT_SIGNALS,
  SPECTATOR_VIEWER_ID,
  censorText,
  enforceRankedLobbySettings,
  generateRoomCode,
  lobbySettingsSchema,
  type ClientActionMessage,
  type EmoteId,
  type LobbySettings,
  type PlayerId,
  type PublicRoomSummary,
  type QuickPhraseId,
  type ReportPlayerPayload,
  type Rng,
  type RoomChatMessage,
  type RoomSeat,
  type RoomSnapshot,
  type RoomStatus,
  type SatatSignalId,
  type SeatSwapRequest,
  type ServerEmoteMessage,
  type ServerGameStateMessage,
  type ServerHintResponseMessage,
  type ServerSignalMessage,
  type SpectatorChatMessage,
  type SpectatorInfo,
  type TurnTimerState,
  type UserProfile,
} from '@card-game/shared';
import type { AuthService } from '../auth.js';
import type { MetaService } from '../meta.js';
import type { PresenceService } from '../presence.js';
import { MatchPersistenceService } from '../persistence.js';
import type { RoomDirectory } from './RoomDirectory.js';

export interface CardGameRoomCreateOptions {
  readonly auth: AuthService;
  readonly presence: PresenceService;
  readonly directory: RoomDirectory;
  readonly persistence?: MatchPersistenceService;
  readonly meta?: MetaService;
  readonly lobbySettings?: Partial<LobbySettings>;
  readonly gameConfig?: Record<string, unknown>;
  readonly turnTimerOverrideMs?: number;
  readonly reconnectGraceOverrideMs?: number;
  readonly snapWindowOverrideMs?: number;
  readonly signalCooldownOverrideMs?: number;
}

export interface CardGameRoomJoinOptions {
  readonly token?: string;
  readonly spectate?: boolean;
  readonly inviteToken?: string;
}

function stableActionMatch(candidate: unknown, incoming: unknown): boolean {
  if (JSON.stringify(candidate) === JSON.stringify(incoming)) {
    return true;
  }
  if (
    typeof candidate === 'object' &&
    candidate !== null &&
    typeof incoming === 'object' &&
    incoming !== null
  ) {
    const c = candidate as Record<string, unknown>;
    const i = incoming as Record<string, unknown>;
    if (c.type === 'place_bet' && i.type === 'place_bet' && c.player === i.player) {
      return typeof i.amount === 'number' && Number.isInteger(i.amount) && i.amount > 0;
    }
  }
  return false;
}

export class CardGameRoom extends Room {
  private auth!: AuthService;
  private presenceService!: PresenceService;
  private directory!: RoomDirectory;
  private persistence!: MatchPersistenceService;
  private meta?: MetaService;

  private code = '';
  private hostId = '';
  private status: RoomStatus = 'waiting';
  private lobbySettings!: LobbySettings;
  private gameConfig: Record<string, unknown> = {};
  private seats: RoomSeat[] = [];
  private spectators: SpectatorInfo[] = [];
  private pendingSwaps: SeatSwapRequest[] = [];
  private chat: RoomChatMessage[] = [];

  private turnTimerOverrideMs?: number;
  private reconnectGraceOverrideMs?: number;
  private snapWindowOverrideMs?: number;
  private signalCooldownOverrideMs?: number;
  private readonly lastSignalTimeByUser = new Map<string, number>();

  // Live match runtime
  private gameModule: AnyGameModule | null = null;
  private matchId = '';
  private matchSeed = '';
  private gameRng: Rng | null = null;
  private gameState: unknown = null;
  private lastPersistedRound = 0;
  private hintUsedInMatch = false;
  private timerState: TurnTimerState | null = null;
  private turnTimerHandle: ReturnType<typeof setTimeout> | null = null;
  private snapTimerHandle: ReturnType<typeof setTimeout> | null = null;
  private snapClaimedInWindow = false;
  private readonly reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private readonly clientsByUserId = new Map<string, Client>();
  private readonly userBySessionId = new Map<string, UserProfile>();
  private readonly kickedUserIds = new Set<string>();
  private readonly reinviteTokens = new Map<string, string>();

  onCreate(options: CardGameRoomCreateOptions): void {
    this.auth = options.auth;
    this.presenceService = options.presence;
    this.directory = options.directory;
    this.persistence = options.persistence ?? new MatchPersistenceService();
    this.meta = options.meta;
    this.turnTimerOverrideMs = options.turnTimerOverrideMs;
    this.reconnectGraceOverrideMs = options.reconnectGraceOverrideMs;
    this.snapWindowOverrideMs = options.snapWindowOverrideMs;
    this.signalCooldownOverrideMs = options.signalCooldownOverrideMs;

    const rawLobby = lobbySettingsSchema.parse(options.lobbySettings ?? {});
    this.lobbySettings = enforceRankedLobbySettings(
      rawLobby.gameId === 'satat'
        ? { ...rawLobby, maxPlayers: 4, ranked: false }
        : rawLobby,
    );

    const mod = gameRegistry.get(this.lobbySettings.gameId);
    if (mod) {
      this.gameConfig = this.lobbySettings.ranked
        ? (mod.defaultConfig as Record<string, unknown>)
        : (mod.configSchema.parse(options.gameConfig ?? {}) as Record<string, unknown>);
    } else {
      this.gameConfig = options.gameConfig ?? {};
    }

    let generated = generateRoomCode((max) => randomInt(max));
    while (this.directory.hasCode(generated)) {
      generated = generateRoomCode((max) => randomInt(max));
    }
    this.code = generated;

    this.seats = Array.from({ length: this.lobbySettings.maxPlayers }, (_, seatIndex) => ({
      seatIndex,
      userId: null,
      name: null,
      avatar: null,
      isBot: false,
      botDifficulty: null,
      ready: false,
      connected: false,
      botControlled: false,
      timeoutCount: 0,
      team: this.lobbySettings.gameId === 'satat' ? (seatIndex % 2 === 0 ? 'A' : 'B') : null,
    }));

    this.syncSeatTeams();
    this.registerMessageHandlers();
    this.syncDirectory();
  }

  private syncSeatTeams(): void {
    const isSatat = this.lobbySettings.gameId === 'satat';
    this.seats = this.seats.map((s) => ({
      ...s,
      team: isSatat ? (s.seatIndex % 2 === 0 ? 'A' : 'B') : null,
    }));
  }

  async onAuth(_client: Client, options: CardGameRoomJoinOptions): Promise<UserProfile> {
    if (!options?.token) {
      throw new ServerError(401, 'Authentication token required');
    }
    const user = await this.auth.verifyToken(options.token);
    if (!user) {
      throw new ServerError(401, 'Invalid authentication token');
    }

    const rate = await this.presenceService.consumeRateLimit(`room-join:${user.id}`, 60, 60_000);
    if (!rate.allowed) {
      throw new ServerError(429, 'Too many room join attempts');
    }

    if (this.kickedUserIds.has(user.id)) {
      if (options.inviteToken && this.reinviteTokens.get(options.inviteToken) === user.id) {
        this.reinviteTokens.delete(options.inviteToken);
        this.kickedUserIds.delete(user.id);
      } else {
        throw new ServerError(403, 'KICKED_FROM_ROOM');
      }
    }

    // Returning seated player during an active match is always allowed to reconnect
    const isReturningSeatedPlayer =
      this.status === 'started' && this.seats.some((s) => s.userId === user.id);
    if (isReturningSeatedPlayer) {
      return user;
    }

    const hasOpenSeat = this.seats.some((s) => s.userId === null && !s.isBot);
    const wantsSpectate = Boolean(options.spectate);
    if (
      (wantsSpectate || !hasOpenSeat || this.status !== 'waiting') &&
      !this.lobbySettings.allowSpectators
    ) {
      throw new ServerError(403, 'ROOM_FULL');
    }

    return user;
  }

  async onJoin(
    client: Client,
    options: CardGameRoomJoinOptions,
    authUser: UserProfile,
  ): Promise<void> {
    this.userBySessionId.set(client.sessionId, authUser);
    this.clientsByUserId.set(authUser.id, client);

    const existingSeatIdx = this.seats.findIndex((s) => s.userId === authUser.id);
    if (existingSeatIdx >= 0) {
      const timer = this.reconnectTimers.get(authUser.id);
      if (timer) {
        clearTimeout(timer);
        this.reconnectTimers.delete(authUser.id);
      }
      const prev = this.seats[existingSeatIdx]!;
      this.seats[existingSeatIdx] = { ...prev, connected: true };
      await this.presenceService.setStatus(
        authUser.id,
        this.status === 'started' ? 'in_game' : 'online',
      );
      this.broadcastSnapshot();
      if (this.status === 'started' || this.status === 'ended') {
        this.sendGameStateToClient(client, authUser.id);
      }
      return;
    }

    const openIdx =
      !options?.spectate && this.status === 'waiting'
        ? this.seats.findIndex((s) => s.userId === null && !s.isBot)
        : -1;

    if (openIdx >= 0) {
      this.seats[openIdx] = {
        seatIndex: openIdx,
        userId: authUser.id,
        name: authUser.name,
        avatar: authUser.avatar,
        isBot: false,
        botDifficulty: null,
        ready: false,
        connected: true,
        botControlled: false,
        timeoutCount: 0,
        selectedTitleId: authUser.selectedTitleId ?? null,
      };
      this.syncSeatTeams();
      if (!this.hostId) {
        this.hostId = authUser.id;
      }
    } else {
      this.spectators.push({
        userId: authUser.id,
        name: authUser.name,
        avatar: authUser.avatar,
      });
    }

    await this.presenceService.setStatus(
      authUser.id,
      this.status === 'started' ? 'in_game' : 'online',
    );
    this.broadcastSnapshot();
    if (this.status === 'started' || this.status === 'ended') {
      this.sendGameStateToClient(client, SPECTATOR_VIEWER_ID);
    }
  }

  async onLeave(client: Client, consented = false): Promise<void> {
    const user = this.userBySessionId.get(client.sessionId);
    this.userBySessionId.delete(client.sessionId);
    if (!user) return;

    if (this.clientsByUserId.get(user.id)?.sessionId === client.sessionId) {
      this.clientsByUserId.delete(user.id);
    }

    const seatIdx = this.seats.findIndex((s) => s.userId === user.id);

    // Mid-match unconsented disconnect: preserve seat and start reconnect grace period
    if (this.status === 'started' && seatIdx >= 0 && !consented) {
      const prev = this.seats[seatIdx]!;
      this.seats[seatIdx] = { ...prev, connected: false };
      this.broadcastSnapshot();
      this.sendGameStateToAll();

      const graceMs =
        this.reconnectGraceOverrideMs ?? this.lobbySettings.reconnectGraceSeconds * 1000;
      const existingTimer = this.reconnectTimers.get(user.id);
      if (existingTimer) clearTimeout(existingTimer);

      const handle = setTimeout(() => {
        this.reconnectTimers.delete(user.id);
        const currentIdx = this.seats.findIndex((s) => s.userId === user.id);
        if (currentIdx >= 0 && !this.seats[currentIdx]!.connected && this.status === 'started') {
          this.seats[currentIdx] = {
            ...this.seats[currentIdx]!,
            botControlled: true,
          };
          this.broadcastSnapshot();
          void this.advanceBotsAndTimers();
        }
      }, graceMs);

      this.reconnectTimers.set(user.id, handle);
      return;
    }

    if (seatIdx >= 0) {
      this.seats[seatIdx] = {
        seatIndex: seatIdx,
        userId: null,
        name: null,
        avatar: null,
        isBot: false,
        botDifficulty: null,
        ready: false,
        connected: false,
        botControlled: false,
        timeoutCount: 0,
      };
    }

    this.spectators = this.spectators.filter((sp) => sp.userId !== user.id);
    this.pendingSwaps = this.pendingSwaps.filter(
      (req) => req.fromUserId !== user.id && req.toUserId !== user.id,
    );

    if (this.hostId === user.id) {
      const nextHuman = this.seats.find((s) => s.userId !== null && !s.isBot);
      this.hostId = nextHuman?.userId ?? '';
    }

    await this.presenceService.setStatus(user.id, 'online');
    this.broadcastSnapshot();
  }

  onDispose(): void {
    this.clearTurnTimer();
    this.clearSnapTimer();
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();
    this.directory.unregister(this.roomId);
  }

  private clearSnapTimer(): void {
    if (this.snapTimerHandle) {
      clearTimeout(this.snapTimerHandle);
      this.snapTimerHandle = null;
    }
    this.snapClaimedInWindow = false;
  }

  private clearTurnTimer(): void {
    if (this.turnTimerHandle) {
      clearTimeout(this.turnTimerHandle);
      this.turnTimerHandle = null;
    }
    this.timerState = null;
  }

  private getTurnDurationMs(): number {
    if (this.turnTimerOverrideMs !== undefined) {
      return this.turnTimerOverrideMs;
    }
    switch (this.lobbySettings.timerMode) {
      case 'off':
        return 0;
      case '15s':
        return 15_000;
      case '30s':
        return 30_000;
      case '60s':
        return 60_000;
      case 'custom':
        return this.lobbySettings.customTimerSeconds * 1000;
    }
  }

  private registerMessageHandlers(): void {
    this.onMessage('request_snapshot', (client) => {
      client.send('room_snapshot', this.buildSnapshot());
      const user = this.userBySessionId.get(client.sessionId);
      if (user && (this.status === 'started' || this.status === 'ended')) {
        const isSeated = this.seats.some((s) => s.userId === user.id);
        this.sendGameStateToClient(client, isSeated ? user.id : SPECTATOR_VIEWER_ID);
      }
    });

    this.onMessage('toggle_ready', (client) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || this.status !== 'waiting') return;
      const idx = this.seats.findIndex((s) => s.userId === user.id);
      if (idx < 0) return;
      const seat = this.seats[idx]!;
      this.seats[idx] = { ...seat, ready: !seat.ready };
      this.broadcastSnapshot();
    });

    this.onMessage('host_kick', (client, payload: { targetUserId?: string }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || user.id !== this.hostId || !payload?.targetUserId) return;
      if (payload.targetUserId === this.hostId) return;

      this.kickedUserIds.add(payload.targetUserId);
      const seatIdx = this.seats.findIndex((s) => s.userId === payload.targetUserId);
      if (seatIdx >= 0) {
        this.seats[seatIdx] = {
          seatIndex: seatIdx,
          userId: null,
          name: null,
          avatar: null,
          isBot: false,
          botDifficulty: null,
          ready: false,
          connected: false,
          botControlled: false,
          timeoutCount: 0,
        };
      }
      this.spectators = this.spectators.filter((sp) => sp.userId !== payload.targetUserId);

      const targetClient = this.clientsByUserId.get(payload.targetUserId);
      if (targetClient) {
        targetClient.leave(4001, 'KICKED');
      }
      this.broadcastSnapshot();
    });

    this.onMessage('host_reinvite', (client, payload: { targetUserId?: string }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || user.id !== this.hostId || !payload?.targetUserId) return;
      const inviteToken = randomUUID();
      this.reinviteTokens.set(inviteToken, payload.targetUserId);
      client.send('reinvite_issued', {
        targetUserId: payload.targetUserId,
        inviteToken,
      });
    });

    this.onMessage('host_transfer', (client, payload: { targetUserId?: string }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || user.id !== this.hostId || !payload?.targetUserId) return;
      const targetSeat = this.seats.find(
        (s) => s.userId === payload.targetUserId && !s.isBot,
      );
      if (!targetSeat) return;
      this.hostId = payload.targetUserId;
      this.broadcastSnapshot();
    });

    this.onMessage(
      'host_update_settings',
      (
        client,
        payload: {
          lobbySettings?: Partial<LobbySettings>;
          gameConfig?: Record<string, unknown>;
        },
      ) => {
        const user = this.userBySessionId.get(client.sessionId);
        if (!user || user.id !== this.hostId || this.status !== 'waiting') return;

        const merged = lobbySettingsSchema.parse({
          ...this.lobbySettings,
          ...(payload?.lobbySettings ?? {}),
        });
        this.lobbySettings = enforceRankedLobbySettings(
          merged.gameId === 'satat'
            ? { ...merged, maxPlayers: 4, ranked: false }
            : merged,
        );

        const mod = gameRegistry.get(this.lobbySettings.gameId);
        if (mod) {
          this.gameConfig = this.lobbySettings.ranked
            ? (mod.defaultConfig as Record<string, unknown>)
            : (mod.configSchema.parse(
                payload?.gameConfig ?? this.gameConfig,
              ) as Record<string, unknown>);
        }

        if (this.seats.length !== this.lobbySettings.maxPlayers) {
          const nextSeats: RoomSeat[] = Array.from(
            { length: this.lobbySettings.maxPlayers },
            (_, idx) =>
              this.seats[idx] ?? {
                seatIndex: idx,
                userId: null,
                name: null,
                avatar: null,
                isBot: false,
                botDifficulty: null,
                ready: false,
                connected: false,
                botControlled: false,
                timeoutCount: 0,
              },
          );
          this.seats = nextSeats;
        }

        this.seats = this.seats.map((s) => (s.isBot ? s : { ...s, ready: false }));
        this.syncSeatTeams();
        this.broadcastSnapshot();
      },
    );

    this.onMessage(
      'host_fill_bot',
      (
        client,
        payload: {
          seatIndex: number;
          difficulty?: 'easy' | 'medium' | 'hard';
          remove?: boolean;
        },
      ) => {
        const user = this.userBySessionId.get(client.sessionId);
        if (!user || user.id !== this.hostId || this.status !== 'waiting') return;
        const seat = this.seats[payload?.seatIndex];
        if (!seat) return;

        if (payload.remove) {
          if (!seat.isBot) return;
          this.seats[payload.seatIndex] = {
            seatIndex: payload.seatIndex,
            userId: null,
            name: null,
            avatar: null,
            isBot: false,
            botDifficulty: null,
            ready: false,
            connected: false,
            botControlled: false,
            timeoutCount: 0,
          };
        } else {
          if (seat.userId !== null) return;
          const difficulty = payload.difficulty ?? 'medium';
          this.seats[payload.seatIndex] = {
            seatIndex: payload.seatIndex,
            userId: `bot-seat-${payload.seatIndex}`,
            name: `Bot ${payload.seatIndex + 1} (${difficulty})`,
            avatar: 'bot',
            isBot: true,
            botDifficulty: difficulty,
            ready: true,
            connected: true,
            botControlled: true,
            timeoutCount: 0,
          };
        }
        this.syncSeatTeams();
        this.broadcastSnapshot();
      },
    );

    this.onMessage('host_start', async (client) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || user.id !== this.hostId || this.status !== 'waiting') return;

      const occupied = this.seats.filter((s) => s.userId !== null);
      const mod = gameRegistry.get(this.lobbySettings.gameId);
      const minPlayers = mod?.minPlayers ?? 1;
      if (occupied.length < minPlayers) {
        client.send('room_error', { code: 'NOT_ENOUGH_PLAYERS' });
        return;
      }
      if (occupied.some((s) => !s.isBot && !s.ready)) {
        client.send('room_error', { code: 'PLAYERS_NOT_READY' });
        return;
      }

      if (!mod) {
        client.send('room_error', { code: 'UNSUPPORTED_GAME' });
        return;
      }

      this.matchId = randomUUID();
      this.matchSeed = randomUUID();
      this.gameRng = createRng(this.matchSeed);
      this.hintUsedInMatch = false;

      if (this.lobbySettings.randomizedSeating && occupied.length > 1) {
        const shuffled = this.gameRng.shuffle(occupied);
        this.seats = this.seats.map((s) => {
          if (s.userId === null) return s;
          const next = shuffled.shift()!;
          return { ...next, seatIndex: s.seatIndex };
        });
      }

      const playerIds = this.seats
        .filter((s) => s.userId !== null)
        .map((s) => s.userId as PlayerId);

      this.gameModule = mod;
      this.gameState = mod.init(playerIds, this.gameConfig, this.gameRng);
      this.lastPersistedRound = 1;

      await this.persistence.createMatch({
        matchId: this.matchId,
        roomId: this.roomId,
        gameId: mod.id,
        config: this.gameConfig,
        seed: this.matchSeed,
        playerIds,
        startedAt: new Date(),
      });

      await this.persistence.saveRoundSnapshot({
        matchId: this.matchId,
        round: 1,
        seed: this.matchSeed,
        state: this.gameState,
      });

      this.status = 'started';
      for (const s of occupied) {
        if (s.userId && !s.isBot) {
          await this.presenceService.setStatus(s.userId, 'in_game');
        }
      }
      this.broadcast('room_started', {
        roomId: this.roomId,
        code: this.code,
        gameId: this.lobbySettings.gameId,
        matchId: this.matchId,
      });
      this.broadcastSnapshot();
      await this.advanceBotsAndTimers();
    });

    this.onMessage('game_action', async (client, payload: ClientActionMessage) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (
        !user ||
        this.status !== 'started' ||
        !this.gameModule ||
        !this.gameState ||
        !this.gameRng
      ) {
        return;
      }

      const seatIdx = this.seats.findIndex((s) => s.userId === user.id);
      const seat = seatIdx >= 0 ? this.seats[seatIdx]! : null;
      if (!seat || seat.isBot || seat.botControlled) {
        client.send('room_error', {
          code: 'NOT_ACTIVE_SEAT',
          clientActionSeq: payload?.clientActionSeq,
        });
        return;
      }

      const incomingAction = payload?.action as { type?: string } | undefined;
      if (this.gameModule.id === 'dutch' && incomingAction?.type === 'snap') {
        const currentPhase = this.gameModule.viewFor(this.gameState, user.id).phase;
        if (this.snapClaimedInWindow || currentPhase !== 'snap_window') {
          client.send('room_error', {
            code: 'SNAP_ALREADY_CLAIMED',
            clientActionSeq: payload?.clientActionSeq,
          });
          return;
        }
        this.snapClaimedInWindow = true;
      }

      const legal = this.gameModule.legalActions(this.gameState, user.id);
      const isDutchSnapAttempt =
        this.gameModule.id === 'dutch' &&
        incomingAction?.type === 'snap' &&
        this.gameModule.viewFor(this.gameState, user.id).phase === 'snap_window';
      const isLegal =
        isDutchSnapAttempt ||
        legal.some((candidate) => stableActionMatch(candidate, payload?.action));

      if (!isLegal) {
        client.send('room_error', {
          code: 'ILLEGAL_ACTION',
          clientActionSeq: payload?.clientActionSeq,
        });
        this.sendGameStateToClient(client, user.id, payload?.clientActionSeq);
        return;
      }

      this.seats[seatIdx] = { ...seat, timeoutCount: 0 };
      await this.applyEngineAction(payload.action, payload?.clientActionSeq);
    });

    this.onMessage('reclaim_seat', async (client) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || this.status !== 'started') return;
      const seatIdx = this.seats.findIndex((s) => s.userId === user.id);
      if (seatIdx < 0) return;
      const seat = this.seats[seatIdx]!;
      if (seat.isBot) return;

      this.seats[seatIdx] = {
        ...seat,
        connected: true,
        botControlled: false,
        timeoutCount: 0,
      };
      this.broadcastSnapshot();
      await this.advanceBotsAndTimers();
    });

    this.onMessage('request_hint', (client, payload?: { level?: HintLevel }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (
        !user ||
        this.status !== 'started' ||
        !this.gameModule ||
        !this.gameState
      ) {
        return;
      }

      const allowedPolicy = this.lobbySettings.ranked
        ? 'off'
        : this.lobbySettings.hintsAllowed;

      if (allowedPolicy === 'off') {
        const denied: ServerHintResponseMessage = {
          allowed: false,
          hint: null,
          unrankedDueToHint: this.hintUsedInMatch,
        };
        client.send('hint_response', denied);
        return;
      }

      const requested = payload?.level ?? allowedPolicy;
      const effectiveLevel: HintLevel =
        requested === 'off'
          ? 'off'
          : allowedPolicy === 'basic'
            ? 'basic'
            : requested;

      const view = this.gameModule.viewFor(this.gameState, user.id);
      const legal = this.gameModule.legalActions(this.gameState, user.id);
      const hint = getHintForGame(this.gameModule.id, view, legal, effectiveLevel);

      if (hint) {
        this.hintUsedInMatch = true;
      }

      const response: ServerHintResponseMessage = {
        allowed: true,
        hint,
        unrankedDueToHint: this.hintUsedInMatch,
      };
      client.send('hint_response', response);
      this.sendGameStateToAll();
    });

    this.onMessage('spectator_claim_seat', (client, payload?: { seatIndex?: number }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || this.status !== 'waiting') return;
      const isSpectator = this.spectators.some((sp) => sp.userId === user.id);
      if (!isSpectator) return;

      const targetIdx =
        typeof payload?.seatIndex === 'number'
          ? payload.seatIndex
          : this.seats.findIndex((s) => s.userId === null && !s.isBot);
      const seat = this.seats[targetIdx];
      if (!seat || seat.userId !== null || seat.isBot) return;

      this.spectators = this.spectators.filter((sp) => sp.userId !== user.id);
      this.seats[targetIdx] = {
        seatIndex: targetIdx,
        userId: user.id,
        name: user.name,
        avatar: user.avatar,
        isBot: false,
        botDifficulty: null,
        ready: false,
        connected: true,
        botControlled: false,
        timeoutCount: 0,
        selectedTitleId: user.selectedTitleId ?? null,
      };
      this.syncSeatTeams();
      if (!this.hostId) {
        this.hostId = user.id;
      }
      this.broadcastSnapshot();
    });

    this.onMessage('request_seat_swap', (client, payload: { targetSeatIndex: number }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || this.status !== 'waiting') return;
      const fromIdx = this.seats.findIndex((s) => s.userId === user.id);
      const targetSeat = this.seats[payload?.targetSeatIndex];
      if (
        fromIdx < 0 ||
        !targetSeat ||
        !targetSeat.userId ||
        targetSeat.isBot ||
        targetSeat.userId === user.id
      ) {
        return;
      }

      const request: SeatSwapRequest = {
        requestId: randomUUID(),
        fromUserId: user.id,
        fromSeatIndex: fromIdx,
        toUserId: targetSeat.userId,
        toSeatIndex: targetSeat.seatIndex,
      };
      this.pendingSwaps.push(request);
      this.clientsByUserId.get(targetSeat.userId)?.send('swap_request', request);
      this.broadcastSnapshot();
    });

    this.onMessage(
      'respond_seat_swap',
      (client, payload: { requestId: string; accept: boolean }) => {
        const user = this.userBySessionId.get(client.sessionId);
        if (!user) return;
        const reqIdx = this.pendingSwaps.findIndex(
          (r) => r.requestId === payload?.requestId && r.toUserId === user.id,
        );
        if (reqIdx < 0) return;

        const req = this.pendingSwaps[reqIdx]!;
        this.pendingSwaps.splice(reqIdx, 1);

        if (payload.accept && this.status === 'waiting') {
          const seatA = this.seats[req.fromSeatIndex];
          const seatB = this.seats[req.toSeatIndex];
          if (seatA && seatB && seatA.userId === req.fromUserId && seatB.userId === req.toUserId) {
            this.seats[req.fromSeatIndex] = { ...seatB, seatIndex: req.fromSeatIndex };
            this.seats[req.toSeatIndex] = { ...seatA, seatIndex: req.toSeatIndex };
            this.syncSeatTeams();
          }
        }
        this.broadcastSnapshot();
      },
    );

    this.onMessage('chat_message', async (client, payload: { text?: string }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || !payload?.text) return;
      if (!this.lobbySettings.allowFreeTextChat) {
        client.send('room_error', { code: 'FREE_TEXT_DISABLED' });
        return;
      }
      const rate = await this.presenceService.consumeRateLimit(`chat:${user.id}`, 10, 10_000);
      if (!rate.allowed) {
        client.send('room_error', { code: 'CHAT_RATE_LIMITED' });
        return;
      }
      const clean = censorText(payload.text.trim().slice(0, 200));
      if (!clean) return;
      const message: RoomChatMessage = {
        id: randomUUID(),
        userId: user.id,
        name: user.name,
        text: clean,
        timestamp: Date.now(),
      };
      this.chat = [...this.chat, message].slice(-50);
      this.broadcast('chat_message', message);
      this.broadcastSnapshot();
    });

    this.onMessage(
      'quick_emote',
      async (client, payload: { emoteId?: EmoteId; phraseId?: QuickPhraseId }) => {
        const user = this.userBySessionId.get(client.sessionId);
        if (!user) return;
        const rate = await this.presenceService.consumeRateLimit(`emote:${user.id}`, 8, 10_000);
        if (!rate.allowed) {
          client.send('room_error', { code: 'EMOTE_RATE_LIMITED' });
          return;
        }
        const validEmote =
          payload?.emoteId && EMOTE_IDS.includes(payload.emoteId)
            ? payload.emoteId
            : undefined;
        const validPhrase =
          payload?.phraseId && QUICK_PHRASES.includes(payload.phraseId)
            ? payload.phraseId
            : undefined;
        if (!validEmote && !validPhrase) return;

        const msg: ServerEmoteMessage = {
          id: randomUUID(),
          userId: user.id,
          name: user.name,
          emoteId: validEmote,
          phraseId: validPhrase,
          timestamp: Date.now(),
        };
        this.broadcast('room_emote', msg);
      },
    );

    this.onMessage('report_player', async (client, payload: ReportPlayerPayload) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || !payload?.targetUserId || !payload?.reason?.trim()) return;
      const rate = await this.presenceService.consumeRateLimit(`report:${user.id}`, 5, 60_000);
      if (!rate.allowed) {
        client.send('room_error', { code: 'REPORT_RATE_LIMITED' });
        return;
      }
      await this.persistence.saveReport({
        reporterId: user.id,
        targetId: payload.targetUserId,
        reason: payload.reason.trim().slice(0, 300),
        roomId: this.roomId,
      });
      client.send('report_ack', { targetUserId: payload.targetUserId });
    });

    this.onMessage('satat_signal', async (client, payload: { signal?: SatatSignalId }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (
        !user ||
        this.status !== 'started' ||
        this.lobbySettings.gameId !== 'satat' ||
        !payload?.signal ||
        !SATAT_SIGNALS.includes(payload.signal)
      ) {
        return;
      }
      const seatIdx = this.seats.findIndex((s) => s.userId === user.id && !s.isBot);
      if (seatIdx < 0) return;

      const cooldownMs =
        this.signalCooldownOverrideMs ??
        Number((this.gameConfig.signalCooldownSec as number | undefined) ?? 5) * 1000;
      const now = Date.now();
      const prev = this.lastSignalTimeByUser.get(user.id) ?? 0;
      if (now - prev < cooldownMs) {
        client.send('room_error', { code: 'SIGNAL_RATE_LIMITED' });
        return;
      }
      this.lastSignalTimeByUser.set(user.id, now);

      const team: 'A' | 'B' = seatIdx % 2 === 0 ? 'A' : 'B';
      const msg: ServerSignalMessage = {
        id: randomUUID(),
        userId: user.id,
        name: user.name,
        team,
        signal: payload.signal,
        timestamp: now,
      };

      const visibility =
        (this.gameConfig.signalVisibility as 'everyone' | 'partner_only' | undefined) ??
        'everyone';
      if (visibility === 'partner_only') {
        for (const s of this.seats) {
          if (!s.userId) continue;
          const sTeam: 'A' | 'B' = s.seatIndex % 2 === 0 ? 'A' : 'B';
          if (sTeam !== team) continue;
          const targetClient = this.clientsByUserId.get(s.userId);
          if (targetClient) {
            targetClient.send('satat_signal', msg);
          }
        }
      } else {
        this.broadcast('satat_signal', msg);
      }

      if (this.gameModule && this.gameState && this.gameRng) {
        try {
          const applied = this.gameModule.apply(
            this.gameState,
            { type: 'send_signal', player: user.id, signal: payload.signal },
            this.gameRng,
          );
          this.gameState = applied.state;
          if (applied.events.length > 0) {
            await this.persistence.appendEvents(this.matchId, applied.events);
          }
        } catch {
          // Ignore if phase does not accept signals
        }
      }
    });

    this.onMessage('spectator_chat', async (client, payload: { text?: string }) => {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user || !payload?.text) return;
      const isSpectator = this.spectators.some((sp) => sp.userId === user.id);
      if (!isSpectator) return;

      const rate = await this.presenceService.consumeRateLimit(`spec-chat:${user.id}`, 10, 10_000);
      if (!rate.allowed) {
        client.send('room_error', { code: 'CHAT_RATE_LIMITED' });
        return;
      }
      const clean = censorText(payload.text.trim().slice(0, 200));
      if (!clean) return;

      const message: SpectatorChatMessage = {
        id: randomUUID(),
        userId: user.id,
        name: user.name,
        text: clean,
        timestamp: Date.now(),
      };
      for (const sp of this.spectators) {
        if (this.meta?.isBlocked(sp.userId, user.id)) continue;
        this.clientsByUserId.get(sp.userId)?.send('spectator_chat', message);
      }
    });
  }

  private async finalizeMatch(lastAckSeq?: number): Promise<void> {
    if (!this.gameModule || !this.gameState) return;
    this.clearTurnTimer();
    this.status = 'ended';

    const scoresMap = this.gameModule.scoreRound(this.gameState);
    const activeSeats = this.seats.filter((s) => s.userId !== null);
    const maxScore = Math.max(0, ...activeSeats.map((s) => scoresMap[s.userId!] ?? 0));

    const completedPlayers = activeSeats.map((s) => {
      const score = scoresMap[s.userId!] ?? 0;
      return {
        userId: s.userId,
        seat: s.seatIndex,
        score,
        result: score >= maxScore && maxScore > 0 ? 'win' : 'loss',
        isBot: s.isBot,
      };
    });

    await this.persistence.completeMatch({
      matchId: this.matchId,
      endedAt: new Date(),
      unrankedDueToHint: this.hintUsedInMatch,
      players: completedPlayers,
    });

    if (this.meta) {
      const events = this.persistence.getMatchEvents(this.matchId);
      const unlockedMap = this.meta.recordMatchCompletion({
        gameId: this.gameModule.id,
        unrankedDueToHint: this.hintUsedInMatch,
        players: completedPlayers,
        events,
      });
      for (const [uid, list] of unlockedMap.entries()) {
        const targetClient = this.clientsByUserId.get(uid);
        if (!targetClient) continue;
        for (const ach of list) {
          targetClient.send('achievement_unlocked', {
            achievementId: ach.id,
            titleKey: ach.titleKey,
            rewardTitleId: ach.rewardTitleId,
          });
        }
      }
    }

    for (const s of this.seats) {
      if (s.userId && !s.isBot) {
        await this.presenceService.setStatus(s.userId, 'online');
      }
    }
    this.broadcastSnapshot();
    this.sendGameStateToAll(lastAckSeq);
  }

  private async applyEngineAction(action: unknown, lastAckSeq?: number): Promise<void> {
    if (!this.gameModule || !this.gameState || !this.gameRng) return;

    this.persistence.recordAction(this.matchId, action);
    const applied = this.gameModule.apply(this.gameState, action, this.gameRng);
    this.gameState = applied.state;

    await this.persistence.appendEvents(this.matchId, applied.events);
    if (applied.events.length > 0) {
      this.broadcast('game_events', {
        matchId: this.matchId,
        events: applied.events,
      });
    }

    const sampleView = this.gameModule.viewFor(this.gameState, SPECTATOR_VIEWER_ID);
    if (
      sampleView.round !== this.lastPersistedRound ||
      this.gameModule.isRoundOver(this.gameState)
    ) {
      this.lastPersistedRound = sampleView.round;
      await this.persistence.saveRoundSnapshot({
        matchId: this.matchId,
        round: sampleView.round,
        seed: this.matchSeed,
        state: this.gameState,
      });
    }

    if (this.gameModule.isMatchOver(this.gameState, this.gameConfig)) {
      await this.finalizeMatch(lastAckSeq);
      return;
    }

    await this.advanceBotsAndTimers(lastAckSeq);
  }

  private async advanceBotsAndTimers(lastAckSeq?: number): Promise<void> {
    if (!this.gameModule || !this.gameState || !this.gameRng) return;
    this.clearTurnTimer();
    this.clearSnapTimer();

    let safety = 0;
    while (
      this.status === 'started' &&
      !this.gameModule.isMatchOver(this.gameState, this.gameConfig) &&
      safety < 80
    ) {
      safety += 1;
      const botSeat = this.seats.find((s) => {
        if (!s.userId) return false;
        if (!s.isBot && !s.botControlled) return false;
        return this.gameModule!.legalActions(this.gameState!, s.userId).length > 0;
      });
      if (!botSeat) {
        break;
      }
      const botId = botSeat.userId!;
      const legal = this.gameModule.legalActions(this.gameState, botId);
      const view = this.gameModule.viewFor(this.gameState, botId);
      const chosen = chooseBotActionForGame(
        this.gameModule.id,
        botSeat.botDifficulty ?? 'medium',
        view,
        legal,
        this.gameRng,
      );

      this.persistence.recordAction(this.matchId, chosen);
      const applied = this.gameModule.apply(this.gameState, chosen, this.gameRng);
      this.gameState = applied.state;
      await this.persistence.appendEvents(this.matchId, applied.events);
      if (applied.events.length > 0) {
        this.broadcast('game_events', {
          matchId: this.matchId,
          events: applied.events,
        });
      }

      if (this.gameModule.isMatchOver(this.gameState, this.gameConfig)) {
        await this.finalizeMatch(lastAckSeq);
        return;
      }
    }

    // If Dutch is in snap_window with active humans, arm the server snap window timer
    const currentView = this.gameModule.viewFor(this.gameState, SPECTATOR_VIEWER_ID);
    if (this.gameModule.id === 'dutch' && currentView.phase === 'snap_window') {
      const snapMs =
        this.snapWindowOverrideMs ??
        Number((this.gameConfig.snapWindowMs as number | undefined) ?? 3000);
      const activePlayer = (currentView.data as { currentPlayer?: string }).currentPlayer;
      this.snapTimerHandle = setTimeout(() => {
        if (this.status === 'started' && activePlayer) {
          void this.applyEngineAction({ type: 'close_snap_window', player: activePlayer });
        }
      }, snapMs);
      this.sendGameStateToAll(lastAckSeq);
      return;
    }

    // Arm turn timer for active human players
    const durationMs = this.getTurnDurationMs();
    const activeHumans = this.seats
      .filter((s) => {
        if (!s.userId || s.isBot || s.botControlled) return false;
        return this.gameModule!.legalActions(this.gameState!, s.userId).length > 0;
      })
      .map((s) => s.userId!);

    if (durationMs > 0 && activeHumans.length > 0 && this.status === 'started') {
      const now = Date.now();
      this.timerState = {
        activePlayerIds: activeHumans,
        startedAt: now,
        durationMs,
        expiresAt: now + durationMs,
      };
      this.turnTimerHandle = setTimeout(() => {
        void this.handleTurnTimeout(activeHumans);
      }, durationMs);
    } else {
      this.timerState = null;
    }

    this.sendGameStateToAll(lastAckSeq);
  }

  private async handleTurnTimeout(timedOutUserIds: readonly PlayerId[]): Promise<void> {
    if (
      this.status !== 'started' ||
      !this.gameModule ||
      !this.gameState ||
      !this.gameRng
    ) {
      return;
    }

    for (const userId of timedOutUserIds) {
      if (this.status !== 'started') break;
      const seatIdx = this.seats.findIndex((s) => s.userId === userId);
      if (seatIdx < 0) continue;
      const seat = this.seats[seatIdx]!;
      const legal = this.gameModule.legalActions(this.gameState, userId);
      if (legal.length === 0) continue;

      const nextTimeouts = (seat.timeoutCount ?? 0) + 1;
      const convertedToBot = nextTimeouts >= 2;
      this.seats[seatIdx] = {
        ...seat,
        timeoutCount: nextTimeouts,
        botControlled: convertedToBot || Boolean(seat.botControlled),
      };

      const view = this.gameModule.viewFor(this.gameState, userId);
      const chosen = chooseBotActionForGame(
        this.gameModule.id,
        'medium',
        view,
        legal,
        this.gameRng,
      );
      this.broadcastSnapshot();
      await this.applyEngineAction(chosen);
    }
  }

  private sendGameStateToClient(
    client: Client,
    viewerId: PlayerId,
    lastAckSeq?: number,
  ): void {
    if (!this.gameModule || !this.gameState) return;
    const seat = this.seats.find((s) => s.userId === viewerId);
    const isSpectator = viewerId === SPECTATOR_VIEWER_ID || !seat;
    const view = this.gameModule.viewFor(this.gameState, viewerId);
    const legalActions =
      isSpectator || seat?.botControlled || this.status !== 'started'
        ? []
        : this.gameModule.legalActions(this.gameState, viewerId);

    const payload: ServerGameStateMessage = {
      matchId: this.matchId,
      gameId: this.gameModule.id,
      round: view.round,
      phase: view.phase,
      view,
      legalActions,
      timer: this.timerState,
      hintUsed: this.hintUsedInMatch,
      unrankedDueToHint: this.hintUsedInMatch,
      botTakeoverUserIds: this.seats
        .filter((s) => s.userId && !s.isBot && s.botControlled)
        .map((s) => s.userId!),
      disconnectedUserIds: this.seats
        .filter((s) => s.userId && !s.isBot && !s.connected)
        .map((s) => s.userId!),
      ...(lastAckSeq !== undefined ? { lastAckSeq } : {}),
    };
    client.send('game_state', payload);
  }

  private sendGameStateToAll(lastAckSeq?: number): void {
    for (const client of this.clients) {
      const user = this.userBySessionId.get(client.sessionId);
      if (!user) continue;
      const isSeated = this.seats.some((s) => s.userId === user.id);
      this.sendGameStateToClient(
        client,
        isSeated ? user.id : SPECTATOR_VIEWER_ID,
        lastAckSeq,
      );
    }
  }

  private buildSnapshot(): RoomSnapshot {
    return {
      roomId: this.roomId,
      code: this.code,
      hostId: this.hostId,
      status: this.status,
      lobbySettings: this.lobbySettings,
      gameConfig: this.gameConfig,
      seats: this.seats,
      spectators: this.spectators,
      pendingSwaps: this.pendingSwaps,
      chat: this.chat,
    };
  }

  private syncDirectory(): void {
    const seatedCount = this.seats.filter((s) => s.userId !== null).length;
    const hostSeat = this.seats.find((s) => s.userId === this.hostId);
    const summary: PublicRoomSummary = {
      roomId: this.roomId,
      code: this.code,
      gameId: this.lobbySettings.gameId,
      hostId: this.hostId,
      hostName: hostSeat?.name ?? 'Host',
      status: this.status,
      seatedCount,
      maxPlayers: this.lobbySettings.maxPlayers,
      spectatorCount: this.spectators.length,
      allowSpectators: this.lobbySettings.allowSpectators,
      ranked: this.lobbySettings.ranked,
    };
    this.directory.update(summary, this.lobbySettings.isPublic);
  }

  private broadcastSnapshot(): void {
    this.syncDirectory();
    this.broadcast('room_snapshot', this.buildSnapshot());
  }
}
