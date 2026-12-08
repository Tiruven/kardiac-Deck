1. Product overview

A multiplayer and solo card game platform, mobile-first with a larger PC layout. It includes international games and Mauritian games, with hints, bots, rooms, stats and achievements.

Principles

Server-authoritative: clients never hold hidden information.
One shared rules engine used by server, bots, hints and tests.
Every rule difference is a setting, not a code branch.
Hints are a first-class feature with levels.
Realtime first, async turn-based later.
2. Tech stack
Layer	Choice
Language	TypeScript everywhere
Monorepo	pnpm workspaces + Turborepo
Client	React + Vite, Zustand (state), Framer Motion (animation), Tailwind
i18n	i18next (English, French, Kreol)
Realtime server	Node.js + Colyseus
Database	PostgreSQL via Supabase, accessed with Drizzle ORM
Cache/presence	Redis (Upstash)
Auth	Supabase Auth (guest, email, Google)
Tests	Vitest (engine and bots), Playwright (UI)
Hosting	Client on Vercel or Cloudflare, game server on Fly.io or Railway
Mobile later	Capacitor wrapper, PWA for offline solo
3. Repository layout
/apps
  /web            React client
  /server         Colyseus game server + REST API
/packages
  /engine         Pure rules: (state, action, config) -> new state
  /bots           Bot logic using engine only
  /hints          Hint generators using engine only
  /shared         Types, constants, validation schemas (zod)
  /ui-cards       Card, hand, table, animation components
  /db             Drizzle schema and migrations

Engine contract (every game implements it)

ts
interface GameModule<State, Action, Config> {
  id: string
  defaultConfig: Config
  configSchema: ZodSchema<Config>      // drives lobby settings UI
  minPlayers: number; maxPlayers: number
  deckPlan(players: number, config: Config): DeckSpec
  init(players: PlayerId[], config: Config, rng: Rng): State
  legalActions(state: State, player: PlayerId): Action[]
  apply(state: State, action: Action, rng: Rng): { state: State; events: GameEvent[] }
  viewFor(state: State, player: PlayerId): PlayerView   // hides secret info
  isRoundOver(state: State): boolean
  scoreRound(state: State): ScoreDelta
  isMatchOver(state: State, config: Config): boolean
}

Rules for the engine: no I/O, no Date.now, no Math.random (inject a seeded RNG for replays and tests), and every action emits events that achievements and stats subscribe to.

4. Lobby and social

Entry

Login with email or Google, or play as guest.
Guest to account upgrade keeps stats.
Profile: name, avatar, language, preferred settings.

Rooms

Create room: pick game, set rules, set timer mode, public or private.
Join by 6-character code, invite link, or public room browser.
Ready check, host controls (kick, start, change rules before start, transfer host).
Bot fill for empty seats, with bot difficulty chosen per seat.
Spectators: never receive hidden hands. A spectator can claim an open seat.
Seat swap: request/accept flow. In Satat a swap can change team.
Reconnect: a player can rejoin within a grace period. A bot takes over after the grace period and the player can reclaim the seat.
Quick play: matchmaking into a public room.

Social

Friends list with presence (online, in game, offline), invite to room.
Quick chat phrases and emotes, free text chat optional, mute and report.
Leaderboards: global, friends, per game, weekly.

Progress

Points, win streaks, per-game stats, achievements, titles (see section 8).

Lobby creation settings (all games)

