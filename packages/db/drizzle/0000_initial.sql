CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "avatar" text DEFAULT 'spade' NOT NULL,
  "language" text DEFAULT 'en' NOT NULL,
  "is_guest" boolean DEFAULT true NOT NULL,
  "email" text UNIQUE,
  "password_hash" text,
  "preferred_settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "rooms" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" varchar(6) NOT NULL UNIQUE,
  "game_id" text NOT NULL,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "lobby_settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "host_id" uuid NOT NULL REFERENCES "users"("id"),
  "status" text DEFAULT 'waiting' NOT NULL,
  "is_public" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "matches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "room_id" uuid REFERENCES "rooms"("id"),
  "game_id" text NOT NULL,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "seed" text NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ended_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS "match_players" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "match_id" uuid NOT NULL REFERENCES "matches"("id") ON DELETE CASCADE,
  "user_id" uuid REFERENCES "users"("id"),
  "seat" integer NOT NULL,
  "team" integer,
  "score" integer DEFAULT 0 NOT NULL,
  "result" text DEFAULT 'pending' NOT NULL,
  "is_bot" boolean DEFAULT false NOT NULL
);

CREATE TABLE IF NOT EXISTS "match_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "match_id" uuid NOT NULL REFERENCES "matches"("id") ON DELETE CASCADE,
  "seq" integer NOT NULL,
  "type" text NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "player_stats" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "game_id" text NOT NULL,
  "games" integer DEFAULT 0 NOT NULL,
  "wins" integer DEFAULT 0 NOT NULL,
  "streak" integer DEFAULT 0 NOT NULL,
  "best_streak" integer DEFAULT 0 NOT NULL,
  "points" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reporter_id" uuid NOT NULL REFERENCES "users"("id"),
  "target_id" uuid NOT NULL REFERENCES "users"("id"),
  "reason" text NOT NULL,
  "room_id" uuid REFERENCES "rooms"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
