import type { z } from 'zod';
import type { DeckSpec, GameEvent, PlayerId, PlayerView, Rng, ScoreDelta } from '@card-game/shared';

export interface GameModule<State, Action, Config, ViewData = unknown> {
  id: string;
  defaultConfig: Config;
  configSchema: z.ZodType<Config, z.ZodTypeDef, unknown>;
  minPlayers: number;
  maxPlayers: number;
  deckPlan(players: number, config: Config): DeckSpec;
  init(players: PlayerId[], config: Config, rng: Rng): State;
  legalActions(state: State, player: PlayerId): Action[];
  apply(state: State, action: Action, rng: Rng): { state: State; events: GameEvent[] };
  viewFor(state: State, player: PlayerId): PlayerView<ViewData>;
  isRoundOver(state: State): boolean;
  scoreRound(state: State): ScoreDelta;
  isMatchOver(state: State, config: Config): boolean;
}
