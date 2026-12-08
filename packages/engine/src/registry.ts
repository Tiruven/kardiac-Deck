import type { GameModule } from './contract.js';
import { highCardModule } from './demo/high-card.js';
import { blackjackModule } from './games/blackjack.js';
import { goFishModule } from './games/go-fish.js';
import { solitaireModule } from './games/solitaire.js';
import { texasHoldemModule } from './games/texas-holdem.js';
import { cheatModule } from './games/cheat.js';
import { dutchModule } from './games/dutch.js';
import { prezidanModule } from './games/prezidan.js';
import { satatModule } from './games/satat.js';
import { romiModule } from './games/romi.js';
import { fammePModule } from './games/famme-p.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameModule = GameModule<any, any, any, any>;

export class GameRegistry {
  private readonly modules = new Map<string, AnyGameModule>();

  register<State, Action, Config, ViewData>(
    module: GameModule<State, Action, Config, ViewData>,
  ): this {
    if (this.modules.has(module.id)) {
      throw new Error(`Game module "${module.id}" is already registered`);
    }
    this.modules.set(module.id, module);
    return this;
  }

  get<State = unknown, Action = unknown, Config = unknown, ViewData = unknown>(
    id: string,
  ): GameModule<State, Action, Config, ViewData> | undefined {
    return this.modules.get(id) as
      | GameModule<State, Action, Config, ViewData>
      | undefined;
  }

  has(id: string): boolean {
    return this.modules.has(id);
  }

  list(): AnyGameModule[] {
    return Array.from(this.modules.values());
  }
}

export function createGameRegistry(): GameRegistry {
  return new GameRegistry();
}

export const gameRegistry = createGameRegistry()
  .register(highCardModule)
  .register(blackjackModule)
  .register(goFishModule)
  .register(solitaireModule)
  .register(texasHoldemModule)
  .register(cheatModule)
  .register(dutchModule)
  .register(prezidanModule)
  .register(satatModule)
  .register(romiModule)
  .register(fammePModule);
