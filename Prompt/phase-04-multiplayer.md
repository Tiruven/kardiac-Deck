# Phase 4: Multiplayer

Read `00-agent-rules.md` and `docs/SPEC.md` first. Implement phase 4 only.

## Goal
Run the phase 2 games (Blackjack, Go Fish, Solitaire where relevant) online through the rooms from phase 3, with timers, reconnect and bot takeover.

## Packages you may touch
`apps/server`, `apps/web`, `engine`, `bots`, `hints`, `shared`, `db`.

## Tasks
1. **Game room runtime**: Colyseus game room wraps a `GameModule`. Server-side seeded shuffle, seed stored per round. Every client action is validated against `legalActions`. Clients receive only `viewFor(player)` and spectators receive the public view.
2. **Protocol**: typed messages in `packages/shared` (action, state patch, event, chat, emote, error). Optimistic UI with server reconciliation.
3. **Timers**: realtime mode with Off, 15s, 30s, 60s, custom. On timeout a bot makes one auto-move. After 2 timeouts the seat is handed to a bot.
4. **Reconnect**: player can rejoin within a grace period (default 10s for instant restore, configurable up to 2 minutes). After the grace period a bot takes over, and the player can reclaim the seat.
5. **Persistence**: snapshot state to Postgres at round boundaries, write `match_events`, write `matches` and `match_players` on completion.
6. **Chat**: quick phrases and emotes, optional free text, mute and report, rate limited.
7. **UI**: connection status, turn indicator, timer ring, reconnect banner, emote bar, hint toggle respecting room rules (hints disabled when ranked).
8. **Fairness**: if a player uses hints in a match, flag it unranked for leaderboards.

## Acceptance
- A full online Blackjack and Go Fish match with 2 to 4 humans and bots completes.
- Killing a client connection mid-game and returning within the grace period restores the exact view.
- After the grace period a bot plays, and the human can reclaim the seat.
- Timeout produces a legal bot move, and two timeouts convert the seat.
- No hidden state in any network payload (automated test inspecting payloads).
- Load test: 100 concurrent rooms on a single server instance without errors.

## Out of scope
Poker, Dutch, Prezidan, Cheat, Satat, friends, stats UI, async mode.
