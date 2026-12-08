# Phase 10: Later Items [LI]

Read `00-agent-rules.md` and `docs/SPEC.md` first. These are independent items. Ask the owner which one to build, then implement only that one.

## Item A: Async turn-based mode
- Players take turns over hours or days with push and email notifications.
- Game state saved in PostgreSQL (rooms in memory are not enough). Resume after server restart.
- Per-turn deadline setting (for example 24h, 48h) with bot or forfeit on expiry.
- Realtime-only features are disabled: Dutch snapping and Satat signals.
- Acceptance: a Prezidan or Go Fish match runs across server restarts and notifications fire.

## Item B: Cosmetics and skins
- Card backs, card faces, table felts, avatars frames, emote packs.
- Unlocked via achievements or levels. No payments in this item unless the owner asks.
- Equipped items shown to other players. Defaults always available, accessibility decks never locked behind unlocks.

## Item C: Poker variants
- Omaha using the existing evaluator and betting engine, hints updated for Omaha hand strength.

## Item D: Extra games
Build one game per task, each with config schema, hints, bots, how-to overlay and tests.
- Crazy Eights, Hearts, Spades, Gin Rummy, Baccarat, Hi-Lo, Memory, Speed, Slapjack, Spider and FreeCell.
- Hearts: remove 2 of Diamonds for 3 players, 2 of Diamonds and 2 of Clubs for 5 players.

## Acceptance (any item)
Same definition of done as `00-agent-rules.md`, plus a note in the final report on what changed in shared packages.
