import { create } from 'zustand';
import {
  createRng,
  highCardModule,
  type HighCardAction,
  type HighCardConfig,
  type HighCardState,
} from '@card-game/engine';
import { createHighCardBot } from '@card-game/bots';
import type { CardId, GameEvent, PlayerId, Rng } from '@card-game/shared';

const HUMAN_ID: PlayerId = 'human';

function buildPlayers(playerCount: number): PlayerId[] {
  const players: PlayerId[] = [HUMAN_ID];
  for (let i = 2; i <= playerCount; i += 1) {
    players.push(`bot-${i - 1}`);
  }
  return players;
}

function advanceBotsInPlayingPhase(
  initialState: HighCardState,
  rng: Rng,
  recordedActions: HighCardAction[],
  recordedEvents: GameEvent[],
): HighCardState {
  let state = initialState;
  const bot = createHighCardBot('medium');
  for (const player of state.players) {
    if (player === HUMAN_ID) {
      continue;
    }
    if (state.phase !== 'playing') {
      break;
    }
    const legal = highCardModule.legalActions(state, player);
    if (legal.length === 0) {
      continue;
    }
    const view = highCardModule.viewFor(state, player);
    const chosen = bot.chooseAction(view, legal, rng);
    recordedActions.push(chosen);
    const applied = highCardModule.apply(state, chosen, rng);
    state = applied.state;
    recordedEvents.push(...applied.events);
  }
  return state;
}

export interface SandboxState {
  readonly seed: string;
  readonly playerCount: number;
  readonly config: HighCardConfig;
  readonly state: HighCardState;
  readonly rng: Rng;
  readonly actionHistory: readonly HighCardAction[];
  readonly eventLog: readonly GameEvent[];
  readonly replayVerified: boolean;
  newMatch: (opts?: { seed?: string; playerCount?: number; config?: HighCardConfig }) => void;
  setConfig: (config: HighCardConfig) => void;
  setPlayerCount: (count: number) => void;
  setSeed: (seed: string) => void;
  playHumanCard: (cardId: CardId) => void;
  nextRound: () => void;
  replayFromSeed: () => void;
}

function createInitialMatch(seed: string, playerCount: number, config: HighCardConfig) {
  const players = buildPlayers(playerCount);
  const rng = createRng(seed);
  const state = highCardModule.init(players, config, rng);
  return {
    seed,
    playerCount,
    config,
    state,
    rng,
    actionHistory: [] as HighCardAction[],
    eventLog: [] as GameEvent[],
    replayVerified: false,
  };
}

const initialMatch = createInitialMatch('foundation-seed-1', 4, highCardModule.defaultConfig);

export const useSandboxStore = create<SandboxState>()((set, get) => ({
  ...initialMatch,

  newMatch: (opts) => {
    const current = get();
    const nextSeed = opts?.seed ?? current.seed;
    const nextCount = opts?.playerCount ?? current.playerCount;
    const nextConfig = opts?.config ?? current.config;
    set(createInitialMatch(nextSeed, nextCount, nextConfig));
  },

  setConfig: (config) => {
    const current = get();
    set(createInitialMatch(current.seed, current.playerCount, config));
  },

  setPlayerCount: (playerCount) => {
    const clamped = Math.max(
      highCardModule.minPlayers,
      Math.min(highCardModule.maxPlayers, playerCount),
    );
    const current = get();
    set(createInitialMatch(current.seed, clamped, current.config));
  },

  setSeed: (seed) => {
    const clean = seed.trim() || 'foundation-seed-1';
    const current = get();
    set(createInitialMatch(clean, current.playerCount, current.config));
  },

  playHumanCard: (cardId) => {
    const current = get();
    if (current.state.phase !== 'playing') {
      return;
    }
    const humanAction: HighCardAction = {
      type: 'play_card',
      player: HUMAN_ID,
      cardId,
    };
    const nextHistory = [...current.actionHistory, humanAction];
    const nextEvents = [...current.eventLog];

    const applied = highCardModule.apply(current.state, humanAction, current.rng);
    nextEvents.push(...applied.events);

    const afterBots = advanceBotsInPlayingPhase(
      applied.state,
      current.rng,
      nextHistory,
      nextEvents,
    );

    set({
      state: afterBots,
      actionHistory: nextHistory,
      eventLog: nextEvents,
      replayVerified: false,
    });
  },

  nextRound: () => {
    const current = get();
    if (current.state.phase !== 'round_over') {
      return;
    }
    const action: HighCardAction = { type: 'next_round', player: HUMAN_ID };
    const applied = highCardModule.apply(current.state, action, current.rng);
    set({
      state: applied.state,
      actionHistory: [...current.actionHistory, action],
      eventLog: [...current.eventLog, ...applied.events],
      replayVerified: false,
    });
  },

  replayFromSeed: () => {
    const current = get();
    const players = buildPlayers(current.playerCount);
    const replayRng = createRng(current.seed);
    let replayState = highCardModule.init(players, current.config, replayRng);
    const replayEvents: GameEvent[] = [];

    for (const action of current.actionHistory) {
      const applied = highCardModule.apply(replayState, action, replayRng);
      replayState = applied.state;
      replayEvents.push(...applied.events);
    }

    const matchesState = JSON.stringify(replayState) === JSON.stringify(current.state);
    const matchesEvents = JSON.stringify(replayEvents) === JSON.stringify(current.eventLog);

    set({
      state: replayState,
      rng: replayRng,
      eventLog: replayEvents,
      replayVerified: matchesState && matchesEvents,
    });
  },
}));
