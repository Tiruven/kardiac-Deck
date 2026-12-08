import { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  blackjackModule,
  cheatModule,
  dutchModule,
  fammePModule,
  goFishModule,
  prezidanModule,
  romiModule,
  satatModule,
  solitaireModule,
  texasHoldemModule,
  type BlackjackConfig,
  type CheatConfig,
  type DutchConfig,
  type FammePConfig,
  type GoFishConfig,
  type HoldemConfig,
  type PrezidanConfig,
  type RomiConfig,
  type SatatConfig,
  type SolitaireConfig,
} from '@card-game/engine';
import type { BotDifficulty } from '@card-game/bots';
import { SettingsForm } from '../components/SettingsForm.js';
import { VisualControls } from '../components/VisualControls.js';
import { FirstTimePopup } from '../components/FirstTimePopup.js';
import { HowToPlayOverlay, type TutorialGameId } from '../components/HowToPlayOverlay.js';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';

const BlackjackTable = lazy(() =>
  import('../games/BlackjackTable.js').then((m) => ({ default: m.BlackjackTable })),
);
const GoFishTable = lazy(() =>
  import('../games/GoFishTable.js').then((m) => ({ default: m.GoFishTable })),
);
const SolitaireTable = lazy(() =>
  import('../games/SolitaireTable.js').then((m) => ({ default: m.SolitaireTable })),
);
const TexasHoldemTable = lazy(() =>
  import('../games/TexasHoldemTable.js').then((m) => ({ default: m.TexasHoldemTable })),
);
const CheatTable = lazy(() =>
  import('../games/CheatTable.js').then((m) => ({ default: m.CheatTable })),
);
const DutchTable = lazy(() =>
  import('../games/DutchTable.js').then((m) => ({ default: m.DutchTable })),
);
const PrezidanTable = lazy(() =>
  import('../games/PrezidanTable.js').then((m) => ({ default: m.PrezidanTable })),
);
const SatatTable = lazy(() =>
  import('../games/SatatTable.js').then((m) => ({ default: m.SatatTable })),
);
const RomiTable = lazy(() =>
  import('../games/RomiTable.js').then((m) => ({ default: m.RomiTable })),
);
const FammePTable = lazy(() =>
  import('../games/FammePTable.js').then((m) => ({ default: m.FammePTable })),
);

type SoloGameId =
  | TutorialGameId
  | 'texas-holdem'
  | 'cheat'
  | 'dutch'
  | 'prezidan'
  | 'romi'
  | 'famme-p';

function isTutorialGame(id: SoloGameId): id is TutorialGameId {
  return id === 'blackjack' || id === 'go-fish' || id === 'solitaire' || id === 'satat';
}

interface GameCatalogItem {
  readonly id: SoloGameId;
  readonly titleKey: string;
  readonly taglineKey: string;
  readonly minSeats: number;
  readonly maxSeats: number;
  readonly defaultSeats: number;
}

const SOLO_GAMES: readonly GameCatalogItem[] = [
  {
    id: 'blackjack',
    titleKey: 'games.blackjack.title',
    taglineKey: 'games.blackjack.tagline',
    minSeats: 1,
    maxSeats: 7,
    defaultSeats: 3,
  },
  {
    id: 'go-fish',
    titleKey: 'games.goFish.title',
    taglineKey: 'games.goFish.tagline',
    minSeats: 2,
    maxSeats: 6,
    defaultSeats: 4,
  },
  {
    id: 'solitaire',
    titleKey: 'games.solitaire.title',
    taglineKey: 'games.solitaire.tagline',
    minSeats: 1,
    maxSeats: 1,
    defaultSeats: 1,
  },
  {
    id: 'texas-holdem',
    titleKey: 'games.texasHoldem.title',
    taglineKey: 'games.texasHoldem.tagline',
    minSeats: 2,
    maxSeats: 9,
    defaultSeats: 4,
  },
  {
    id: 'cheat',
    titleKey: 'games.cheat.title',
    taglineKey: 'games.cheat.tagline',
    minSeats: 2,
    maxSeats: 6,
    defaultSeats: 4,
  },
  {
    id: 'dutch',
    titleKey: 'games.dutch.title',
    taglineKey: 'games.dutch.tagline',
    minSeats: 2,
    maxSeats: 6,
    defaultSeats: 4,
  },
  {
    id: 'prezidan',
    titleKey: 'games.prezidan.title',
    taglineKey: 'games.prezidan.tagline',
    minSeats: 3,
    maxSeats: 6,
    defaultSeats: 4,
  },
  {
    id: 'satat',
    titleKey: 'games.satat.title',
    taglineKey: 'games.satat.tagline',
    minSeats: 4,
    maxSeats: 4,
    defaultSeats: 4,
  },
  {
    id: 'romi',
    titleKey: 'games.romi.title',
    taglineKey: 'games.romi.tagline',
    minSeats: 2,
    maxSeats: 6,
    defaultSeats: 3,
  },
  {
    id: 'famme-p',
    titleKey: 'games.fammeP.title',
    taglineKey: 'games.fammeP.tagline',
    minSeats: 2,
    maxSeats: 8,
    defaultSeats: 4,
  },
];

