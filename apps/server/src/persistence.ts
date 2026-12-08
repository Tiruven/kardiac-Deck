import { randomUUID } from 'node:crypto';
import {
  createDb,
  eq,
  matchEvents,
  matchPlayers,
  matches,
  reports,
  type DatabaseClient,
} from '@card-game/db';
import type { GameEvent } from '@card-game/shared';

export interface PersistedMatchRecord {
  readonly matchId: string;
  readonly roomId: string;
  readonly gameId: string;
  readonly config: Record<string, unknown>;
  readonly seed: string;
  readonly startedAt: Date;
  readonly endedAt?: Date;
  readonly unrankedDueToHint?: boolean;
  readonly players?: ReadonlyArray<{
    readonly userId: string | null;
    readonly seat: number;
    readonly score: number;
    readonly result: string;
    readonly isBot: boolean;
  }>;
}

export interface PersistedRoundSnapshot {
  readonly matchId: string;
  readonly round: number;
  readonly seed: string;
  readonly state: unknown;
}

export interface PersistedReport {
  readonly id: string;
  readonly reporterId: string;
  readonly targetId: string;
  readonly reason: string;
  readonly roomId: string;
  readonly createdAt: Date;
}

export class MatchPersistenceService {
  private readonly db: DatabaseClient | null;
  private readonly matchesMap = new Map<string, PersistedMatchRecord>();
  private readonly snapshotsMap = new Map<string, PersistedRoundSnapshot[]>();
  private readonly eventsMap = new Map<string, GameEvent[]>();
  private readonly reportsList: PersistedReport[] = [];

  constructor() {
    const url = process.env.DATABASE_URL;
    this.db = url ? createDb(url) : null;
  }

  async createMatch(record: {
    matchId: string;
    roomId: string;
    gameId: string;
    config: Record<string, unknown>;
    seed: string;
    startedAt: Date;
  }): Promise<void> {
    this.matchesMap.set(record.matchId, { ...record });
    this.snapshotsMap.set(record.matchId, []);
    this.eventsMap.set(record.matchId, []);

    if (this.db) {
      await this.db
        .insert(matches)
        .values({
          id: record.matchId,
          gameId: record.gameId,
          config: record.config,
          seed: record.seed,
          startedAt: record.startedAt,
        })
        .onConflictDoNothing();
    }
  }

  async saveRoundSnapshot(record: PersistedRoundSnapshot): Promise<void> {
    const list = this.snapshotsMap.get(record.matchId) ?? [];
    list.push(record);
    this.snapshotsMap.set(record.matchId, list);
  }

  async appendEvents(matchId: string, events: readonly GameEvent[]): Promise<void> {
    if (events.length === 0) return;
    const list = this.eventsMap.get(matchId) ?? [];
    list.push(...events);
    this.eventsMap.set(matchId, list);

    if (this.db) {
      await this.db.insert(matchEvents).values(
        events.map((evt, idx) => ({
          matchId,
          seq: evt.seq ?? list.length + idx,
          type: evt.type,
          payload: evt.payload,
        })),
      );
    }
  }

  async completeMatch(record: {
    matchId: string;
    endedAt: Date;
    unrankedDueToHint: boolean;
    players: ReadonlyArray<{
      userId: string | null;
      seat: number;
      score: number;
      result: string;
      isBot: boolean;
    }>;
  }): Promise<void> {
    const existing = this.matchesMap.get(record.matchId);
    if (existing) {
      this.matchesMap.set(record.matchId, {
        ...existing,
        endedAt: record.endedAt,
        unrankedDueToHint: record.unrankedDueToHint,
        players: record.players,
      });
    }

    if (this.db) {
      await this.db
        .update(matches)
        .set({ endedAt: record.endedAt })
        .where(eq(matches.id, record.matchId));

      if (record.players.length > 0) {
        await this.db.insert(matchPlayers).values(
          record.players.map((p) => ({
            matchId: record.matchId,
            userId: p.isBot ? null : p.userId,
            seat: p.seat,
            score: p.score,
            result: p.result,
            isBot: p.isBot,
          })),
        );
      }
    }
  }

  async saveReport(record: {
    reporterId: string;
    targetId: string;
    reason: string;
    roomId: string;
  }): Promise<PersistedReport> {
    const entry: PersistedReport = {
      id: randomUUID(),
      reporterId: record.reporterId,
      targetId: record.targetId,
      reason: record.reason,
      roomId: record.roomId,
      createdAt: new Date(),
    };
    this.reportsList.push(entry);

    if (this.db) {
      await this.db.insert(reports).values({
        id: entry.id,
        reporterId: entry.reporterId,
        targetId: entry.targetId,
        reason: entry.reason,
      });
    }

    return entry;
  }

  getMatch(matchId: string): PersistedMatchRecord | undefined {
    return this.matchesMap.get(matchId);
  }

  getRoundSnapshots(matchId: string): readonly PersistedRoundSnapshot[] {
    return this.snapshotsMap.get(matchId) ?? [];
  }

  getMatchEvents(matchId: string): readonly GameEvent[] {
    return this.eventsMap.get(matchId) ?? [];
  }

  getReports(): readonly PersistedReport[] {
    return this.reportsList;
  }
}
