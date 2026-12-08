import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from 'colyseus.js';
import type {
  RoomSnapshot,
  ServerGameStateMessage,
  ServerRoomErrorMessage,
  ServerSignalMessage,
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

describe('Phase 6 Satat Room Integration', () => {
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

  it('swaps seats mid-lobby and updates team assignments (Team A <-> Team B)', async () => {
    const g1 = server.auth.createGuest('Alice');
    const g2 = server.auth.createGuest('Bob');
    const c1 = new Client(wsUrl);
    const c2 = new Client(wsUrl);

    const r1 = await c1.create('game_room', {
      token: g1.token,
      lobbySettings: { gameId: 'satat', maxPlayers: 4 },
    });
    const r2 = await c2.joinById(r1.roomId, { token: g2.token });

    const swappedPromise = nextSnapshot(
      r1,
      (s) => s.seats[0]?.userId === g2.user.id && s.seats[1]?.userId === g1.user.id,
    );

    const swapReqPromise = new Promise<{ requestId: string }>((resolve) => {
      r2.onMessage('swap_request', (req: { requestId: string }) => resolve(req));
    });

    r1.send('request_seat_swap', { targetSeatIndex: 1 });
    const req = await swapReqPromise;
    r2.send('respond_seat_swap', { requestId: req.requestId, accept: true });

    const swapped = await swappedPromise;
    expect(swapped.seats[0]?.userId).toBe(g2.user.id);
    expect(swapped.seats[0]?.team).toBe('A');
    expect(swapped.seats[1]?.userId).toBe(g1.user.id);
    expect(swapped.seats[1]?.team).toBe('B');

    await r1.leave();
    await r2.leave();
  });

  it('enforces partner_only vs everyone signal visibility and cooldown rate limiting', async () => {
    const users = [
      server.auth.createGuest('P0'),
      server.auth.createGuest('P1'),
      server.auth.createGuest('P2'),
      server.auth.createGuest('P3'),
    ];
    const clients = users.map(() => new Client(wsUrl));

    const r0 = await clients[0]!.create('game_room', {
      token: users[0]!.token,
      lobbySettings: { gameId: 'satat', maxPlayers: 4, randomizedSeating: false },
      gameConfig: { signalVisibility: 'partner_only', signalCooldownSec: 5 },
      signalCooldownOverrideMs: 500,
    });
    const rooms = [r0];
    for (let i = 1; i < 4; i += 1) {
      rooms.push(await clients[i]!.joinById(r0.roomId, { token: users[i]!.token }));
    }

    const signalsBySeat: ServerSignalMessage[][] = [[], [], [], []];
    const errorsBySeat: ServerRoomErrorMessage[][] = [[], [], [], []];
    rooms.forEach((rm, idx) => {
      rm.onMessage('satat_signal', (msg: ServerSignalMessage) => signalsBySeat[idx]!.push(msg));
      rm.onMessage('room_error', (err: ServerRoomErrorMessage) => errorsBySeat[idx]!.push(err));
    });

    const readySnap = nextSnapshot(r0, (s) => s.seats.every((seat) => seat.ready));
    rooms.forEach((rm) => rm.send('toggle_ready'));
    await readySnap;

    const callTrumpState = nextGameState(r0, (g) => g.phase === 'call_trump');
    r0.send('host_start');
    await callTrumpState;

    // Seat 1 (P1) calls trump so game enters 'play'
    const playState = nextGameState(r0, (g) => g.phase === 'play');
    rooms[1]!.send('game_action', {
      clientActionSeq: 1,
      action: { type: 'call_trump', player: users[1]!.user.id, suit: 'spades' },
    });
    await playState;

    // Seat 0 sends partner_only signal 'pile'
    const p2SignalPromise = new Promise<ServerSignalMessage>((resolve) => {
      rooms[2]!.onMessage('satat_signal', (msg: ServerSignalMessage) => resolve(msg));
    });
    r0.send('satat_signal', { signal: 'pile' });
    const receivedByPartner = await p2SignalPromise;
    expect(receivedByPartner.signal).toBe('pile');
    expect(receivedByPartner.team).toBe('A');

    // Allow a brief tick to verify opponents did NOT receive signal
    await new Promise((r) => setTimeout(r, 100));
    expect(signalsBySeat[0]).toHaveLength(1);
    expect(signalsBySeat[2]).toHaveLength(1);
    expect(signalsBySeat[1]).toHaveLength(0);
    expect(signalsBySeat[3]).toHaveLength(0);

    // Rapid repeat triggers SIGNAL_RATE_LIMITED
    const ratePromise = new Promise<ServerRoomErrorMessage>((resolve) => {
      r0.onMessage('room_error', (err: ServerRoomErrorMessage) => resolve(err));
    });
    r0.send('satat_signal', { signal: 'vire' });
    const err = await ratePromise;
    expect(err.code).toBe('SIGNAL_RATE_LIMITED');

    await Promise.all(rooms.map((rm) => rm.leave()));
  });

  it('broadcasts signals to everyone when signalVisibility is everyone', async () => {
    const users = [
      server.auth.createGuest('E0'),
      server.auth.createGuest('E1'),
      server.auth.createGuest('E2'),
      server.auth.createGuest('E3'),
    ];
    const clients = users.map(() => new Client(wsUrl));
    const r0 = await clients[0]!.create('game_room', {
      token: users[0]!.token,
      lobbySettings: { gameId: 'satat', maxPlayers: 4, randomizedSeating: false },
      gameConfig: { signalVisibility: 'everyone' },
      signalCooldownOverrideMs: 100,
    });
    const rooms = [r0];
    for (let i = 1; i < 4; i += 1) {
      rooms.push(await clients[i]!.joinById(r0.roomId, { token: users[i]!.token }));
    }

    const oppSignalPromise = new Promise<ServerSignalMessage>((resolve) => {
      rooms[1]!.onMessage('satat_signal', (msg: ServerSignalMessage) => resolve(msg));
    });

    const readySnap = nextSnapshot(r0, (s) => s.seats.every((seat) => seat.ready));
    rooms.forEach((rm) => rm.send('toggle_ready'));
    await readySnap;

    const callTrumpState = nextGameState(r0, (g) => g.phase === 'call_trump');
    r0.send('host_start');
    await callTrumpState;

    r0.send('satat_signal', { signal: 'grate' });
    const oppGot = await oppSignalPromise;
    expect(oppGot.signal).toBe('grate');

    await Promise.all(rooms.map((rm) => rm.leave()));
  });
});