Game, rules preset, player count, deck count (auto or manual)
Timer mode: Off, 15s, 30s, 60s, custom. Timeout triggers a bot auto-move, and two timeouts hand the seat to a bot.
Hints allowed: Off, Basic, Full (default Off in ranked)
Target score or round count (adjustable per game, see section 6)
Randomized card option: shuffled seating and shuffled first dealer
Animation speed default: Normal, Fast, Skip
Public or private, spectators on or off
Ranked toggle (locks hints off and locks rules to the default preset)
5. Decks and player counts (all configurable)
Game	Players	Decks
Blackjack	1 to 7 seats	1, 2, 4, 6 or 8 (default 6), cut card reshuffle
Texas Hold'em	2 to 9	1
Cheat (BS)	3 to 10	1 for 3 to 5, 2 for 6 to 10, jokers optional
Go Fish	2 to 6	1, deal 7 for 2 to 3 players, 5 for 4+
Dutch	2 to 8	1 for 2 to 5, 2 for 6 to 8, jokers optional
Prezidan/Trufes	3 to 6	1 (2 decks if you later allow 7+)
Satat	4 (2 teams)	1
Romi	2 to 6	1 for 2 to 4, 2 for 5 to 6, plus jokers (see below)
Famme P	2 to 8	1, Queen of Spades is the odd card [VERIFY]
Gin Rummy	2	1
Crazy Eights	2 to 8	1 for 2 to 5, 2 for 6+
Hearts	3 to 5	1 (remove 2♦ for 3 players, 2♦ and 2♣ for 5)
Spades	4	1
Solitaire	1	1 (Spider uses 2)

These are conventional defaults. Implement them as deckPlan() defaults that the host can override.

6. Game specifications
6.1 Dutch (memory, lowest score)

Players/deck: see section 5. 4 face-down cards per player in a 2x2 grid. Each player peeks at 2 of their own cards once at the start.

Presets

	Mauritian (default)	Classic
Ace	1	1
2 to 10	face value	face value
Jack, Queen, King	10 each	J, Q = 10
Red King	10	0
Black King	10	13
Queen discard power	Peek own card	Peek own card
Jack discard power	Blind swap any 2 cards	Blind swap any 2 cards
Ace discard power	None	Force a player to draw a penalty card

Individual toggles: Red King 0, Ace power, J/Q values (10, 11/12).

Turn

Draw from the draw pile (look, then swap with one own card or discard it), or take the top discard (must swap).
Powers trigger only when the card is drawn from the draw pile and discarded immediately. Using a power is optional.
Snapping: after any discard, any player holding a matching rank can slam one of their cards within a snap window (default 3s, setting). The server decides who was first. Wrong snap: card returns plus 1 penalty card. Snapping applies to every discard [VERIFY].

Calling Dutch

At the start of your turn. Everyone else gets one final turn, caller's cards are locked.
Lowest or tied lowest: caller scores 0. Otherwise caller scores own total plus 10 penalty.

Match: ends when someone reaches 100 or more, lowest total wins. Optional rule: landing exactly on 100 resets to 50. If a player snaps away all cards, they score 0 and the round ends [VERIFY].

Hints: known-card tracker, current estimated total, "safe to call Dutch" indicator, which discards are snappable.

6.2 Prezidan / Trufes (shedding, hierarchy)

Players: 3 to 6, 1 deck.

Ranking (setting)

Ace high (default): A, 2? No: A, K, Q, J, 10 down to 3 is not the Mauritian order. Use the order you gave: A, 2, K, Q, J, 10, 9, 8, 7, 6, 5, 4, 3 with 3 lowest.
2 high option: 2, A, K and so on.
Bomb rule: in the default, a played Ace set clears the pile and the player leads again. In 2 high mode the bomb applies to 2s.

Deal: all cards round-robin. Extras go to the players after the dealer in round 1, and to the lowest-ranked players in later rounds [VERIFY]. First round start: holder of 3♣ (setting: random).

Play: lead a single, pair, triple or quad. Followers play the same quantity of strictly higher rank, or pass. Re-entry after passing in the same trick is allowed (setting). When everyone passes, the last player who played leads fresh.

Titles by player count

3: Prezidan, Neutral, Trou
4: Prezidan, Vis-Prezidan, Vis-Trou, Trou
5 to 6: add Neutrals in the middle

Card exchange before next round: Trou gives 2 highest cards to Prezidan, who returns any 2. Vis-Trou and Vis-Prezidan swap 1. Trou deals, Prezidan leads. Exchange is skipped on a tie or first round.

Match scoring (adjustable in lobby): points per title each round (default Prezidan 3, Vis 2, Neutral 1, Vis-Trou 0, Trou 0). Match end by target score (default 15, options 10/15/25/custom) or fixed rounds (default 5).

