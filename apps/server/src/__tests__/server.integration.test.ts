import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from 'colyseus.js';
import type { AuthSession, RoomSnapshot, SeatSwapRequest } from '@card-game/shared';
import { createPlatformServer, type PlatformServerInstance } from '../app.js';

function waitForSnapshot(
  room: Room,
  predicate: (snap: RoomSnapshot) => boolean,
  timeoutMs = 4000,
): Promise<RoomSnapshot> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Timed out waiting for room_snapshot'));
    }, timeoutMs);
    const handler = (snap: RoomSnapshot) => {
      if (predicate(snap)) {
        clearTimeout(timer);
        resolve(snap);
      }
    };
    room.onMessage('room_snapshot', handler);
  });
}

describe('Phase 3 Server Integration', () => {
  let server: PlatformServerInstance;
  let baseUrl: string;
  let wsUrl: string;

  beforeAll(async () => {
    server = createPlatformServer({ port: 0 });
    const port = await server.listen();
    baseUrl = `http://127.0.0.1:${port}`;
    wsUrl = `ws://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await server.close();
  });

  it('creates guest, updates profile, and upgrades to account keeping the exact user.id', async () => {
    const guestRes = await fetch(`${baseUrl}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'IslandGuest', language: 'en' }),
    });
    expect(guestRes.status).toBe(200);
    const guestSession = (await guestRes.json()) as AuthSession;
    expect(guestSession.user.isGuest).toBe(true);

    const patchRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guestSession.token}`,
      },
      body: JSON.stringify({ avatar: 'diamond', language: 'fr' }),
    });
    expect(patchRes.status).toBe(200);

    const upgradeRes = await fetch(`${baseUrl}/api/auth/upgrade`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guestSession.token}`,
      },
      body: JSON.stringify({
        email: 'upgraded@example.com',
        password: 'password123',
        name: 'UpgradedAce',
      }),
    });
    expect(upgradeRes.status).toBe(200);
    const upgraded = (await upgradeRes.json()) as AuthSession;
    expect(upgraded.user.id).toBe(guestSession.user.id);
    expect(upgraded.user.isGuest).toBe(false);
    expect(upgraded.user.avatar).toBe('diamond');
    expect(upgraded.user.language).toBe('fr');
  });

  it('enforces profanity filter and rate limits', async () => {
    const badRes = await fetch(`${baseUrl}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'BadShitPlayer' }),
    });
    expect(badRes.status).toBe(400);

    const rl1 = await server.presence.consumeRateLimit('test-bucket', 2, 60_000);
    const rl2 = await server.presence.consumeRateLimit('test-bucket', 2, 60_000);
    const rl3 = await server.presence.consumeRateLimit('test-bucket', 2, 60_000);
    expect(rl1.allowed).toBe(true);
    expect(rl2.allowed).toBe(true);
    expect(rl3.allowed).toBe(false);
  });

  it('runs room lifecycle: join by code, ranked lock, bot fill, seat swap, host transfer, kick/reinvite, and spectator privacy capture', async () => {
    const hostSession = server.auth.createGuest('HostPlayer');
    const p2Session = server.auth.registerEmail('p2@example.com', 'secret12', 'PlayerTwo');
    const specSession = server.auth.createGuest('SpectatorOne');

    const clientHost = new Client(wsUrl);
    const clientP2 = new Client(wsUrl);
    const clientSpec = new Client(wsUrl);

    // 1. Host creates a ranked room (must lock hintsAllowed to 'off' and preset to 'default')
    const hostRoom = await clientHost.create('game_room', {
      token: hostSession.token,
      lobbySettings: {
        gameId: 'blackjack',
        maxPlayers: 4,
        ranked: true,
        hintsAllowed: 'full',
        preset: 'custom_mode',
        isPublic: true,
        allowSpectators: true,
      },
    });

    const initialSnap = await new Promise<RoomSnapshot>((resolve) => {
      hostRoom.onMessage('room_snapshot', (snap: RoomSnapshot) => resolve(snap));
    });
    expect(initialSnap.code).toHaveLength(6);
    expect(initialSnap.lobbySettings.hintsAllowed).toBe('off');
    expect(initialSnap.lobbySettings.preset).toBe('default');

    // 2. Lookup by 6-char code & public room browser & quick-play
    const codeRes = await fetch(`${baseUrl}/api/rooms/code/${initialSnap.code}`);
    expect(codeRes.status).toBe(200);
    const quickRes = await fetch(`${baseUrl}/api/rooms/quick-play`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId: 'blackjack' }),
    });
    expect(quickRes.status).toBe(200);

    // 3. Player 2 joins by roomId
    const p2JoinedSnapPromise = waitForSnapshot(
      hostRoom,
      (s) => s.seats.filter((x) => x.userId !== null).length === 2,
    );
    const p2Room = await clientP2.joinById(hostRoom.roomId, { token: p2Session.token });
    await p2JoinedSnapPromise;

    // 4. Spectator joins and captures ALL network messages to verify zero hidden secrets
    const spectatorCapturedPayloads: string[] = [];
    const specRoom = await clientSpec.joinById(hostRoom.roomId, {
      token: specSession.token,
      spectate: true,
    });
    specRoom.onMessage('*', (type, message) => {
      spectatorCapturedPayloads.push(JSON.stringify({ type, message }));
    });

    // Trigger updates while spectator is connected (bot fill + chat + seat swap)
    const swapPromise = new Promise<SeatSwapRequest>((resolve) => {
      p2Room.onMessage('swap_request', (req: SeatSwapRequest) => resolve(req));
    });
    hostRoom.send('request_seat_swap', { targetSeatIndex: 1 });
    const swapReq = await swapPromise;
    p2Room.send('respond_seat_swap', { requestId: swapReq.requestId, accept: true });

    await waitForSnapshot(
      hostRoom,
      (s) => s.seats[0]?.userId === p2Session.user.id && s.seats[1]?.userId === hostSession.user.id,
    );

    hostRoom.send('host_fill_bot', { seatIndex: 2, difficulty: 'hard' });
    hostRoom.send('chat_message', { text: 'oh shit nice seat!' });
    await waitForSnapshot(
      hostRoom,
      (s) => s.seats[2]?.isBot === true && s.chat.length === 1,
    );

    // Spectator network capture assertion: zero secret keys or values leaked
    const joinedCapture = spectatorCapturedPayloads.join('\n');
    expect(joinedCapture).not.toContain('serverHiddenSecrets');
    expect(joinedCapture).not.toContain('SECRET-CARD');
    expect(joinedCapture).not.toContain('secret-seed-');
    expect(joinedCapture).toContain('oh *** nice seat!');

    // Spectator claims open seat 3
    specRoom.send('spectator_claim_seat', { seatIndex: 3 });
    await waitForSnapshot(
      hostRoom,
      (s) => s.seats[3]?.userId === specSession.user.id && s.spectators.length === 0,
    );

    // 5. Host kicks Spectator, verifies rejoin is rejected without reinvite, then reinvites
    const specLeftPromise = new Promise<number>((resolve) => {
      specRoom.onLeave((code) => resolve(code));
    });
    hostRoom.send('host_kick', { targetUserId: specSession.user.id });
    await specLeftPromise;

    await expect(
      clientSpec.joinById(hostRoom.roomId, { token: specSession.token }),
    ).rejects.toThrow();

    const reinvitePromise = new Promise<string>((resolve) => {
      hostRoom.onMessage('reinvite_issued', (data: { inviteToken: string }) =>
        resolve(data.inviteToken),
      );
    });
    hostRoom.send('host_reinvite', { targetUserId: specSession.user.id });
    const inviteToken = await reinvitePromise;

    const specRejoined = await clientSpec.joinById(hostRoom.roomId, {
      token: specSession.token,
      inviteToken,
    });
    expect(specRejoined.roomId).toBe(hostRoom.roomId);

    // 6. Host transfers host to Player 2, both ready up, new host starts room
    hostRoom.send('host_transfer', { targetUserId: p2Session.user.id });
    await waitForSnapshot(hostRoom, (s) => s.hostId === p2Session.user.id);

    hostRoom.send('toggle_ready');
    p2Room.send('toggle_ready');
    specRejoined.send('toggle_ready');
    await waitForSnapshot(
      p2Room,
      (s) => s.seats.filter((x) => x.userId !== null).every((x) => x.ready),
    );

    p2Room.send('host_start');
    await waitForSnapshot(p2Room, (s) => s.status === 'started');

    const presence = await server.presence.getStatus(p2Session.user.id);
    expect(presence).toBe('in_game');

    await hostRoom.leave();
    await p2Room.leave();
    await specRejoined.leave();
  });
});
