import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getTableName } from 'drizzle-orm';
import {
  matchEvents,
  matchPlayers,
  matches,
  playerStats,
  reports,
  rooms,
  users,
} from '../index.js';

describe('db schema and migration', () => {
  it('exports all 7 Drizzle tables', () => {
    expect(getTableName(users)).toBe('users');
    expect(getTableName(rooms)).toBe('rooms');
    expect(getTableName(matches)).toBe('matches');
    expect(getTableName(matchPlayers)).toBe('match_players');
    expect(getTableName(matchEvents)).toBe('match_events');
    expect(getTableName(playerStats)).toBe('player_stats');
    expect(getTableName(reports)).toBe('reports');
  });

  it('includes SQL DDL for all 7 tables in 0000_initial.sql', () => {
    const sqlPath = resolve(process.cwd(), 'drizzle/0000_initial.sql');
    const sql = readFileSync(sqlPath, 'utf8');
    for (const table of [
      'users',
      'rooms',
      'matches',
      'match_players',
      'match_events',
      'player_stats',
      'reports',
    ]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS "${table}"`);
    }
  });
});