Optional house rules (all off by default): revolution on four-of-a-kind, jump-in with identical cards, skip on equal rank.

Hints: highlight playable sets, suggest the lowest winning play, warn when passing would hand over the lead.

6.3 Satat (4 players, 2 teams)

Seating: partners opposite. 1 deck.

Ranking: 2♥ is the highest card in the game, then A, K, Q, J, 10 down to 3, then 2 of the other suits (lowest).

Deal and trump

Dealer deals 5 cards each.
Player to dealer's left (Trump Maker) names trump. If they hold no J, Q or K, they may request a reshuffle, max 2 per round, same dealer redeals [VERIFY].
Deal the remaining 8 cards each.

Play

Trump Maker leads trick 1. Must follow suit if able.
2♥ may be played at any time, wins the trick, and counts as following hearts [VERIFY]. If 2♥ is led, followers may play any card [VERIFY].
Void in led suit: play trump or discard.
Winner leads next trick.

Round win: first team to 7 tricks.

Kapot (7-0): a team that wins the first 7 tricks may stop or push for 13-0 (decision after trick 7). If they push and lose a trick, they keep the 7-0 result (setting). Exchange before next round: each loser is paired with the winner seated across, loser gives 1 trump (their choice) for an unwanted card. For 13-0, 2 trumps each. A loser with no trump gives nothing [VERIFY].

Rotation: dealer and Trump Maker both rotate clockwise.

Match scoring (adjustable in lobby): normal win 1 point, 7-0 win 2 points, 13-0 win 3 points. Target default 7 points (options 3/5/7/10/custom).

Table signals (realtime only)

Pilé (knock): holds the Ace or top remaining card of that suit
Graté (scratch): playing last card of that suit
Viré (turn motion): switch suits or play trump
Lésé (open hand): let the opponent take the trick

Settings: visibility Everyone (default) or Partner only, cooldown (default 5s), signals may be bluffs. Each has an animation and sound. Disabled in async mode.

Hints: legal cards highlighted, trump count remaining, tricks needed, suggested lead, partner signal reminders.

6.4 Romi and Famme P (Mauritian rules)

I do not have verified Mauritian rules for these, so treat everything here as a configurable starting point [VERIFY ALL]. Ask a local player to confirm before building phase 7.

Romi (Rummy family) proposed defaults

2 to 4 players: 1 deck plus 2 jokers. 5 to 6 players: 2 decks plus 4 jokers.
Deal 7 cards (2 players) or 6 (3+) [VERIFY].
Turn: draw from stock or discard pile, optionally meld, then discard.
Melds: sets (3 or 4 of a rank, different suits) and runs (3+ same suit). Ace low or high, no wrap-around (setting).
Opening meld minimum points (default 0, optional 30), pure sequence required (setting), joker substitution rules (setting).
Going out: discard last card. Round score: sum of opponents' remaining card points (A 1 or 11 setting, face 10).
Match target: adjustable (default 100).

Famme P (Old Maid) proposed defaults

Remove 1 queen so the Queen of Spades (Famme P) is the odd card.
Deal all cards. Discard pairs by rank (setting: pair by rank only, or by rank and colour).
Draw one card from the next player's hand per turn, match and discard pairs.
Last player holding the Famme P loses. Match: first to lose N rounds is out, or lowest losses after N rounds.

Since you said they are similar, build them on a shared "matching and melding" module with separate rule configs.

