import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  avatar: text('avatar').notNull().default('spade'),
  language: text('language').notNull().default('en'),
  isGuest: boolean('is_guest').notNull().default(true),
  email: text('email').unique(),
  passwordHash: text('password_hash'),
  preferredSettings: jsonb('preferred_settings')
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const rooms = pgTable('rooms', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 6 }).notNull().unique(),
  gameId: text('game_id').notNull(),
  config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
  lobbySettings: jsonb('lobby_settings').$type<Record<string, unknown>>().notNull().default({}),
  hostId: uuid('host_id')
    .notNull()
    .references(() => users.id),
  status: text('status').notNull().default('waiting'),
  isPublic: boolean('is_public').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const matches = pgTable('matches', {
  id: uuid('id').primaryKey().defaultRandom(),
  roomId: uuid('room_id').references(() => rooms.id),
  gameId: text('game_id').notNull(),
  config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
  seed: text('seed').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
});

export const matchPlayers = pgTable('match_players', {
  id: uuid('id').primaryKey().defaultRandom(),
  matchId: uuid('match_id')
    .notNull()
    .references(() => matches.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id),
  seat: integer('seat').notNull(),
  team: integer('team'),
  score: integer('score').notNull().default(0),
  result: text('result').notNull().default('pending'),
  isBot: boolean('is_bot').notNull().default(false),
});

export const matchEvents = pgTable('match_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  matchId: uuid('match_id')
    .notNull()
    .references(() => matches.id, { onDelete: 'cascade' }),
  seq: integer('seq').notNull(),
  type: text('type').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const playerStats = pgTable('player_stats', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  gameId: text('game_id').notNull(),
  games: integer('games').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  streak: integer('streak').notNull().default(0),
  bestStreak: integer('best_streak').notNull().default(0),
  points: integer('points').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const reports = pgTable('reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  reporterId: uuid('reporter_id')
    .notNull()
    .references(() => users.id),
  targetId: uuid('target_id')
    .notNull()
    .references(() => users.id),
  reason: text('reason').notNull(),
  roomId: uuid('room_id').references(() => rooms.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
