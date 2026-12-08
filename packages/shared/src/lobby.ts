import { z } from 'zod';
import { animationSpeedSchema } from './visual.js';
import { withFieldMeta, withSchemaMeta } from './zod-meta.js';

export const TIMER_MODES = ['off', '15s', '30s', '60s', 'custom'] as const;
export type TimerMode = (typeof TIMER_MODES)[number];

export const DECK_COUNT_MODES = ['auto', 'manual'] as const;
export type DeckCountMode = (typeof DECK_COUNT_MODES)[number];

export const HINT_POLICIES = ['off', 'basic', 'full'] as const;
export type HintPolicy = (typeof HINT_POLICIES)[number];

export const PRESENCE_STATUSES = ['online', 'in_game', 'offline'] as const;
export type PresenceStatus = (typeof PRESENCE_STATUSES)[number];

export const ROOM_STATUSES = ['waiting', 'started', 'ended'] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const LOBBY_GAME_IDS = [
  'high-card',
  'blackjack',
  'go-fish',
  'solitaire',
  'texas-holdem',
  'cheat',
  'dutch',
  'prezidan',
  'satat',
  'romi',
  'famme-p',
] as const;

export const lobbySettingsSchema = withSchemaMeta(
  z.object({
    gameId: withFieldMeta(z.enum(LOBBY_GAME_IDS).default('blackjack'), {
      labelKey: 'lobby.settings.gameId.label',
      optionLabelKeys: {
        'high-card': 'games.highCard.title',
        blackjack: 'games.blackjack.title',
        'go-fish': 'games.goFish.title',
        solitaire: 'games.solitaire.title',
        'texas-holdem': 'games.texasHoldem.title',
        cheat: 'games.cheat.title',
        dutch: 'games.dutch.title',
        prezidan: 'games.prezidan.title',
        satat: 'games.satat.title',
        romi: 'games.romi.title',
        'famme-p': 'games.fammeP.title',
      },
      order: 1,
    }),
    preset: withFieldMeta(z.string().default('default'), {
      labelKey: 'lobby.settings.preset.label',
      order: 2,
    }),
    maxPlayers: withFieldMeta(z.number().int().min(1).max(10).default(4), {
      labelKey: 'lobby.settings.maxPlayers.label',
      step: 1,
      order: 3,
    }),
    deckCountMode: withFieldMeta(z.enum(DECK_COUNT_MODES).default('auto'), {
      labelKey: 'lobby.settings.deckCountMode.label',
      optionLabelKeys: {
        auto: 'lobby.settings.deckCountMode.options.auto',
        manual: 'lobby.settings.deckCountMode.options.manual',
      },
      order: 4,
    }),
    manualDeckCount: withFieldMeta(z.number().int().min(1).max(8).default(1), {
      labelKey: 'lobby.settings.manualDeckCount.label',
      step: 1,
      order: 5,
    }),
    timerMode: withFieldMeta(z.enum(TIMER_MODES).default('30s'), {
      labelKey: 'lobby.settings.timerMode.label',
      optionLabelKeys: {
        off: 'lobby.settings.timerMode.options.off',
        '15s': 'lobby.settings.timerMode.options.15s',
        '30s': 'lobby.settings.timerMode.options.30s',
        '60s': 'lobby.settings.timerMode.options.60s',
        custom: 'lobby.settings.timerMode.options.custom',
      },
      order: 6,
    }),
    customTimerSeconds: withFieldMeta(z.number().int().min(5).max(300).default(45), {
      labelKey: 'lobby.settings.customTimerSeconds.label',
      step: 5,
      order: 7,
    }),
    hintsAllowed: withFieldMeta(z.enum(HINT_POLICIES).default('basic'), {
      labelKey: 'lobby.settings.hintsAllowed.label',
      optionLabelKeys: {
        off: 'sandbox.hintLevel.off',
        basic: 'sandbox.hintLevel.basic',
        full: 'sandbox.hintLevel.full',
      },
      order: 8,
    }),
    targetValue: withFieldMeta(z.number().int().min(1).max(500).default(10), {
      labelKey: 'lobby.settings.targetValue.label',
      step: 1,
      order: 9,
    }),
    randomizedSeating: withFieldMeta(z.boolean().default(false), {
      labelKey: 'lobby.settings.randomizedSeating.label',
      order: 10,
    }),
    defaultAnimationSpeed: withFieldMeta(animationSpeedSchema.default('normal'), {
      labelKey: 'visuals.animationSpeed.label',
      optionLabelKeys: {
        normal: 'visuals.animationSpeed.normal',
        fast: 'visuals.animationSpeed.fast',
        skip: 'visuals.animationSpeed.skip',
      },
      order: 11,
    }),
    isPublic: withFieldMeta(z.boolean().default(true), {
      labelKey: 'lobby.settings.isPublic.label',
      order: 12,
    }),
    allowSpectators: withFieldMeta(z.boolean().default(true), {
      labelKey: 'lobby.settings.allowSpectators.label',
      order: 13,
    }),
    ranked: withFieldMeta(z.boolean().default(false), {
      labelKey: 'lobby.settings.ranked.label',
      descriptionKey: 'solo.rankedDesc',
      order: 14,
    }),
    reconnectGraceSeconds: withFieldMeta(z.number().int().min(1).max(120).default(10), {
      labelKey: 'lobby.settings.reconnectGraceSeconds.label',
      step: 5,
      order: 15,
    }),
    allowFreeTextChat: withFieldMeta(z.boolean().default(true), {
      labelKey: 'lobby.settings.allowFreeTextChat.label',
      order: 16,
    }),
  }),
  {
    presets: [
      {
        id: 'casual',
        labelKey: 'lobby.presets.casual',
        values: {
          timerMode: '30s',
          hintsAllowed: 'basic',
          isPublic: true,
          allowSpectators: true,
          ranked: false,
        },
      },
      {
        id: 'competitive',
        labelKey: 'lobby.presets.competitive',
        values: {
          timerMode: '15s',
          hintsAllowed: 'off',
          ranked: true,
          preset: 'default',
        },
      },
      {
        id: 'fast',
        labelKey: 'lobby.presets.fast',
        values: {
          timerMode: '15s',
          defaultAnimationSpeed: 'fast',
        },
      },
    ],
  },
);

