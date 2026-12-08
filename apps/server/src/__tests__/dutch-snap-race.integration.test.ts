import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from 'colyseus.js';
import type {
  RoomSnapshot,
  ServerGameStateMessage,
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

describe('Phase 5 Dutch Snap Race & Social Games Online', () => {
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

  it('resolves Dutch snap race by server arrival order and rejects second concurrent snap', async () => {
    const u1 = server.auth.createGuest('DutchHost');
    const u2 = server.auth.createGuest('DutchP2');
    const u3 = server.auth.createGuest('DutchP3');

    const c1 = new Client(wsUrl);
    const c2 = new Client(wsUrl);
    const c3 = new Client(wsUrl);

    const r1 = await c1.create('game_room', {
      token: u1.token,
      lobbySettings: { gameId: 'dutch', maxPlayers: 3, timerMode: 'off' },
      snapWindowOverrideMs: 1500,
    });
    const r2 = await c2.joinById(r1.roomId, { token: u2.token });
    const r3 = await c3.joinById(r1.roomId, { token: u3.token });

    r1.send('toggle_ready');
    r2.send('toggle_ready');
    r3.send('toggle_ready');
    await nextSnapshot(
      r1,
      (s) =>
        s.seats[0]?.ready === true &&
        s.seats[1]?.ready === true &&
        s.seats[2]?.ready === true,
    );

    const peekPhasePromise = nextGameState(r1, (m) => m.phase === 'initial_peek');
    r1.send('host_start');
    await peekPhasePromise;

    const turnStartPromise = nextGameState(r1, (m) => m.phase === 'turn_start');
    r1.send('game_action', {
      clientActionSeq: 1,
      action: { type: 'peek_initial', player: u1.user.id, indices: [0, 1] },
    });
    r2.send('game_action', {
      clientActionSeq: 1,
      action: { type: 'peek_initial', player: u2.user.id, indices: [0, 1] },
    });
    r3.send('game_action', {
      clientActionSeq: 1,
      action: { type: 'peek_initial', player: u3.user.id, indices: [0, 1] },
    });
    await turnStartPromise;

    const drawnPromise = nextGameState(r1, (m) => m.phase === 'drawn_stock');
    r1.send('game_action', {
      clientActionSeq: 2,
      action: { type: 'draw_stock', player: u1.user.id },
    });
    await drawnPromise;

    // Swap card 0 -> enters snap_window
    const snapWindowPromise = nextGameState(r2, (m) => m.phase === 'snap_window');
    r1.send('game_action', {
      clientActionSeq: 3,
      action: { type: 'swap_own', player: u1.user.id, cardIndex: 0 },
    });
    await snapWindowPromise;

    // Both P2 and P3 race to snap! First server arrival wins, second gets SNAP_ALREADY_CLAIMED
    const p3ErrPromise = new Promise<ServerRoomErrorMessage>((resolve) => {
      r3.onMessage('room_error', (err: ServerRoomErrorMessage) => resolve(err));
    });
    const afterSnapPromise = nextGameState(r1, (m) => m.phase === 'turn_start');

    r2.send('game_action', {
      clientActionSeq: 2,
      action: { type: 'snap', player: u2.user.id, cardIndex: 0 },
    });
    r3.send('game_action', {
      clientActionSeq: 2,
      action: { type: 'snap', player: u3.user.id, cardIndex: 0 },
    });

    const [p3Err, afterSnap] = await Promise.all([p3ErrPromise, afterSnapPromise]);
    expect(p3Err.code).toBe('SNAP_ALREADY_CLAIMED');
    expect(afterSnap.phase).toBe('turn_start');

    await r1.leave();
    await r2.leave();
    await r3.leave();
  });
});
