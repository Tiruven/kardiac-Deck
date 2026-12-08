# Phase 7: Romi and Famme P

Read `00-agent-rules.md` and `docs/SPEC.md` first. Do NOT start this phase until the owner has confirmed the Mauritian rules. The values below are proposals. Implement everything as configurable settings.

## Goal
Romi (rummy family) and Famme P (Old Maid) on a shared matching and melding module with separate rule configs.

## Packages you may touch
`engine`, `bots`, `hints`, `shared`, `ui-cards`, `apps/server`, `apps/web`.

## Romi **[VERIFY ALL]**
- 2 to 6 players. 2 to 4 players: 1 deck plus 2 jokers. 5 to 6 players: 2 decks plus 4 jokers.
- Deal 7 cards (2 players) or 6 (3+).
- Turn: draw from stock or discard pile, optionally meld, then discard.
- Melds: sets (3 or 4 of a rank, different suits) and runs (3+ same suit). Ace low or high, no wrap-around (setting).
- Settings: opening meld minimum points (default 0, optional 30), pure sequence required, joker substitution rules, laying off on existing melds, Ace value 1 or 11.
- Going out: discard the last card. Round score: sum of opponents' remaining card points (face cards 10).
- Match target adjustable (default 100).
- Hints: suggest melds, flag cards worth keeping, warn about high-point cards held.
- Bots: Easy, Medium (meld greedy), Hard (tracks discards).

## Famme P **[VERIFY ALL]**
- 2 to 8 players, 1 deck with one queen removed so the Queen of Spades is the odd card (setting: which queen).
- Deal all cards. Discard pairs by rank (setting: rank only, or rank and colour).
- Each turn draw one card from the next player's hand, discard any new pairs.
- The player left holding the Famme P loses the round.
- Match: first to lose N rounds is out, or lowest losses after N rounds.
- Hints: highlight pairs, show how many cards remain. Bots: Easy random, Medium tries to hide the Famme P in a fixed position.
- UI: fanned hand with tap to draw from a neighbour, drawn-card animation, loser animation.

## Shared module
A `matching-melding` module in the engine with reusable pair, set and run detection, used by both games and later Gin Rummy.

## Acceptance
- 10,000 bot-only games per game with zero illegal moves.
- Meld detection tests (sets, runs, jokers, ace high and low).
- Every proposed rule is a visible setting, and the final report lists which defaults the owner must confirm.

## Out of scope
Gin Rummy (later).
