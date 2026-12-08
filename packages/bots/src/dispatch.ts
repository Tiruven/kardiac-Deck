import type {
  BlackjackAction,
  BlackjackView,
  CheatAction,
  CheatView,
  DutchAction,
  DutchView,
  GoFishAction,
  GoFishView,
  HighCardAction,
  HighCardView,
  HoldemAction,
  HoldemView,
  PrezidanAction,
  PrezidanView,
  SolitaireAction,
  SolitaireView,
} from '@card-game/engine';
import type { PlayerView, Rng } from '@card-game/shared';
import type { BotDifficulty } from './types.js';
import { createHighCardBot } from './high-card-bot.js';
import { createBlackjackBot } from './blackjack-bot.js';
import { createGoFishBot } from './go-fish-bot.js';
import { createSolitaireBot } from './solitaire-bot.js';
import { createHoldemBot } from './holdem-bot.js';
import { createCheatBot } from './cheat-bot.js';
import { createDutchBot } from './dutch-bot.js';
import { createPrezidanBot } from './prezidan-bot.js';

export function chooseBotActionForGame(
  gameId: string,
  difficulty: BotDifficulty,
  view: PlayerView,
  legalActions: readonly unknown[],
  rng: Rng,
): unknown {
  if (legalActions.length === 0) {
    throw new Error(`No legal actions available for bot in ${gameId}`);
  }
  switch (gameId) {
    case 'blackjack':
      return createBlackjackBot(difficulty).chooseAction(
        view as BlackjackView,
        legalActions as readonly BlackjackAction[],
        rng,
      );
    case 'go-fish':
      return createGoFishBot(difficulty).chooseAction(
        view as GoFishView,
        legalActions as readonly GoFishAction[],
        rng,
      );
    case 'solitaire':
      return createSolitaireBot(difficulty).chooseAction(
        view as SolitaireView,
        legalActions as readonly SolitaireAction[],
        rng,
      );
    case 'high-card':
      return createHighCardBot(difficulty).chooseAction(
        view as HighCardView,
        legalActions as readonly HighCardAction[],
        rng,
      );
    case 'texas-holdem':
      return createHoldemBot(difficulty).chooseAction(
        view as HoldemView,
        legalActions as readonly HoldemAction[],
        rng,
      );
    case 'cheat':
      return createCheatBot(difficulty).chooseAction(
        view as CheatView,
        legalActions as readonly CheatAction[],
        rng,
      );
    case 'dutch':
      return createDutchBot(difficulty).chooseAction(
        view as DutchView,
        legalActions as readonly DutchAction[],
        rng,
      );
    case 'prezidan':
      return createPrezidanBot(difficulty).chooseAction(
        view as PrezidanView,
        legalActions as readonly PrezidanAction[],
        rng,
      );
    default:
      return legalActions[rng.nextInt(legalActions.length)]!;
  }
}
