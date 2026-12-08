import type { SolitaireAction, SolitaireView } from '@card-game/engine';
import type { CardId } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';

export function getSolitaireHint(
  view: SolitaireView,
  legalActions: readonly SolitaireAction[],
  level: HintLevel,
): Hint<SolitaireAction> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }

  const autoComplete = legalActions.find((a) => a.type === 'auto_complete');
  if (autoComplete) {
    return {
      recommendedAction: autoComplete,
      reasonKey: 'games.solitaire.hints.autoComplete',
    };
  }

  const tabToFound = legalActions.find((a) => a.type === 'tableau_to_foundation');
  if (tabToFound && tabToFound.type === 'tableau_to_foundation') {
    const col = view.data.tableau[tabToFound.fromCol];
    const topCard = col?.faceUp[col.faceUp.length - 1];
    return {
      recommendedAction: tabToFound,
      reasonKey: 'games.solitaire.hints.toFoundation',
      highlightCardIds: topCard ? [topCard.id] : undefined,
    };
  }

  const wasteToFound = legalActions.find((a) => a.type === 'waste_to_foundation');
  if (wasteToFound) {
    const topWaste = view.data.waste[view.data.waste.length - 1];
    return {
      recommendedAction: wasteToFound,
      reasonKey: 'games.solitaire.hints.toFoundation',
      highlightCardIds: topWaste ? [topWaste.id] : undefined,
    };
  }

  // Prefer tableau-to-tableau moves that reveal a face-down card or move a whole column
  const constructiveTabMoves = legalActions.filter(
    (a): a is Extract<SolitaireAction, { type: 'tableau_to_tableau' }> => {
      if (a.type !== 'tableau_to_tableau') {
        return false;
      }
      const fromCol = view.data.tableau[a.fromCol]!;
      const toCol = view.data.tableau[a.toCol]!;
      const moving = fromCol.faceUp[a.cardIndex];
      // Avoid moving a King from an empty-underneath column to another empty column
      if (
        moving?.rank === 'K' &&
        a.cardIndex === 0 &&
        fromCol.faceDownCount === 0 &&
        toCol.faceUp.length === 0
      ) {
        return false;
      }
      // Only move whole face-up stack (cardIndex === 0) to make progress
      return a.cardIndex === 0;
    },
  );

  const revealMove = constructiveTabMoves.find(
    (a) => view.data.tableau[a.fromCol]!.faceDownCount > 0,
  );
  const chosenTabMove = revealMove ?? constructiveTabMoves[0];
  if (chosenTabMove) {
    const col = view.data.tableau[chosenTabMove.fromCol]!;
    const ids: CardId[] = col.faceUp
      .slice(chosenTabMove.cardIndex)
      .map((c) => c.id);
    return {
      recommendedAction: chosenTabMove,
      reasonKey: revealMove
        ? 'games.solitaire.hints.revealTableau'
        : 'games.solitaire.hints.moveTableau',
      highlightCardIds: ids,
    };
  }

  const wasteToTab = legalActions.find((a) => a.type === 'waste_to_tableau');
  if (wasteToTab) {
    const topWaste = view.data.waste[view.data.waste.length - 1];
    return {
      recommendedAction: wasteToTab,
      reasonKey: 'games.solitaire.hints.wasteToTableau',
      highlightCardIds: topWaste ? [topWaste.id] : undefined,
    };
  }

  const draw = legalActions.find((a) => a.type === 'draw');
  if (draw) {
    return {
      recommendedAction: draw,
      reasonKey: 'games.solitaire.hints.draw',
    };
  }

  const redeal = legalActions.find((a) => a.type === 'redeal');
  if (redeal) {
    return {
      recommendedAction: redeal,
      reasonKey: 'games.solitaire.hints.redeal',
    };
  }

  const resign = legalActions.find((a) => a.type === 'resign') ?? legalActions[0]!;
  return {
    recommendedAction: resign,
    reasonKey: 'games.solitaire.hints.noMoves',
  };
}