6.5 International games (summary)
Blackjack: configurable decks, dealer soft 17, double down, split, insurance, blackjack payout (3:2 default). Basic strategy hint with a one-line reason.
Hold'em: blinds, buy-in, hand ranking cheat sheet toggle, live best-hand label, outs and win percentage in Full hint mode. Omaha later.
Cheat (BS): decks, jokers, penalty size, call only the previous player (setting). Hint shows required rank and count of that rank still unseen.
Go Fish: hint suggests best ask using known cards.
Solitaire: Klondike first (draw 1 or 3), undo, hint, auto-complete. Spider and FreeCell later.
Later additions: Crazy Eights, Hearts, Spades, Gin Rummy, Baccarat, Hi-Lo, Memory, Speed, Slapjack.
7. Design requirements
Layouts: mobile portrait and landscape, tablet, desktop with a wider table and side panels.
Table: interactive, drag or tap to play, drop zones, seat positions adapt to player count.
Cards and effects: deal, flip, slide, snap, win glow. Animation speed Normal, Fast, Skip (skip applies instantly, for example blackjack card turns).
Poker panel: togglable hand rankings list and a best-hand hint.
Accessibility: four-colour deck, large-card mode, colourblind-safe suits, reduced motion, sound and haptics toggles, screen reader labels on cards.
Themes: dark mode, light mode. Cosmetics and skins [LI].
Offline: PWA with offline solo mode.
Onboarding: first-time per-game popup (skippable), interactive "How to Play" overlays with scripted hands from a preset deck run on the real engine, and a practice match against bots with "pause and explain" popups.
8. Stats, achievements, titles
Engine emits events (trick_won, dutch_called, kapot, blackjack, snap_success, and so on). Achievement definitions subscribe to events, so they are data, not code.
Per-game stats: games, wins, win rate, streaks, points. Global stats: total games, best streak, level.
Titles unlocked by achievements (for example Prezidan, Kapot Master, Sharp Snapper). Player picks a displayed title.
Hints used in a match flag it as unranked for leaderboard purposes.
9. Bots
Level	Behaviour
Easy	Random legal move, deliberate mistakes
Medium	Heuristics, limited memory (Dutch bots remember only some peeks)
Hard	Card counting plus hidden-card sampling (ISMCTS) for Satat and Prezidan, equity calculation for Poker

Rules: bots only use viewFor(player), never hidden state. They fill empty seats, replace disconnected or timed-out players, and in Satat a bot partner can read and send signals.

10. Data model (PostgreSQL)
users (id, name, avatar, language, is_guest, created_at)
friendships (user_id, friend_id, status)
rooms (id, code, game_id, config jsonb, host_id, status)
matches (id, room_id, game_id, config jsonb, started_at, ended_at)
match_players (match_id, user_id, seat, team, score, result, is_bot)
match_events (match_id, seq, type, payload jsonb) for replays and achievements
player_stats (user_id, game_id, games, wins, streak, best_streak, points)
achievements and user_achievements, titles and user_titles
reports (reporter_id, target_id, reason, room_id)

Redis holds presence, live room metadata and rate limits. Colyseus holds live game state in memory, with snapshots written to Postgres for reconnect and async mode.

11. Security and fairness
Server-side seeded shuffle, seed stored per round for audit.
Validate every action against legalActions.
Rate limit chat, emotes and signals.
Server timestamps decide Dutch snap order.
Profanity filter, report flow, ban list.
12. Non-functional
Target 60 fps animation on mid-range phones.
Reconnect within 10 seconds restores the full view.
Engine unit test coverage above 90 percent, including replay tests from stored seeds.
All user-facing strings in i18n files, none hardcoded.
13. Build phases (give your agent one phase at a time)
Foundation: monorepo, engine contract, seeded RNG, card UI, animation system, settings schema renderer.
Solo with bots: Blackjack, Go Fish, Solitaire, hints system, how-to overlays.
Accounts and rooms: guest login, rooms, join codes, invite links, Colyseus setup.
Multiplayer: the phase 2 games online, reconnect, timers, bot takeover.
Core social games: Poker with hand hints, Cheat, Dutch, Prezidan.
Satat: engine, signals, kapot exchange, teams, seat swap, bot partner.
Romi and Famme P after rules are confirmed.
Meta: friends, stats, achievements, titles, leaderboards, spectators.
Polish: accessibility, i18n (English, French, Kreol), PWA, Capacitor.
Later [LI]: async turn-based, cosmetics and skins, Omaha, extra games.

Acceptance for every phase: engine tests pass, a full match completes between bots, and a hint is available for each decision point.