export function SoloHubPage() {
  const { t } = useTranslation();
  const prefs = usePreferencesStore();
  const statsByGame = useStatsStore((s) => s.statsByGame);

  const [selectedGame, setSelectedGame] = useState<SoloGameId | null>(null);
  const [inMatch, setInMatch] = useState(false);
  const [practiceMode, setPracticeMode] = useState(false);
  const [isRanked, setIsRanked] = useState(false);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [seatCount, setSeatCount] = useState(3);
  const [tutorialOpenFor, setTutorialOpenFor] = useState<TutorialGameId | null>(null);
  const [firstTimeOpenFor, setFirstTimeOpenFor] = useState<TutorialGameId | null>(null);

  const [bjConfig, setBjConfig] = useState<BlackjackConfig>(
    () =>
      (prefs.savedGameConfigs['blackjack'] as BlackjackConfig | undefined) ??
      blackjackModule.defaultConfig,
  );
  const [gfConfig, setGfConfig] = useState<GoFishConfig>(
    () =>
      (prefs.savedGameConfigs['go-fish'] as GoFishConfig | undefined) ??
      goFishModule.defaultConfig,
  );
  const [solConfig, setSolConfig] = useState<SolitaireConfig>(
    () =>
      (prefs.savedGameConfigs['solitaire'] as SolitaireConfig | undefined) ??
      solitaireModule.defaultConfig,
  );
  const [holdemConfig, setHoldemConfig] = useState<HoldemConfig>(
    () =>
      (prefs.savedGameConfigs['texas-holdem'] as HoldemConfig | undefined) ??
      texasHoldemModule.defaultConfig,
  );
  const [cheatConfig, setCheatConfig] = useState<CheatConfig>(
    () =>
      (prefs.savedGameConfigs['cheat'] as CheatConfig | undefined) ??
      cheatModule.defaultConfig,
  );
  const [dutchConfig, setDutchConfig] = useState<DutchConfig>(
    () =>
      (prefs.savedGameConfigs['dutch'] as DutchConfig | undefined) ??
      dutchModule.defaultConfig,
  );
  const [prezConfig, setPrezConfig] = useState<PrezidanConfig>(
    () =>
      (prefs.savedGameConfigs['prezidan'] as PrezidanConfig | undefined) ??
      prezidanModule.defaultConfig,
  );
  const [satatConfig, setSatatConfig] = useState<SatatConfig>(
    () =>
      (prefs.savedGameConfigs['satat'] as SatatConfig | undefined) ??
      satatModule.defaultConfig,
  );
  const [romiConfig, setRomiConfig] = useState<RomiConfig>(
    () =>
      (prefs.savedGameConfigs['romi'] as RomiConfig | undefined) ??
      romiModule.defaultConfig,
  );
  const [fammePConfig, setFammePConfig] = useState<FammePConfig>(
    () =>
      (prefs.savedGameConfigs['famme-p'] as FammePConfig | undefined) ??
      fammePModule.defaultConfig,
  );

  const openGameSetup = (game: GameCatalogItem) => {
    setSelectedGame(game.id);
    setSeatCount(game.defaultSeats);
    setInMatch(false);
    if (isTutorialGame(game.id) && !prefs.seenTutorials[game.id]) {
      setFirstTimeOpenFor(game.id);
    }
  };

  const launchMatch = (practice: boolean) => {
    if (selectedGame) {
      prefs.markTutorialSeen(selectedGame);
    }
    setFirstTimeOpenFor(null);
    setPracticeMode(practice && !isRanked);
    setInMatch(true);
  };

  const activeCatalog = SOLO_GAMES.find((g) => g.id === selectedGame) ?? null;

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 p-3 sm:p-5">
      {!selectedGame ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
              {t('solo.pickerTitle')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('solo.pickerSubtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {SOLO_GAMES.map((game) => {
              const stats = statsByGame[game.id];
              return (
                <article
                  key={game.id}
                  className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-col gap-2">
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                      {t(game.titleKey)}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {t(game.taglineKey)}
                    </p>
                  </div>

                  {stats ? (
                    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-2.5 text-center text-xs dark:bg-slate-800">
                      <div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {t('solo.stats.games')}
                        </div>
                        <div className="font-bold">{stats.games}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {t('solo.stats.wins')}
                        </div>
                        <div className="font-bold">{stats.wins}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {t('solo.stats.streak')}
                        </div>
                        <div className="font-bold">{stats.bestStreak}</div>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openGameSetup(game)}
                      className="min-h-[44px] flex-1 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500"
                    >
                      {t('solo.playButton')}
                    </button>
                    {isTutorialGame(game.id) ? (
                      <button
                        type="button"
                        onClick={() => setTutorialOpenFor(game.id as TutorialGameId)}
                        className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                      >
                        {t('solo.howToPlay')}
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : !inMatch && activeCatalog ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedGame(null)}
                className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
              >
                {t('solo.backToPicker')}
              </button>
              {isTutorialGame(activeCatalog.id) ? (
                <button
                  type="button"
                  onClick={() => setTutorialOpenFor(activeCatalog.id as TutorialGameId)}
                  className="min-h-[38px] rounded-xl border border-sky-400 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200"
                >
                  {t('solo.howToPlay')}
                </button>
              ) : null}
            </div>

            <section className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-lg font-extrabold">{t(activeCatalog.titleKey)}</h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeCatalog.maxSeats > 1 ? (
                  <div className="flex flex-col gap-1">
                    <label htmlFor="solo-seat-count" className="text-sm font-medium">
                      {t('solo.seatCountLabel')}
                    </label>
                    <select
                      id="solo-seat-count"
                      value={seatCount}
                      onChange={(e) => setSeatCount(Number(e.target.value))}
                      className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                    >
                      {Array.from(
                        { length: activeCatalog.maxSeats - activeCatalog.minSeats + 1 },
                        (_, idx) => activeCatalog.minSeats + idx,
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {activeCatalog.id !== 'solitaire' ? (
                  <div className="flex flex-col gap-1">
                    <label htmlFor="solo-bot-difficulty" className="text-sm font-medium">
                      {t('solo.botDifficultyLabel')}
                    </label>
                    <select
                      id="solo-bot-difficulty"
                      value={botDifficulty}
                      onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)}
                      className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                    >
                      {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((d) => (
                        <option key={d} value={d}>
                          {t(`solo.difficulty.${d}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>

              <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex flex-col">
                  <label htmlFor="solo-ranked-toggle" className="cursor-pointer text-sm font-medium">
                    {t('solo.rankedLabel')}
                  </label>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t('solo.rankedDesc')}
                  </span>
                </div>
                <input
                  id="solo-ranked-toggle"
                  type="checkbox"
                  checked={isRanked}
                  onChange={(e) => setIsRanked(e.target.checked)}
                  className="h-5 w-5 cursor-pointer accent-sky-600"
                />
              </div>

              {activeCatalog.id === 'blackjack' ? (
                <SettingsForm
                  schema={blackjackModule.configSchema}
                  value={bjConfig}
                  onChange={(next) => {
                    setBjConfig(next);
                    prefs.saveGameConfig('blackjack', next);
                  }}
                />
              ) : activeCatalog.id === 'go-fish' ? (
                <SettingsForm
                  schema={goFishModule.configSchema}
                  value={gfConfig}
                  onChange={(next) => {
                    setGfConfig(next);
                    prefs.saveGameConfig('go-fish', next);
                  }}
                />
              ) : activeCatalog.id === 'solitaire' ? (
                <SettingsForm
                  schema={solitaireModule.configSchema}
                  value={solConfig}
                  onChange={(next) => {
                    setSolConfig(next);
                    prefs.saveGameConfig('solitaire', next);
                  }}
                />
              ) : activeCatalog.id === 'texas-holdem' ? (
                <SettingsForm
                  schema={texasHoldemModule.configSchema}
                  value={holdemConfig}
                  onChange={(next) => {
                    setHoldemConfig(next);
                    prefs.saveGameConfig('texas-holdem', next);
                  }}
                />
              ) : activeCatalog.id === 'cheat' ? (
                <SettingsForm
                  schema={cheatModule.configSchema}
                  value={cheatConfig}
                  onChange={(next) => {
                    setCheatConfig(next);
                    prefs.saveGameConfig('cheat', next);
                  }}
                />
              ) : activeCatalog.id === 'dutch' ? (
                <SettingsForm
                  schema={dutchModule.configSchema}
                  value={dutchConfig}
                  onChange={(next) => {
                    setDutchConfig(next);
                    prefs.saveGameConfig('dutch', next);
                  }}
                />
              ) : activeCatalog.id === 'prezidan' ? (
                <SettingsForm
                  schema={prezidanModule.configSchema}
                  value={prezConfig}
                  onChange={(next) => {
                    setPrezConfig(next);
                    prefs.saveGameConfig('prezidan', next);
                  }}
                />
              ) : activeCatalog.id === 'satat' ? (
                <SettingsForm
                  schema={satatModule.configSchema}
                  value={satatConfig}
                  onChange={(next) => {
                    setSatatConfig(next);
                    prefs.saveGameConfig('satat', next);
                  }}
                />
              ) : activeCatalog.id === 'romi' ? (
                <SettingsForm
                  schema={romiModule.configSchema}
                  value={romiConfig}
                  onChange={(next) => {
                    setRomiConfig(next);
                    prefs.saveGameConfig('romi', next);
                  }}
                />
              ) : (
                <SettingsForm
                  schema={fammePModule.configSchema}
                  value={fammePConfig}
                  onChange={(next) => {
                    setFammePConfig(next);
                    prefs.saveGameConfig('famme-p', next);
                  }}
                />
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => launchMatch(false)}
                  className="min-h-[44px] flex-1 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-500"
                >
                  {t('solo.startMatch')}
                </button>
                {!isRanked ? (
                  <button
                    type="button"
                    onClick={() => launchMatch(true)}
                    className="min-h-[44px] rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
                  >
                    {t('solo.startPractice')}
                  </button>
                ) : null}
              </div>
            </section>
          </div>

          <aside className="lg:col-span-4">
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-sm font-bold">{t('visuals.title')}</h3>
              <VisualControls />
            </section>
          </aside>
        </div>
      ) : activeCatalog ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInMatch(false)}
                className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-3 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
              >
                {t('solo.backToPicker')}
              </button>
              <h2 className="text-base font-extrabold">{t(activeCatalog.titleKey)}</h2>
            </div>

            {isTutorialGame(activeCatalog.id) ? (
              <button
                type="button"
                onClick={() => setTutorialOpenFor(activeCatalog.id as TutorialGameId)}
                className="min-h-[36px] rounded-xl border border-sky-400 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200"
              >
                {t('solo.howToPlay')}
              </button>
            ) : null}
          </div>

          <Suspense
            fallback={
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm dark:border-slate-800 dark:bg-slate-900">
                {t('solo.loading')}
              </div>
            }
          >
            {activeCatalog.id === 'blackjack' ? (
              <BlackjackTable
                config={bjConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
                practiceMode={practiceMode}
                onDisablePractice={() => setPracticeMode(false)}
              />
            ) : activeCatalog.id === 'go-fish' ? (
              <GoFishTable
                config={gfConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
                practiceMode={practiceMode}
                onDisablePractice={() => setPracticeMode(false)}
              />
            ) : activeCatalog.id === 'solitaire' ? (
              <SolitaireTable
                config={solConfig}
                isRanked={isRanked}
                practiceMode={practiceMode}
                onDisablePractice={() => setPracticeMode(false)}
              />
            ) : activeCatalog.id === 'texas-holdem' ? (
              <TexasHoldemTable
                config={holdemConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
              />
            ) : activeCatalog.id === 'cheat' ? (
              <CheatTable
                config={cheatConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
              />
            ) : activeCatalog.id === 'dutch' ? (
              <DutchTable
                config={dutchConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
              />
            ) : activeCatalog.id === 'prezidan' ? (
              <PrezidanTable
                config={prezConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
              />
            ) : activeCatalog.id === 'satat' ? (
              <SatatTable
                config={satatConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
                practiceMode={practiceMode}
                onDisablePractice={() => setPracticeMode(false)}
              />
            ) : activeCatalog.id === 'romi' ? (
              <RomiTable
                config={romiConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
              />
            ) : (
              <FammePTable
                config={fammePConfig}
                seatCount={seatCount}
                botDifficulty={botDifficulty}
                isRanked={isRanked}
              />
            )}
          </Suspense>
        </div>
      ) : null}

      {firstTimeOpenFor ? (
        <FirstTimePopup
          gameTitle={t(
            SOLO_GAMES.find((g) => g.id === firstTimeOpenFor)?.titleKey ?? 'games.blackjack.title',
          )}
          onHowToPlay={() => {
            const g = firstTimeOpenFor;
            prefs.markTutorialSeen(g);
            setFirstTimeOpenFor(null);
            setTutorialOpenFor(g);
          }}
          onPractice={() => launchMatch(true)}
          onPlayNow={() => {
            prefs.markTutorialSeen(firstTimeOpenFor);
            setFirstTimeOpenFor(null);
          }}
        />
      ) : null}

      {tutorialOpenFor ? (
        <HowToPlayOverlay
          gameId={tutorialOpenFor}
          onClose={() => {
            prefs.markTutorialSeen(tutorialOpenFor);
            setTutorialOpenFor(null);
          }}
        />
      ) : null}
    </div>
  );
}
