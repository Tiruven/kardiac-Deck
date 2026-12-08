# Phase 3: Accounts and Rooms

Read `00-agent-rules.md` and `docs/SPEC.md` first. Implement phase 3 only.

## Goal
Login (including guest), profiles, and a room system with join codes, invite links, host controls and a lobby UI, running on Colyseus. Game play over the network comes in phase 4.

## Packages you may touch
`apps/server`, `apps/web`, `db`, `shared`.

## Tasks
1. **Database** (`packages/db`, Drizzle + Supabase Postgres): `users`, `rooms`, `matches`, `match_players`, `match_events`, `player_stats`, `reports`. Migrations included.
2. **Auth**: Supabase Auth with guest, email and Google login. Guest to account upgrade keeps the user id and stats. Profile: name, avatar, language, preferred settings.
3. **Colyseus server** (`apps/server`):
   - Lobby room and Game room types.
   - Create room with settings from the game's `configSchema`: game, preset, player count, deck count (auto or manual), timer mode (Off, 15s, 30s, 60s, custom), hints allowed (Off, Basic, Full), target score or round count, randomized seating and first dealer, default animation speed, public or private, spectators on or off, ranked toggle (ranked locks hints off and locks the default preset).
   - 6-character join codes and invite links. Public room browser. Quick play into a public room.
   - Ready check, host controls: kick, start, change rules before start, transfer host.
   - Bot fill for empty seats with difficulty chosen per seat.
   - Spectator seats that never receive hidden data. Spectator can claim an open seat.
   - Seat swap as a request and accept flow.
   - Presence in Redis (online, in game, offline).
4. **Web lobby UI**: login screen, guest button, profile, create room form (generated from schemas), join by code, room browser, room waiting screen with seats, ready states, host controls, invite link copy, language switcher (English, French, Kreol).
5. **Security basics**: rate limit room creation, chat and joins. Profanity filter on names.

## Acceptance
- Two browsers can log in (one guest, one account), create and join a room by code and by link, ready up and see each other's seats.
- Kicked users cannot rejoin without a new invite. Host transfer works.
- Spectator never receives hidden state (test with a network capture).
- Guest upgraded to account keeps the same user id.
- Integration tests for room lifecycle pass.

## Out of scope
Playing the games over the network, reconnect logic, friends, stats UI.
