import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRng,
  solitaireModule,
  type SolitaireAction,
  type SolitaireConfig,
  type SolitaireState,
} from '@card-game/engine';
import { getSolitaireHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { SUITS, type Suit } from '@card-game/shared';
import { Card, DropZone, Pile } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { PracticeExplainBanner } from '../components/PracticeExplainBanner.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface SolitaireTableProps {
  readonly config: SolitaireConfig;
  readonly isRanked: boolean;
  readonly practiceMode: boolean;
  readonly onDisablePractice: () => void;
}

type SelectedSource =
  | { readonly kind: 'waste'; readonly cardId: string }
  | { readonly kind: 'tableau'; readonly col: number; readonly cardIndex: number; readonly cardId: string };

const HUMAN_ID = 'solo';

export function SolitaireTable({
  config,
  isRanked,
  practiceMode,
  onDisablePractice,
}: SolitaireTableProps) {
  const { t } = useTranslation();
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);
  const [matchNonce, setMatchNonce] = useState(1);
  const [selected, setSelected] = useState<SelectedSource | null>(null);
  const [practiceDismissedMove, setPracticeDismissedMove] = useState(-1);
  const recordedRef = useRef(false);

  const rng = useMemo(() => createRng(`sol-solo-${matchNonce}`), [matchNonce]);
  const [state, setState] = useState<SolitaireState>(() =>
    solitaireModule.init([HUMAN_ID], config, rng),
  );

  useEffect(() => {
    recordedRef.current = false;
    const nextRng = createRng(`sol-solo-${matchNonce}`);
    setState(solitaireModule.init([HUMAN_ID], config, nextRng));
    setSelected(null);
    setPracticeDismissedMove(-1);
  }, [config, matchNonce]);

  useEffect(() => {
    if ((state.phase === 'won' || state.phase === 'lost') && !recordedRef.current) {
      recordedRef.current = true;
      recordMatchResult('solitaire', state.phase === 'won' ? 'win' : 'loss', state.score);
    }
  }, [state.phase, state.score, recordMatchResult]);

  const view = solitaireModule.viewFor(state, HUMAN_ID);
  const legal = solitaireModule.legalActions(state, HUMAN_ID);
  const effectiveHint = resolveEffectiveHintLevel(hintLevel, isRanked);
  const hint = getSolitaireHint(view, legal, effectiveHint);
  const practiceHint =
    practiceMode && !isRanked ? getSolitaireHint(view, legal, 'full') : null;
  const highlightedIds = new Set(hint?.highlightCardIds ?? []);

  const runAction = (action: SolitaireAction) => {
    setState((prev) => solitaireModule.apply(prev, action, rng).state);
    setSelected(null);
    setPracticeDismissedMove(state.moves);
  };

  const resolveCardSource = (cardId: string): SelectedSource | null => {
    const wasteTop = view.data.waste[view.data.waste.length - 1];
    if (wasteTop && wasteTop.id === cardId) {
      return { kind: 'waste', cardId };
    }
    for (let col = 0; col < 7; col += 1) {
      const faceUp = view.data.tableau[col]!.faceUp;
      const idx = faceUp.findIndex((c) => c.id === cardId);
      if (idx >= 0) {
        return { kind: 'tableau', col, cardIndex: idx, cardId };
      }
    }
    return null;
  };

  const tryMoveToFoundation = (suit: Suit, source: SelectedSource | null) => {
    if (!source) return;
    if (source.kind === 'waste') {
      const action = legal.find((a) => a.type === 'waste_to_foundation' && a.suit === suit);
      if (action) runAction(action);
      return;
    }
    const action = legal.find(
      (a) =>
        a.type === 'tableau_to_foundation' &&
        a.fromCol === source.col &&
        a.suit === suit,
    );
    if (action) runAction(action);
  };

  const tryMoveToTableau = (toCol: number, source: SelectedSource | null) => {
    if (!source) return;
    if (source.kind === 'waste') {
      const action = legal.find((a) => a.type === 'waste_to_tableau' && a.toCol === toCol);
      if (action) runAction(action);
      return;
    }
    const action = legal.find(
      (a) =>
        a.type === 'tableau_to_tableau' &&
        a.fromCol === source.col &&
        a.cardIndex === source.cardIndex &&
        a.toCol === toCol,
    );
    if (action) runAction(action);
  };

  const wasteTop = view.data.waste[view.data.waste.length - 1] ?? null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 font-semibold">
          <span>{t('games.solitaire.scoreLabel', { score: view.data.score })}</span>
          <span>{t('games.solitaire.movesLabel', { moves: view.data.moves })}</span>
          <span className="text-slate-500 dark:text-slate-400">
            {t('games.solitaire.redealsLabel', { used: view.data.redealsUsed })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {view.data.canUndo ? (
            <button
              type="button"
              onClick={() => runAction({ type: 'undo', player: HUMAN_ID })}
              className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
            >
              {t('games.solitaire.actions.undo')}
            </button>
          ) : null}
          {view.data.canAutoComplete ? (
            <button
              type="button"
              onClick={() => runAction({ type: 'auto_complete', player: HUMAN_ID })}
              className="min-h-[34px] rounded-lg bg-emerald-700 px-3 py-1 font-bold text-white hover:bg-emerald-500"
            >
              {t('games.solitaire.actions.autoComplete')}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setMatchNonce((n) => n + 1)}
            className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
          >
            {t('games.solitaire.actions.newMatch')}
          </button>
        </div>
      </div>

      {practiceMode &&
      !isRanked &&
      legal.length > 0 &&
      practiceDismissedMove !== state.moves ? (
        <PracticeExplainBanner
          hint={practiceHint}
          onContinue={() => setPracticeDismissedMove(state.moves)}
          onDisable={onDisablePractice}
        />
      ) : null}

      <section className="flex flex-col gap-4 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-3 text-white shadow-inner sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Pile
              label={t('games.solitaire.stockLabel')}
              count={view.data.stockCount}
              faceDown
              emptyLabel={
                legal.some((a) => a.type === 'redeal')
                  ? t('games.solitaire.actions.redeal')
                  : t('sandbox.emptyPile')
              }
              onClick={() => {
                const draw = legal.find((a) => a.type === 'draw');
                if (draw) {
                  runAction(draw);
                  return;
                }
                const redeal = legal.find((a) => a.type === 'redeal');
                if (redeal) runAction(redeal);
              }}
            />
            <div className="flex flex-col items-center gap-1.5">
              {wasteTop ? (
                <Card
                  card={wasteTop}
                  selected={selected?.cardId === wasteTop.id}
                  highlighted={highlightedIds.has(wasteTop.id)}
                  draggableCardId={wasteTop.id}
                  jokerLabel={t('cards.joker')}
                  ariaLabel={formatCardAriaLabel(wasteTop, t)}
                  onClick={() =>
                    setSelected((prev) =>
                      prev?.cardId === wasteTop.id
                        ? null
                        : { kind: 'waste', cardId: wasteTop.id },
                    )
                  }
                />
              ) : (
                <div className="flex h-[6.5rem] w-[4.5rem] items-center justify-center rounded-xl border-2 border-dashed border-white/30 bg-black/15 text-xs text-white/60 sm:h-28 sm:w-20">
                  {t('sandbox.emptyPile')}
                </div>
              )}
              <span className="text-xs font-medium text-white/90">
                {t('games.solitaire.wasteLabel')} ({view.data.waste.length})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {SUITS.map((suit) => {
              const pile = view.data.foundations[suit];
              const top = pile[pile.length - 1] ?? null;
              const isValidTarget = Boolean(
                selected &&
                  ((selected.kind === 'waste' &&
                    legal.some((a) => a.type === 'waste_to_foundation' && a.suit === suit)) ||
                    (selected.kind === 'tableau' &&
                      legal.some(
                        (a) =>
                          a.type === 'tableau_to_foundation' &&
                          a.fromCol === selected.col &&
                          a.suit === suit,
                      ))),
              );
              return (
                <DropZone
                  key={suit}
                  label={t(`cards.suits.${suit}`)}
                  isValidTarget={isValidTarget}
                  onClick={() => tryMoveToFoundation(suit, selected)}
                  onDropCard={(id) => tryMoveToFoundation(suit, resolveCardSource(id))}
                  className="flex flex-col items-center p-1"
                >
                  <Pile
                    label={t(`cards.suits.${suit}`)}
                    count={pile.length}
                    topCard={top}
                    emptyLabel="A"
                    jokerLabel={t('cards.joker')}
                    getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
                  />
                </DropZone>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {view.data.tableau.map((col, colIdx) => {
            const isValidTarget = Boolean(
              selected &&
                ((selected.kind === 'waste' &&
                  legal.some((a) => a.type === 'waste_to_tableau' && a.toCol === colIdx)) ||
                  (selected.kind === 'tableau' &&
                    legal.some(
                      (a) =>
                        a.type === 'tableau_to_tableau' &&
                        a.fromCol === selected.col &&
                        a.cardIndex === selected.cardIndex &&
                        a.toCol === colIdx,
                    ))),
            );
            return (
              <DropZone
                key={colIdx}
                label={t('games.solitaire.tableauLabel', { col: colIdx + 1 })}
                isValidTarget={isValidTarget}
                onClick={
                  isValidTarget ? () => tryMoveToTableau(colIdx, selected) : undefined
                }
                onDropCard={(id) => tryMoveToTableau(colIdx, resolveCardSource(id))}
                className="flex min-h-[140px] flex-col items-center gap-1 p-1"
              >
                {col.faceDown.map((hidden) => (
                  <Card
                    key={hidden.id}
                    card={hidden}
                    compact
                    faceDown
                    ariaLabel={t('cards.hidden')}
                  />
                ))}
                {col.faceUp.map((card, cardIdx) => (
                  <Card
                    key={card.id}
                    card={card}
                    compact
                    selected={selected?.cardId === card.id}
                    highlighted={highlightedIds.has(card.id)}
                    draggableCardId={card.id}
                    jokerLabel={t('cards.joker')}
                    ariaLabel={formatCardAriaLabel(card, t)}
                    onClick={() => {
                      if (selected && isValidTarget && selected.cardId !== card.id) {
                        tryMoveToTableau(colIdx, selected);
                        return;
                      }
                      setSelected((prev) =>
                        prev?.cardId === card.id
                          ? null
                          : {
                              kind: 'tableau',
                              col: colIdx,
                              cardIndex: cardIdx,
                              cardId: card.id,
                            },
                      );
                    }}
                  />
                ))}
              </DropZone>
            );
          })}
        </div>
      </section>

      {state.phase === 'won' ? (
        <div className="rounded-2xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100">
          {t('games.solitaire.wonMessage', { moves: view.data.moves, score: view.data.score })}
        </div>
      ) : null}

      <HintBar hint={hint} isRanked={isRanked} />
    </div>
  );
}
