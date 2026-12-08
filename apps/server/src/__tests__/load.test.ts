import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from 'colyseus.js';
import type { ServerGameStateMessage } from '@card-game/shared';
import { createPlatformServer, type PlatformServerInstance } from '../app.js';

describe('Load Test: 100 concurrent active rooms', () => {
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

  it(
    'runs 100 concurrent active rooms with bots on a single server instance without errors',
    { timeout: 60_000 },
    async () => {
      const ROOM_COUNT = 100;
      const rooms: Room[] = [];
      const client = new Client(wsUrl);

      await Promise.all(
        Array.from({ length: ROOM_COUNT }, async (_, idx) => {
          const guest = server.auth.createGuest(`LoadHost${idx}`);
          const gameId = idx % 2 === 0 ? 'blackjack' : 'go-fish';
          const room = await client.create('game_room', {
            token: guest.token,
            lobbySettings: {
              gameId,
              maxPlayers: 2,
              timerMode: 'off',
              isPublic: false,
            },
          });
          rooms.push(room);

          const startedPromise = new Promise<ServerGameStateMessage>((resolve, reject) => {
            const timer = setTimeout(
              () => reject(new Error(`Room ${idx} start timed out`)),
              25_000,
            );
            room.onMessage('game_state', (msg: ServerGameStateMessage) => {
              if (msg.legalActions.length > 0 || msg.phase === 'match_over') {
                clearTimeout(timer);
                resolve(msg);
              }
            });
          });

          room.send('host_fill_bot', { seatIndex: 1, difficulty: 'easy' });
          room.send('toggle_ready');
          room.send('host_start');

          const stateMsg = await startedPromise;
          if (stateMsg.legalActions.length > 0) {
            room.send('game_action', {
              clientActionSeq: 1,
              action: stateMsg.legalActions[0],
            });
          }
        }),
      );

      expect(rooms).toHaveLength(ROOM_COUNT);

      await Promise.all(rooms.map((r) => r.leave()));
    },
  );
});
