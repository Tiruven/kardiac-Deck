# Phase 6: Satat

Read `00-agent-rules.md` and `docs/SPEC.md` first. Implement phase 6 only.

## Goal
Mauritian trick-taking game Satat: engine, teams, table signals, Kapot exchange, seat swap, bot partner, tutorial.

## Packages you may touch
`engine`, `bots`, `hints`, `shared`, `ui-cards`, `apps/server`, `apps/web`.

## Rules (everything marked [VERIFY] must be a setting)
- 4 players, 2 fixed teams, partners sit opposite. 1 deck.
- Ranking high to low: 2 of Hearts (highest in the game), A, K, Q, J, 10, 9, 8, 7, 6, 5, 4, 3, then 2 of the other suits (lowest).
- Deal: dealer gives 5 cards each. The player to the dealer's left (Trump Maker) names trump. If the Trump Maker holds no J, Q or K they may request a reshuffle, max 2 per round, same dealer redeals **[VERIFY]**. Then deal the remaining 8 cards each.
- Play: Trump Maker leads trick 1. Must follow suit if able. 2 of Hearts may be played at any time, wins the trick, and counts as following hearts **[VERIFY]**. If 2 of Hearts is led, followers may play any card **[VERIFY]**. Void in the led suit: play trump or discard. Trick winner leads next.
- Round win: first team to 7 tricks.
- Kapot: a team that wins the first 7 tricks may stop (7-0) or push for 13-0, decided after trick 7. If they push and lose a trick they keep the 7-0 result (setting) **[VERIFY]**.
- Kapot exchange before next round: each loser is paired with the winner seated across. For 7-0, the loser gives 1 trump of their choice and receives any unwanted card. For 13-0, 2 trumps each. A loser with no trump gives nothing **[VERIFY]**.
- Rotation: dealer and Trump Maker both rotate clockwise.
- Match scoring adjustable in lobby: normal win 1 point, 7-0 win 2 points, 13-0 win 3 points. Target default 7 points (options 3, 5, 7, 10, custom).

## Table signals (realtime only)
- Pile (knock): holds the Ace or top remaining card of that suit.
- Grate (scratch): playing last card of that suit.
- Vire (turn motion): switch suits or play trump.
- Lese (open hand): let the opponent take the trick.
- Use the Kreol names with accents (Pilé, Graté, Viré, Lésé) in the UI.
- Settings: visibility Everyone (default) or Partner only, cooldown (default 5s). Signals can be bluffs. Each has an animation and sound. Disabled in solo unless the bot partner reads them. Disabled in async mode.

## Tasks
1. Engine, config schema, event emission (`trick_won`, `kapot`, `trump_called`, `signal_sent`).
2. Server room: teams, partner seating, seat swap that changes team (request and accept), signal channel with rate limit and visibility rule.
3. Hints: legal cards highlighted, trump count remaining, tricks needed, suggested lead, partner signal reminder.
4. Bots: Easy random legal, Medium follows heuristics (win cheap, save trump, return partner's suit), Hard uses card counting plus ISMCTS over hidden hands. Bot partner can read and send signals. Bots only use `viewFor`.
5. UI: table with partner opposite, trump indicator, trick history, signal buttons with animations, Kapot exchange screen, Kapot celebration.
6. Interactive how-to overlay and practice mode using scripted deals, including a 2 of Hearts example and a Kapot example.

## Acceptance
- 10,000 bot-only rounds with zero illegal moves.
- Tests for: 2 of Hearts always wins, led 2 of Hearts rule, follow-suit enforcement, reshuffle limit, 7-0 and 13-0 exchange, pushing for 13-0 and losing a trick.
- Signal visibility setting verified in a network test (opponents do not receive partner-only signals).
- Seat swap changes team correctly mid-lobby.

## Out of scope
Async mode, ranked rating for Satat.
