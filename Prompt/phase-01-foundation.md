# Phase 1: Foundation

Read `00-agent-rules.md` and `docs/SPEC.md` first. Implement phase 1 only.

## Goal
A working monorepo with the engine contract, seeded RNG, card UI, animation system and a settings form generated from zod schemas.

## Packages you may touch
All packages (scaffolding), but no game rules beyond a demo game.

## Tasks
1. Scaffold the pnpm + Turborepo monorepo with the layout from the rules file. Shared tsconfig, eslint, prettier, Vitest, Playwright.
2. `packages/shared`: card types (suit, rank, deck ids for multi-deck, jokers), `Rng` interface, zod helpers, event types, `DeckSpec`.
3. `packages/engine`:
   - Seeded RNG (for example mulberry32 or sfc32) with a Fisher-Yates shuffle. Store seed per round.
   - Deck builder supporting 1 to 8 decks and optional jokers.
   - The `GameModule` contract and a registry.
   - A tiny demo game ("High Card") to prove the contract, with tests including a replay test from a seed.
4. `packages/ui-cards`:
   - `Card` (face, back, selected, disabled, highlighted), `Hand` (fan, row, grid), `Pile`, `Table` with seat positions that adapt to player count.
   - Animations with Framer Motion: deal, flip, slide, snap, win glow.
   - Animation speed setting: Normal, Fast, Skip (Skip applies instantly).
   - Four-colour deck, large-card mode, colourblind-safe suits, reduced motion respected.
5. `apps/web`:
   - Mobile-first layout, portrait and landscape, wider desktop layout with side panels.
   - Dark and light theme.
   - A settings renderer that builds a form from any game's `configSchema` (toggles, selects, numbers, presets).
   - i18next set up with English strings and empty French and Kreol files.
   - A sandbox page that plays the demo game with all card animations.
6. CI scripts: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.

## Acceptance
- Same seed always gives the same shuffle and the same demo game.
- Settings form renders correctly from the demo game schema and rejects invalid values.
- Card animations run at all three speeds and respect reduced motion.
- Sandbox looks correct at 375px width and at 1440px width.

## Out of scope
Real games, bots, accounts, networking, database.
