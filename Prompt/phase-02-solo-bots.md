# Phase 2: Solo Mode with Bots

Read `00-agent-rules.md` and `docs/SPEC.md` first. Implement phase 2 only.

## Goal
Playable offline solo games against bots: Blackjack, Go Fish, Solitaire, with the hint system and interactive how-to overlays.

## Packages you may touch
`engine`, `bots`, `hints`, `shared`, `ui-cards`, `apps/web`.

## Tasks
### Engine games
1. **Blackjack**: 1 to 7 seats, decks 1/2/4/6/8 (default 6), cut card reshuffle. Settings: dealer hits or stands on soft 17, double down, split (max splits), insurance, blackjack payout (default 3:2), surrender optional. Chips and bets.
2. **Go Fish**: 2 to 6 players, 1 deck, deal 7 for 2 to 3 players and 5 for 4+. Books of four. Settings: deal size, whether to draw on a successful ask.
3. **Solitaire (Klondike)**: draw 1 or draw 3, unlimited or limited redeals, undo, auto-complete, scoring (standard or Vegas, setting).

### Hints package
Hint levels: Off, Basic, Full. Hints are a pure function of `viewFor(player)`.
- Blackjack: basic strategy suggestion (hit, stand, double, split) with a one-line reason.
- Go Fish: best ask using known cards.
- Solitaire: next best move, highlight movable cards, auto-complete offer.
- Hints are disabled by default when the room is ranked.

### Bots package
Easy (random legal with deliberate mistakes), Medium (heuristics, limited memory), Hard (counting and best-response). Bots call `viewFor` only and never read hidden state.

### Web app
1. Game picker and solo setup screen using the settings renderer.
2. Table UI for each game with tap or drag to play, drop zones, animations.
3. Hint toggle and level control in-game.
4. Interactive "How to Play" overlay per game: scripted hands from a preset deck running on the real engine, step-by-step highlights, skippable.
5. First-time popup per game (skippable) and a practice match option with "pause and explain" popups.
6. Local persistence of settings and solo stats (localStorage).

## Acceptance
- 10,000 bot-vs-bot simulated games per game complete with zero illegal moves.
- Blackjack basic strategy hint matches a published basic strategy table for the default rules (include the test).
- Every decision point has a hint at Full level.
- Overlays run on the real engine, not mock data.

## Out of scope
Accounts, networking, Poker, Dutch, Prezidan, Satat.
