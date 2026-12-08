# 00 Agent Rules (read before every phase)

You are building a multiplayer and solo card game platform. The full spec lives in `docs/SPEC.md`. Read it first. Each phase prompt in this folder tells you what to build now. Never build ahead of the current phase.

## Working rules
1. Implement ONLY the phase you are given. Touch only the packages listed in that phase.
2. Engine and tests first, UI second. Show test output as proof before moving to UI.
3. Anything marked **[VERIFY]** in the spec is an unconfirmed rule. Implement it as a config setting with the proposed default, and list it in your final report. Do not treat it as final.
4. Never invent rules. If a rule is missing or ambiguous, add a config option with a sensible default and flag it in the report.
5. Every rule difference (presets, house rules, deck counts, timers, targets) is a setting driven by a zod schema. No hardcoded rule branches.
6. Server-authoritative. Clients never receive hidden information. Always go through `viewFor(player)`.
7. The engine is pure TypeScript: no I/O, no `Date.now`, no `Math.random`. Inject a seeded RNG.
8. All user-facing strings go in i18n files (English first, French and Kreol keys prepared). No hardcoded text.
9. Do not use the em dash character in any code comments, docs or UI text.
10. Do not create docx or md documentation files unless the phase asks for them.

## Stack (fixed)
TypeScript, pnpm workspaces + Turborepo, React + Vite + Zustand + Framer Motion + Tailwind, i18next, Node + Colyseus, PostgreSQL (Supabase) + Drizzle, Redis (Upstash), Supabase Auth, Vitest, Playwright.

## Repository layout
```
/apps/web        React client
/apps/server     Colyseus server + REST API
/packages/engine Pure rules
/packages/bots   Bots (engine only)
/packages/hints  Hints (engine only)
/packages/shared Types, constants, zod schemas
/packages/ui-cards Card, hand, table, animation components
/packages/db     Drizzle schema and migrations
```

## Engine contract
```ts
interface GameModule<State, Action, Config> {
  id: string
  defaultConfig: Config
  configSchema: ZodSchema<Config>
  minPlayers: number; maxPlayers: number
  deckPlan(players: number, config: Config): DeckSpec
  init(players: PlayerId[], config: Config, rng: Rng): State
  legalActions(state: State, player: PlayerId): Action[]
  apply(state: State, action: Action, rng: Rng): { state: State; events: GameEvent[] }
  viewFor(state: State, player: PlayerId): PlayerView
  isRoundOver(state: State): boolean
  scoreRound(state: State): ScoreDelta
  isMatchOver(state: State, config: Config): boolean
}
```

## Definition of done (every phase)
- Engine unit tests pass, with replay tests from stored seeds.
- A full match completes between bots with no illegal moves.
- A hint exists for each decision point of the games in scope.
- Lint and typecheck pass across the monorepo.
- Final report posted in chat using the format below.

## Final report format
1. What was built (short list)
2. Test results (command and summary)
3. Settings added (name, default)
4. **[VERIFY]** rules implemented and where they live in the config
5. Known gaps or questions for the owner
