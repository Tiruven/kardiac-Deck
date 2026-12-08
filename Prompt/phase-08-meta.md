# Phase 8: Meta (Friends, Stats, Achievements, Titles, Leaderboards)

Read `00-agent-rules.md` and `docs/SPEC.md` first. Implement phase 8 only.

## Goal
Social and progression features across all games built so far.

## Packages you may touch
`db`, `shared`, `apps/server`, `apps/web`, `engine` (events only).

## Tasks
1. **Friends**: search, add by code or username, accept and decline, block, presence (online, in game, offline), invite to room.
2. **Stats**: per-game (games, wins, win rate, streak, best streak, points) and global (total games, best streak, level). Updated from `match_events` on match completion. Matches that used hints are flagged unranked and excluded from leaderboards.
3. **Achievements**: data-driven definitions (JSON or DB rows) subscribing to engine events (`trick_won`, `dutch_called`, `kapot`, `blackjack`, `snap_success`, and so on). Progress tracking, unlock toast, achievement page. Include at least 25 starter achievements across games, with Mauritian-themed ones (for example Kapot Master, Sharp Snapper, Prezidan Forever).
4. **Titles**: unlocked by achievements, player picks a displayed title shown on profile, seats and leaderboards.
5. **Leaderboards**: global, friends, per game, weekly. Cached in Redis, refreshed on match end.
6. **Spectator polish**: live spectator count, spectator chat separate from players, spectate friends' games, no hidden information.
7. **Moderation**: report flow, admin review table, mute and block lists respected in chat and invites.
8. **Profile page**: avatar, title, stats, achievements, recent matches, replay link (using stored seeds and events).

## Acceptance
- Playing a full match updates stats, achievements and leaderboards correctly.
- Achievement definitions can be added without code changes.
- Hint-flagged matches never appear in leaderboards (test).
- Replay of a finished match reproduces the final scores exactly from seed and events.

## Out of scope
Cosmetics store, async mode.
