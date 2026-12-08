# Phase 5: Core Social Games

Read `00-agent-rules.md` and `docs/SPEC.md` first. Implement phase 5 only.

## Goal
Add Texas Hold'em, Cheat (BS), Dutch and Prezidan/Trufes, solo and online, with hints and bots.

## Packages you may touch
`engine`, `bots`, `hints`, `shared`, `ui-cards`, `apps/server`, `apps/web`.

## 5.1 Texas Hold'em
- 2 to 9 players, 1 deck, burn cards, blinds, buy-in, side pots, all-in, showdown.
- Hand evaluator with full tests (including ties and kickers).
- UI: togglable hand rankings list, live "your best hand" label, outs and win percentage in Full hint mode.
- Hints: best hand, outs, pot odds. Bots: Easy random, Medium rule-based, Hard equity calculation.
- Omaha is later, do not build it.

## 5.2 Cheat (BS / I Doubt It)
- 3 to 10 players. 1 deck for 3 to 5, 2 decks for 6 to 10, jokers optional.
- Settings: penalty size, call only the previous player, jokers.
- Hints: required rank reminder, count of that rank still unseen. Bots bluff and call using counting.

## 5.3 Dutch (Mauritian default, Classic preset)
- 2 to 8 players. 1 deck for 2 to 5, 2 decks for 6 to 8, jokers optional.
- Deal 4 face-down cards in a 2x2 grid. Each player peeks at 2 of their own cards once at the start.
- Card values presets:
  - **Mauritian (default):** Ace 1, 2 to 10 face value, J, Q, K all 10 (red and black Kings both 10).
  - **Classic:** Red King 0, Black King 13, J and Q 10.
  - Toggles: Red King 0, Ace power, J and Q value (10, 11 or 12).
- Turn: draw from the draw pile (look, swap with one own card or discard) or take the top discard (must swap).
- Discard powers trigger only when drawn from the draw pile and discarded immediately, and are optional to use:
  - Queen: peek at one of your own cards (both presets).
  - Jack: blind swap any 2 cards on the table (both presets).
  - Ace: force a player to draw a penalty card (Classic only).
- Snapping: after any discard, any player holding a matching rank may slam a card within the snap window (default 3s, setting). Server timestamps decide who was first. **[VERIFY]** snapping applies to every discard. Wrong snap: card returns plus 1 penalty card.
- Calling Dutch: at the start of your turn. Everyone else gets one final turn, caller's cards are locked. Lowest or tied lowest scores 0, otherwise caller scores own total plus 10.
- If a player snaps away all their cards they score 0 and the round ends **[VERIFY]**.
- Match ends when someone reaches the target (default 100). Lowest total wins. Optional rule: landing exactly on 100 resets to 50.
- Hints: known-card tracker, estimated total, "safe to call Dutch" indicator, snappable discards.
- Bots: Medium and Hard have limited memory of peeked cards.

## 5.4 Prezidan / Trufes
- 3 to 6 players, 1 deck.
- Ranking setting: **Ace high (default)** order A, 2, K, Q, J, 10, 9, 8, 7, 6, 5, 4, 3 (3 lowest). Option **2 high**: 2, A, K and so on.
- Bomb rule: default mode, a played Ace set clears the pile and the player leads again. In 2 high mode the bomb applies to 2s.
- Deal all cards round-robin. Extra cards go to the players after the dealer in round 1, and to the lowest ranked players in later rounds **[VERIFY]**. First round starter: holder of 3 of Clubs (setting: random).
- Play: single, pair, triple or quad. Followers play the same quantity of strictly higher rank or pass. Re-entry after passing in the same trick is allowed (setting). When everyone passes, the last player who played leads.
- Titles: 3 players Prezidan, Neutral, Trou. 4 players Prezidan, Vis-Prezidan, Vis-Trou, Trou. 5 to 6 add Neutrals.
- Exchange before next round: Trou gives 2 highest cards to Prezidan who returns any 2. Vis-Trou and Vis-Prezidan swap 1. Skipped in round 1. Trou deals, Prezidan leads.
- Scoring adjustable in lobby: points per title (default 3, 2, 1, 0, 0), end by target score (default 15, options 10, 15, 25, custom) or fixed rounds (default 5).
- Optional house rules, all off by default: revolution on four-of-a-kind, jump-in with identical cards, skip on equal rank.
- Hints: highlight playable sets, suggest the lowest winning play, warn when passing hands over the lead.

## Acceptance
- 10,000 bot-only games per game with zero illegal moves.
- Hand evaluator passes a standard poker test suite.
- Dutch snap race resolved by server time in a multi-client test.
- Every rule difference above is a setting visible in the lobby form.
- Solo and online both work for all four games.
