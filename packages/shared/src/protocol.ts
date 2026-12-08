import type { GameEvent, PlayerId, PlayerView } from './events.js';

export const QUICK_PHRASES = [
  'good_luck',
  'nice_play',
  'thanks',
  'gg',
  'hurry_up',
  'oops',
] as const;
export type QuickPhraseId = (typeof QUICK_PHRASES)[number];

export const EMOTE_IDS = [
  'clap',
  'fire',
  'thinking',
  'laugh',
  'trophy',
  'wave',
] as const;
export type EmoteId = (typeof EMOTE_IDS)[number];

export const SATAT_SIGNALS = ['pile', 'grate', 'vire', 'lese'] as const;
export type SatatSignalId = (typeof SATAT_SIGNALS)[number];

export interface ServerSignalMessage {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly team: 'A' | 'B';
  readonly signal: SatatSignalId;
  readonly timestamp: number;
}

export interface SpectatorChatMessage {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly text: string;
  readonly timestamp: number;
}

export interface AchievementUnlockedMessage {
  readonly achievementId: string;
  readonly titleKey: string;
  readonly rewardTitleId: string | null;
}

export type ConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';

export const SPECTATOR_VIEWER_ID = '__spectator__';

export interface TurnTimerState {
  readonly activePlayerIds: readonly PlayerId[];
  readonly startedAt: number;
  readonly durationMs: number;
  readonly expiresAt: number;
}

export interface ClientActionMessage {
  readonly clientActionSeq: number;
  readonly action: unknown;
}

export interface ServerGameStateMessage {
  readonly matchId: string;
  readonly gameId: string;
  readonly round: number;
  readonly phase: string;
  readonly view: PlayerView;
  readonly legalActions: readonly unknown[];
  readonly timer: TurnTimerState | null;
  readonly hintUsed: boolean;
  readonly unrankedDueToHint: boolean;
  readonly botTakeoverUserIds: readonly PlayerId[];
  readonly disconnectedUserIds: readonly PlayerId[];
  readonly lastAckSeq?: number;
}

export interface ServerGameEventsMessage {
  readonly matchId: string;
  readonly events: readonly GameEvent[];
}

export interface ServerEmoteMessage {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly emoteId?: EmoteId;
  readonly phraseId?: QuickPhraseId;
  readonly timestamp: number;
}

export interface ServerHintResponseMessage {
  readonly allowed: boolean;
  readonly hint: unknown | null;
  readonly unrankedDueToHint: boolean;
}

export interface ServerRoomErrorMessage {
  readonly code: string;
  readonly message?: string;
  readonly clientActionSeq?: number;
}

export interface ReportPlayerPayload {
  readonly targetUserId: string;
  readonly reason: string;
}
