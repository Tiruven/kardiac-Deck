import { normalizeRoomCode, type PublicRoomSummary } from '@card-game/shared';

interface DirectoryEntry {
  summary: PublicRoomSummary;
  isPublic: boolean;
}

export class RoomDirectory {
  private readonly rooms = new Map<string, DirectoryEntry>();
  private readonly roomIdByCode = new Map<string, string>();
  private readonly listeners = new Set<() => void>();

  register(summary: PublicRoomSummary, isPublic: boolean): void {
    const code = normalizeRoomCode(summary.code);
    this.rooms.set(summary.roomId, { summary: { ...summary, code }, isPublic });
    this.roomIdByCode.set(code, summary.roomId);
    this.notify();
  }

  update(summary: PublicRoomSummary, isPublic: boolean): void {
    this.register(summary, isPublic);
  }

  unregister(roomId: string): void {
    const existing = this.rooms.get(roomId);
    if (!existing) return;
    this.roomIdByCode.delete(existing.summary.code);
    this.rooms.delete(roomId);
    this.notify();
  }

  hasCode(code: string): boolean {
    return this.roomIdByCode.has(normalizeRoomCode(code));
  }

  findByCode(code: string): PublicRoomSummary | null {
    const roomId = this.roomIdByCode.get(normalizeRoomCode(code));
    if (!roomId) return null;
    return this.rooms.get(roomId)?.summary ?? null;
  }

  listPublic(gameId?: string): PublicRoomSummary[] {
    const out: PublicRoomSummary[] = [];
    for (const entry of this.rooms.values()) {
      if (!entry.isPublic) continue;
      if (gameId && entry.summary.gameId !== gameId) continue;
      out.push(entry.summary);
    }
    return out;
  }

  findQuickPlay(gameId?: string): PublicRoomSummary | null {
    const candidates = this.listPublic(gameId).filter(
      (r) => r.status === 'waiting' && r.seatedCount < r.maxPlayers,
    );
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.seatedCount - a.seatedCount);
    return candidates[0] ?? null;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
