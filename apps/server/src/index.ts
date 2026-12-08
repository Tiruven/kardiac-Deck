import { pathToFileURL } from 'node:url';
import { createPlatformServer } from './app.js';

export const SERVER_PACKAGE_READY = true;
export * from './app.js';
export * from './auth.js';
export * from './presence.js';
export * from './persistence.js';
export * from './rooms/RoomDirectory.js';
export * from './rooms/PlatformLobbyRoom.js';
export * from './rooms/CardGameRoom.js';

const isDirectEntry =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  const server = createPlatformServer();
  void server.listen().then((port) => {
    console.log(`Colyseus server listening on http://127.0.0.1:${port}`);
  });
}
