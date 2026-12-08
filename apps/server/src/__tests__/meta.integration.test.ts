import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from 'colyseus.js';
import type {
  AchievementUnlockedMessage,
  RoomSnapshot,
  ServerGameStateMessage,
  SpectatorChatMessage,
} from '@card-game/shared';
import { createPlatformServer, type PlatformServerInstance } from '../app.js';

function nextGameState(
  room: Room,
  predicate: (msg: ServerGameStateMessage) => boolean,
  timeoutMs = 5000,
): Promise<ServerGameStateMessage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Timed out waiting for game_state')),
      timeoutMs,
    );
    room.onMessage('game_state', (msg: ServerGameStateMessage) => {
      if (predicate(msg)) {
        clearTimeout(timer);
        resolve(msg);
      }
    });
  });
}

function nextSnapshot(
  room: Room,
  predicate: (snap: RoomSnapshot) => boolean,
  timeoutMs = 5000,
): Promise<RoomSnapshot> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Timed out waiting for room_snapshot')),
      timeoutMs,
    );
    room.onMessage('room_snapshot', (snap: RoomSnapshot) => {
      if (predicate(snap)) {
        clearTimeout(timer);
        resolve(snap);
      }
    });
  });
}

describe('Phase 8 Meta Integration', () => {
  let server: PlatformServerInstance;
  let wsUrl: string;
  let baseUrl: string;

  beforeAll(async () => {
    server = createPlatformServer({ port: 0 });
    const port = await server.listen();
    wsUrl = `ws://127.0.0.1:${port}`;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await server.close();
  });

  it('updates stats, achievements, titles, leaderboards, and verifies deterministic replay on match end', async () => {
    // Register a custom data-driven achievement at runtime without code changes
    server.meta.registerAchievementDefinition({
      id: 'runtime_custom_ach',
      titleKey: 'achievements.first_match.title',
      descriptionKey: 'achievements.first_match.desc',
      eventType: 'match_completed',
      gameId: 'blackjack',
      targetCount: 1,
      rewardTitleId: 'custom_runtime_title',
    });

    const host = server.auth.createGuest('MetaWinner');
    const c1 = new Client(wsUrl);
    const unlocked: AchievementUnlockedMessage[] = [];

    const r1 = await c1.create('game_room', {
      token: host.token,
      lobbySettings: { gameId: 'blackjack', maxPlayers: 2, hintsAllowed: 'basic', ranked: false },
      gameConfig: { targetRounds: 1 },
    });
    r1.onMessage('achievement_unlocked', (m: AchievementUnlockedMessage) => unlocked.push(m));

    r1.send('host_fill_bot', { seatIndex: 1, difficulty: 'easy' });
    r1.send('toggle_ready');
    await nextSnapshot(r1, (s) => s.seats[0]?.ready === true && s.seats[1]?.isBot === true);

    const stateHolder: { current: ServerGameStateMessage | null } = { current: null };
    r1.onMessage('game_state', (g: ServerGameStateMessage) => {
      stateHolder.current = g;
    });

    const betState = nextGameState(r1, (g) => g.phase === 'betting');
    r1.send('host_start');
    const g0 = await betState;
    const matchId = g0.matchId;

    let seq = 1;
    const endedPromise = nextSnapshot(r1, (s) => s.status === 'ended');
    let safety = 0;
    while (stateHolder.current?.phase !== 'match_over' && safety < 50) {
      safety += 1;
      const cur = stateHolder.current;
      if (cur && cur.legalActions.length > 0) {
        const preferred =
          cur.legalActions.find((a) => (a as { type?: string }).type === 'stand') ??
          cur.legalActions.find((a) => (a as { type?: string }).type === 'decline_insurance') ??
          cur.legalActions[0];
        r1.send('game_action', { clientActionSeq: seq++, action: preferred });
      }
      await new Promise((r) => setTimeout(r, 25));
    }

    await endedPromise;
    await new Promise((r) => setTimeout(r, 80));

    // Stats + custom runtime achievement unlocked + leaderboard updated
    const profile = server.meta.getPlayerMetaProfile(host.user.id);
    expect(profile?.globalStats.totalGames).toBe(1);
    expect(unlocked.some((u) => u.achievementId === 'runtime_custom_ach')).toBe(true);
    expect(profile?.unlockedTitleIds).toContain('custom_runtime_title');

    const lb = server.meta.getLeaderboard({ scope: 'global', gameId: 'blackjack' });
    expect(lb.some((e) => e.userId === host.user.id)).toBe(true);

    // Verify deterministic replay from stored seed and actions
    const replayRes = await fetch(`${baseUrl}/api/matches/${matchId}/replay`);
    const replayJson = (await replayRes.json()) as {
      replay: { verified: boolean; seed: string; actionCount: number };
    };
    expect(replayJson.replay.verified).toBe(true);
    expect(replayJson.replay.actionCount).toBeGreaterThan(0);

    await r1.leave();
  });

  it('excludes hint-flagged matches from leaderboards', async () => {
    const uHint = server.auth.createGuest('HintPlayer');
    const c1 = new Client(wsUrl);
    const r1 = await c1.create('game_room', {
      token: uHint.token,
      lobbySettings: { gameId: 'blackjack', maxPlayers: 2, hintsAllowed: 'basic', ranked: false },
      gameConfig: { targetRounds: 1 },
    });

    r1.send('host_fill_bot', { seatIndex: 1, difficulty: 'easy' });
    r1.send('toggle_ready');
    await nextSnapshot(r1, (s) => s.seats[0]?.ready === true && s.seats[1]?.isBot === true);

    const hintStateHolder: { current: ServerGameStateMessage | null } = { current: null };
    r1.onMessage('game_state', (g: ServerGameStateMessage) => {
      hintStateHolder.current = g;
    });

    const betState = nextGameState(r1, (g) => g.phase === 'betting');
    r1.send('host_start');
    await betState;

    // Request a hint before playing -> flags match as unrankedDueToHint
    const hintAck = new Promise<void>((resolve) => {
      r1.onMessage('hint_response', () => resolve());
    });
    r1.send('request_hint', { level: 'basic' });
    await hintAck;

    let seq = 1;
    const endedPromise = nextSnapshot(r1, (s) => s.status === 'ended');
    let safety = 0;
    while (hintStateHolder.current?.phase !== 'match_over' && safety < 50) {
      safety += 1;
      const cur = hintStateHolder.current;
      if (cur && cur.legalActions.length > 0) {
        const preferred =
          cur.legalActions.find((a) => (a as { type?: string }).type === 'stand') ??
          cur.legalActions.find((a) => (a as { type?: string }).type === 'decline_insurance') ??
          cur.legalActions[0];
        r1.send('game_action', { clientActionSeq: seq++, action: preferred });
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    await endedPromise;
    await new Promise((r) => setTimeout(r, 60));

    // Personal stats incremented, but user MUST NOT appear on any leaderboard
    const profile = server.meta.getPlayerMetaProfile(uHint.user.id);
    expect(profile?.globalStats.totalGames).toBe(1);

    const globalLb = server.meta.getLeaderboard({ scope: 'global', gameId: 'all' });
    const weeklyLb = server.meta.getLeaderboard({ scope: 'weekly', gameId: 'all' });
    expect(globalLb.some((e) => e.userId === uHint.user.id)).toBe(false);
    expect(weeklyLb.some((e) => e.userId === uHint.user.id)).toBe(false);

    await r1.leave();
  });

  it('supports friends, blocking, and separate spectator-only chat', async () => {
    const a = server.auth.createGuest('FriendA');
    const b = server.auth.createGuest('FriendB');
    const spec = server.auth.createGuest('SpectatorC');

    // Add & accept friend
    const req = server.meta.sendFriendRequest(a.user.id, b.user.friendCode!);
    expect(req.ok).toBe(true);
    expect(server.meta.respondFriendRequest(b.user.id, a.user.id, true).ok).toBe(true);
    const friendsA = await server.meta.listFriends(a.user.id);
    expect(friendsA.some((f) => f.userId === b.user.id && f.status === 'accepted')).toBe(true);

    // Block prevents invites
    server.meta.blockUser(a.user.id, b.user.id);
    const inv = server.meta.sendInvite(b.user.id, a.user.id, 'r1', 'ABC234', 'blackjack');
    expect(inv.ok).toBe(false);

    // Separate spectator chat never leaks to seated players
    const cHost = new Client(wsUrl);
    const cSpec = new Client(wsUrl);
    const rHost = await cHost.create('game_room', {
      token: a.token,
      lobbySettings: { gameId: 'blackjack', maxPlayers: 1, allowSpectators: true },
    });
    const rSpec = await cSpec.joinById(rHost.roomId, { token: spec.token, spectate: true });

    const hostReceivedSpecChat: SpectatorChatMessage[] = [];
    const specReceivedSpecChat: SpectatorChatMessage[] = [];
    rHost.onMessage('spectator_chat', (m: SpectatorChatMessage) => hostReceivedSpecChat.push(m));
    rSpec.onMessage('spectator_chat', (m: SpectatorChatMessage) => specReceivedSpecChat.push(m));

    rSpec.send('spectator_chat', { text: 'Nice table!' });
    await new Promise((r) => setTimeout(r, 80));

    expect(specReceivedSpecChat).toHaveLength(1);
    expect(specReceivedSpecChat[0]!.text).toBe('Nice table!');
    expect(hostReceivedSpecChat).toHaveLength(0);

    await rHost.leave();
    await rSpec.leave();
  });
});