export type LobbySettings = z.infer<typeof lobbySettingsSchema>;
export const DEFAULT_LOBBY_SETTINGS: LobbySettings = lobbySettingsSchema.parse({});

export function enforceRankedLobbySettings(settings: LobbySettings): LobbySettings {
  if (!settings.ranked) {
    return settings;
  }
  return {
    ...settings,
    hintsAllowed: 'off',
    preset: 'default',
  };
}

export interface UserProfile {
  readonly id: string;
  readonly name: string;
  readonly avatar: string;
  readonly language: 'en' | 'fr' | 'mfe';
  readonly isGuest: boolean;
  readonly friendCode?: string;
  readonly selectedTitleId?: string | null;
  readonly email?: string | null;
  readonly preferredSettings: Record<string, unknown>;
}

export interface AuthSession {
  readonly token: string;
  readonly user: UserProfile;
}

export interface RoomSeat {
  readonly seatIndex: number;
  readonly userId: string | null;
  readonly name: string | null;
  readonly avatar: string | null;
  readonly isBot: boolean;
  readonly botDifficulty: 'easy' | 'medium' | 'hard' | null;
  readonly ready: boolean;
  readonly connected: boolean;
  readonly botControlled?: boolean;
  readonly timeoutCount?: number;
  readonly team?: 'A' | 'B' | null;
  readonly selectedTitleId?: string | null;
}

export interface SpectatorInfo {
  readonly userId: string;
  readonly name: string;
  readonly avatar: string;
}

export interface SeatSwapRequest {
  readonly requestId: string;
  readonly fromUserId: string;
  readonly fromSeatIndex: number;
  readonly toUserId: string;
  readonly toSeatIndex: number;
}

export interface RoomChatMessage {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly text: string;
  readonly timestamp: number;
}

export interface PublicRoomSummary {
  readonly roomId: string;
  readonly code: string;
  readonly gameId: string;
  readonly hostId: string;
  readonly hostName: string;
  readonly status: RoomStatus;
  readonly seatedCount: number;
  readonly maxPlayers: number;
  readonly spectatorCount: number;
  readonly allowSpectators: boolean;
  readonly ranked: boolean;
}

export interface RoomSnapshot {
  readonly roomId: string;
  readonly code: string;
  readonly hostId: string;
  readonly status: RoomStatus;
  readonly lobbySettings: LobbySettings;
  readonly gameConfig: Record<string, unknown>;
  readonly seats: readonly RoomSeat[];
  readonly spectators: readonly SpectatorInfo[];
  readonly pendingSwaps: readonly SeatSwapRequest[];
  readonly chat: readonly RoomChatMessage[];
}
