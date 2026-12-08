import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from 'colyseus.js';
import type {
  RoomSnapshot,
  ServerEmoteMessage,
  ServerGameStateMessage,
  ServerHintResponseMessage,
  ServerRoomErrorMessage,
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

describe('Phase 4 Multiplayer Integration', () => {
  let server: PlatformServerInstance;
  let wsUrl: string;

  beforeAll(async () => {
    server = createPlatformServer({ port: 0 });
    const port = await server.listen();
    wsUrl = `ws://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await server.close();
  });

  it('completes a full online Blackjack match (2 humans + 1 bot + spectator) with persistence and zero hidden state in payloads', async () => {
    const u1 = server.auth.createGuest('BJHost');
    const u2 = server.auth.createGuest('BJPlayer2');
    const spec = server.auth.createGuest('BJSpectator');

    const c1 = new Client(wsUrl);
    const c2 = new Client(wsUrl);
    const cSpec = new Client(wsUrl);

    const r1 = await c1.create('game_room', {
      token: u1.token,
      lobbySettings: {
        gameId: 'blackjack',
        maxPlayers: 4,
        timerMode: 'off',
        hintsAllowed: 'full',
        ranked: false,
        allowSpectators: true,
      },
      gameConfig: { targetRounds: 1 },
    });

    const r2 = await c2.joinById(r1.roomId, { token: u2.token });
    const rSpec = await cSpec.joinById(r1.roomId, { token: spec.token, spectate: true });

    const spectatorPayloads: string[] = [];
    rSpec.onMessage('*', (type, msg) => {
      spectatorPayloads.push(JSON.stringify({ type, msg }));
    });

    const latestStates = new Map<string, ServerGameStateMessage>();
    r1.onMessage('game_state', (m: ServerGameStateMessage) => latestStates.set(u1.user.id, m));
    r2.onMessage('game_state', (m: ServerGameStateMessage) => latestStates.set(u2.user.id, m));
    rSpec.onMessage('game_state', (m: ServerGameStateMessage) => latestStates.set('spec', m));

    r1.send('host_fill_bot', { seatIndex: 2, difficulty: 'medium' });
    r1.send('toggle_ready');
    r2.send('toggle_ready');
    await nextSnapshot(
      r1,
      (s) => s.seats[2]?.isBot === true && s.seats[0]?.ready === true && s.seats[1]?.ready === true,
    );

    const endPromise = nextGameState(r1, (m) => m.phase === 'match_over');
    r1.send('host_start');

    let seq = 1;
    let safety = 0;
    while (latestStates.get(u1.user.id)?.phase !== 'match_over' && safety < 40) {
      safety += 1;
      await new Promise((res) => setTimeout(res, 20));
      const s1 = latestStates.get(u1.user.id);
      if (s1 && s1.legalActions.length > 0) {
        r1.send('game_action', { clientActionSeq: seq++, action: s1.legalActions[0] });
      }
      const s2 = latestStates.get(u2.user.id);
      if (s2 && s2.legalActions.length > 0) {
        r2.send('game_action', { clientActionSeq: seq++, action: s2.legalActions[0] });
      }
    }

    const finalMsg = await endPromise;
    expect(finalMsg.phase).toBe('match_over');

    // Verify persistence
    const persisted = server.persistence.getMatch(finalMsg.matchId);
    expect(persisted?.endedAt).toBeDefined();
    expect(persisted?.players?.length).toBe(3);
    expect(server.persistence.getMatchEvents(finalMsg.matchId).length).toBeGreaterThan(0);
    expect(server.persistence.getRoundSnapshots(finalMsg.matchId).length).toBeGreaterThan(0);

    // Spectator must NEVER have received shoe or hidden hole cards
    const specDump = spectatorPayloads.join('\n');
    expect(specDump).not.toContain('"shoe"');
    expect(specDump).not.toContain('"deck"');

    await r1.leave();
    await r2.leave();
    await rSpec.leave();
  });

  it('completes a full online Go Fish match (2 humans + 1 bot + spectator) with zero opponent hands leaked', async () => {
    const u1 = server.auth.createGuest('GFHost');
    const u2 = server.auth.createGuest('GFP2');
    const spec = server.auth.createGuest('GFSpec');

    const c1 = new Client(wsUrl);
    const c2 = new Client(wsUrl);
    const cSpec = new Client(wsUrl);

    const r1 = await c1.create('game_room', {
      token: u1.token,
      lobbySettings: {
        gameId: 'go-fish',
        maxPlayers: 3,
        timerMode: 'off',
        allowSpectators: true,
      },
      gameConfig: { targetBooks: 2 },
    });
    const r2 = await c2.joinById(r1.roomId, { token: u2.token });
    const rSpec = await cSpec.joinById(r1.roomId, { token: spec.token, spectate: true });

    const specPayloads: string[] = [];
    rSpec.onMessage('game_state', (m: ServerGameStateMessage) => {
      specPayloads.push(JSON.stringify(m));
    });

    const latestStates = new Map<string, ServerGameStateMessage>();
    r1.onMessage('game_state', (m: ServerGameStateMessage) => latestStates.set(u1.user.id, m));
    r2.onMessage('game_state', (m: ServerGameStateMessage) => latestStates.set(u2.user.id, m));

    r1.send('host_fill_bot', { seatIndex: 2, difficulty: 'easy' });
    r1.send('toggle_ready');
    r2.send('toggle_ready');
    await nextSnapshot(r1, (s) => s.seats[2]?.isBot === true && s.seats[0]?.ready === true && s.seats[1]?.ready === true);

    const endPromise = nextGameState(r1, (m) => m.phase === 'match_over', 8000);
    r1.send('host_start');

    let seq = 1;
    let safety = 0;
    while (latestStates.get(u1.user.id)?.phase !== 'match_over' && safety < 150) {
      safety += 1;
      await new Promise((res) => setTimeout(res, 15));
      const s1 = latestStates.get(u1.user.id);
      if (s1 && s1.legalActions.length > 0) {
        r1.send('game_action', { clientActionSeq: seq++, action: s1.legalActions[0] });
        continue;
      }
      const s2 = latestStates.get(u2.user.id);
      if (s2 && s2.legalActions.length > 0) {
        r2.send('game_action', { clientActionSeq: seq++, action: s2.legalActions[0] });
      }
    }

    const finalMsg = await endPromise;
    expect(finalMsg.phase).toBe('match_over');

    // Spectator view must never contain any player's hand cards or pond array
    for (const raw of specPayloads) {
      const parsed = JSON.parse(raw) as ServerGameStateMessage;
      const data = parsed.view.data as { hand: unknown[]; pond?: unknown };
      expect(data.hand).toEqual([]);
      expect(data.pond).toBeUndefined();
    }

    await r1.leave();
    await r2.leave();
    await rSpec.leave();
  });

  it('restores view on quick reconnect, triggers bot takeover after grace expiry, and allows reclaim_seat', async () => {
    const u1 = server.auth.createGuest('ReconnHost');
    const u2 = server.auth.createGuest('ReconnP2');

    const c1 = new Client(wsUrl);
    const c2 = new Client(wsUrl);

    const r1 = await c1.create('game_room', {
      token: u1.token,
      lobbySettings: {
        gameId: 'high-card',
        maxPlayers: 2,
        timerMode: 'off',
      },
      reconnectGraceOverrideMs: 120,
    });
    const r2 = await c2.joinById(r1.roomId, { token: u2.token });

    r1.send('toggle_ready');
    r2.send('toggle_ready');
    await nextSnapshot(r1, (s) => s.seats[0]?.ready === true && s.seats[1]?.ready === true);

    const startStatePromise = nextGameState(r2, (m) => m.phase === 'playing');
    r1.send('host_start');
    const beforeDrop = await startStatePromise;
    expect(beforeDrop.legalActions.length).toBeGreaterThan(0);

    // 1. Unconsented disconnect (close underlying transport without consented leave)
    (r2 as unknown as { connection: { close: () => void } }).connection.close();

    // Reconnect within grace period (< 120ms)
    const r2Quick = await c2.joinById(r1.roomId, { token: u2.token });
    const restoredPromise = nextGameState(r2Quick, (m) => m.phase === 'playing');
    r2Quick.send('request_snapshot');
    const restored = await restoredPromise;
    expect(restored.view.data).toEqual(beforeDrop.view.data);
    expect(restored.botTakeoverUserIds).not.toContain(u2.user.id);

    // 2. Disconnect again and wait PAST grace period (> 120ms) -> bot takes over
    (r2Quick as unknown as { connection: { close: () => void } }).connection.close();
    await nextSnapshot(r1, (s) => s.seats[1]?.botControlled === true);

    // Reconnect and reclaim seat
    const r2Back = await c2.joinById(r1.roomId, { token: u2.token });
    const reclaimedPromise = nextSnapshot(r1, (s) => s.seats[1]?.botControlled === false);
    r2Back.send('reclaim_seat');
    await reclaimedPromise;

    await r1.leave();
    await r2Back.leave();
  });

  it('auto-moves on 1st turn timeout and converts seat to bot after 2nd timeout', async () => {
    const u1 = server.auth.createGuest('TimerHost');
    const u2 = server.auth.createGuest('TimerP2');

    const c1 = new Client(wsUrl);
    const c2 = new Client(wsUrl);

    const r1 = await c1.create('game_room', {
      token: u1.token,
      lobbySettings: {
        gameId: 'high-card',
        maxPlayers: 2,
        timerMode: 'custom',
      },
      gameConfig: { targetScore: 3 },
      turnTimerOverrideMs: 100,
    });
    const r2 = await c2.joinById(r1.roomId, { token: u2.token });

    r1.send('toggle_ready');
    r2.send('toggle_ready');
    await nextSnapshot(r1, (s) => s.seats[0]?.ready === true && s.seats[1]?.ready === true);

    const botConvertedPromise = nextSnapshot(
      r1,
      (s) => s.seats[0]?.botControlled === true && (s.seats[0]?.timeoutCount ?? 0) >= 2,
      6000,
    );
    r1.send('host_start');

    const snap = await botConvertedPromise;
    expect(snap.seats[0]?.botControlled).toBe(true);

    await r1.leave();
    await r2.leave();
  });

  it('flags match unranked on hint, rejects illegal action, broadcasts emotes, and persists reports', async () => {
    const u1 = server.auth.createGuest('FairHost');
    const u2 = server.auth.createGuest('FairP2');
    const c1 = new Client(wsUrl);
    const c2 = new Client(wsUrl);

    const r1 = await c1.create('game_room', {
      token: u1.token,
      lobbySettings: {
        gameId: 'high-card',
        maxPlayers: 2,
        timerMode: 'off',
        hintsAllowed: 'full',
        ranked: false,
      },
    });
    const r2 = await c2.joinById(r1.roomId, { token: u2.token });

    r1.send('toggle_ready');
    r2.send('toggle_ready');
    await nextSnapshot(r1, (s) => s.seats[0]?.ready === true && s.seats[1]?.ready === true);

    const readyStart = nextGameState(r1, (m) => m.phase === 'playing');
    r1.send('host_start');
    await readyStart;

    // 1. Illegal action rejected
    const errPromise = new Promise<ServerRoomErrorMessage>((resolve) => {
      r1.onMessage('room_error', (e: ServerRoomErrorMessage) => resolve(e));
    });
    r1.send('game_action', {
      clientActionSeq: 1,
      action: { type: 'play_card', player: u1.user.id, cardId: 'non-existent-card' },
    });
    const errMsg = await errPromise;
    expect(errMsg.code).toBe('ILLEGAL_ACTION');

    // 2. Hint marks match unranked
    const hintPromise = new Promise<ServerHintResponseMessage>((resolve) => {
      r1.onMessage('hint_response', (h: ServerHintResponseMessage) => resolve(h));
    });
    r1.send('request_hint', { level: 'full' });
    const hintRes = await hintPromise;
    expect(hintRes.allowed).toBe(true);
    expect(hintRes.unrankedDueToHint).toBe(true);

    // 3. Emote broadcast
    const emotePromise = new Promise<ServerEmoteMessage>((resolve) => {
      r2.onMessage('room_emote', (e: ServerEmoteMessage) => resolve(e));
    });
    r1.send('quick_emote', { emoteId: 'clap', phraseId: 'nice_play' });
    const emote = await emotePromise;
    expect(emote.emoteId).toBe('clap');
    expect(emote.phraseId).toBe('nice_play');

    // 4. Report persisted
    const ackPromise = new Promise<{ targetUserId: string }>((resolve) => {
      r1.onMessage('report_ack', (a: { targetUserId: string }) => resolve(a));
    });
    r1.send('report_player', { targetUserId: u2.user.id, reason: 'spam' });
    const ack = await ackPromise;
    expect(ack.targetUserId).toBe(u2.user.id);
    expect(server.persistence.getReports().length).toBeGreaterThan(0);

    await r1.leave();
    await r2.leave();
  });
});
