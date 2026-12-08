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
import type { GameEvent, MatchReplayResult, MatchSummary, PlayerId } from '@card-game/shared';
import { createRng, gameRegistry } from '@card-game/engine';

export interface PersistedMatchRecord {
  readonly matchId: string;
  readonly roomId: string;
  readonly gameId: string;
  readonly config: Record<string, unknown>;
  readonly seed: string;
  readonly playerIds?: readonly PlayerId[];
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
  readonly status: 'open' | 'reviewed' | 'dismissed';
  readonly createdAt: Date;
}

export class MatchPersistenceService {
  private readonly db: DatabaseClient | null;
  private readonly matchesMap = new Map<string, PersistedMatchRecord>();
  private readonly snapshotsMap = new Map<string, PersistedRoundSnapshot[]>();
  private readonly eventsMap = new Map<string, GameEvent[]>();
  private readonly actionsMap = new Map<string, unknown[]>();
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
    playerIds?: readonly PlayerId[];
    startedAt: Date;
  }): Promise<void> {
    this.matchesMap.set(record.matchId, { ...record });
    this.snapshotsMap.set(record.matchId, []);
    this.eventsMap.set(record.matchId, []);
    this.actionsMap.set(record.matchId, []);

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

  recordAction(matchId: string, action: unknown): void {
    const list = this.actionsMap.get(matchId) ?? [];
    list.push(action);
    this.actionsMap.set(matchId, list);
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
      status: 'open',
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

  updateReportStatus(
    reportId: string,
    status: 'open' | 'reviewed' | 'dismissed',
  ): PersistedReport | null {
    const idx = this.reportsList.findIndex((r) => r.id === reportId);
    if (idx < 0) return null;
    const updated: PersistedReport = { ...this.reportsList[idx]!, status };
    this.reportsList[idx] = updated;
    return updated;
  }

  listMatchesForUser(userId: string): MatchSummary[] {
    const list: MatchSummary[] = [];
    for (const m of this.matchesMap.values()) {
      const me = m.players?.find((p) => p.userId === userId);
      if (!me) continue;
      list.push({
        matchId: m.matchId,
        gameId: m.gameId,
        seed: m.seed,
        startedAt: m.startedAt.toISOString(),
        endedAt: m.endedAt ? m.endedAt.toISOString() : null,
        unrankedDueToHint: Boolean(m.unrankedDueToHint),
        myScore: me.score,
        myResult: me.result,
      });
    }
    return list.sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt));
  }

  replayMatchFromSeed(matchId: string): MatchReplayResult | null {
    const record = this.matchesMap.get(matchId);
    if (!record) return null;
    const mod = gameRegistry.get(record.gameId);
    if (!mod) return null;

    const actions = this.actionsMap.get(matchId) ?? [];
    const events = this.eventsMap.get(matchId) ?? [];
    const playerIds =
      record.playerIds ??
      (record.players?.map((p) => p.userId ?? `bot-seat-${p.seat}`) ?? []);
    if (playerIds.length === 0) return null;

    const rng = createRng(record.seed);
    let state = mod.init([...playerIds], record.config, rng);
    for (const act of actions) {
      state = mod.apply(state, act, rng).state;
    }

    const replayedScores = mod.scoreRound(state);
    const storedScores: Record<string, number> = {};
    for (const p of record.players ?? []) {
      const pid = p.userId ?? `bot-seat-${p.seat}`;
      storedScores[pid] = p.score;
    }

    const verified =
      Object.keys(storedScores).length === 0 ||
      Object.keys(storedScores).every(
        (pid) => (replayedScores[pid] ?? 0) === (storedScores[pid] ?? 0),
      );

    return {
      matchId,
      gameId: record.gameId,
      seed: record.seed,
      verified,
      replayedScores,
      storedScores,
      actionCount: actions.length,
      eventCount: events.length,
    };
  }
}
