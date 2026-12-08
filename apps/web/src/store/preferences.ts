import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DEFAULT_CARD_VISUAL_SETTINGS,
  type AnimationSpeed,
  type CardVisualSettings,
} from '@card-game/shared';
import type { HintLevel } from '@card-game/hints';
import type { HandLayout } from '@card-game/ui-cards';

export type ThemeMode = 'dark' | 'light';
export type SupportedLanguage = 'en' | 'fr' | 'mfe';

export interface PreferencesState extends CardVisualSettings {
  readonly theme: ThemeMode;
  readonly language: SupportedLanguage;
  readonly handLayout: HandLayout;
  readonly hintLevel: HintLevel;
  readonly seenTutorials: Readonly<Record<string, boolean>>;
  readonly savedGameConfigs: Readonly<Record<string, Record<string, unknown>>>;
  readonly soundEnabled: boolean;
  readonly volume: number;
  readonly hapticsEnabled: boolean;
  readonly analyticsOptOut: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setLanguage: (language: SupportedLanguage) => void;
  setAnimationSpeed: (speed: AnimationSpeed) => void;
  setFourColorDeck: (enabled: boolean) => void;
  setLargeCards: (enabled: boolean) => void;
  setColorblindSuits: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setAnalyticsOptOut: (optOut: boolean) => void;
  setHandLayout: (layout: HandLayout) => void;
  setHintLevel: (level: HintLevel) => void;
  markTutorialSeen: (gameId: string) => void;
  saveGameConfig: (gameId: string, config: Record<string, unknown>) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      ...DEFAULT_CARD_VISUAL_SETTINGS,
      theme: 'dark',
      language: 'en',
      handLayout: 'fan',
      hintLevel: 'basic',
      soundEnabled: true,
      volume: 0.6,
      hapticsEnabled: true,
      analyticsOptOut: false,
      seenTutorials: {},
      savedGameConfigs: {},
      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      setLanguage: (language) => set({ language }),
      setAnimationSpeed: (animationSpeed) => set({ animationSpeed }),
      setFourColorDeck: (fourColorDeck) => set({ fourColorDeck }),
      setLargeCards: (largeCards) => set({ largeCards }),
      setColorblindSuits: (colorblindSuits) => set({ colorblindSuits }),
      setReducedMotion: (reducedMotion) => set({ reducedMotion }),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setVolume: (volume) => set({ volume }),
      setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
      setAnalyticsOptOut: (analyticsOptOut) => set({ analyticsOptOut }),
      setHandLayout: (handLayout) => set({ handLayout }),
      setHintLevel: (hintLevel) => set({ hintLevel }),
      markTutorialSeen: (gameId) =>
        set((state) => ({
          seenTutorials: { ...state.seenTutorials, [gameId]: true },
        })),
      saveGameConfig: (gameId, config) =>
        set((state) => ({
          savedGameConfigs: { ...state.savedGameConfigs, [gameId]: config },
        })),
    }),
    {
      name: 'card-game-preferences-v1',
    },
  ),
);
