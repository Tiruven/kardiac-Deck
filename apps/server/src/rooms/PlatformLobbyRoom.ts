import { Room, type Client } from 'colyseus';
import type { RoomDirectory } from './RoomDirectory.js';

export interface PlatformLobbyDeps {
  directory: RoomDirectory;
}

export class PlatformLobbyRoom extends Room {
  private directory!: RoomDirectory;
  private unsubscribe: (() => void) | null = null;

  onCreate(options: PlatformLobbyDeps): void {
    this.directory = options.directory;
    this.unsubscribe = this.directory.onChange(() => {
      this.broadcast('rooms_list', { rooms: this.directory.listPublic() });
    });
  }

  onJoin(client: Client): void {
    client.send('rooms_list', { rooms: this.directory.listPublic() });
  }

  onDispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }
}
