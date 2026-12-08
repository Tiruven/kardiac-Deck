import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CardPreferencesProvider } from '@card-game/ui-cards';
import { usePreferencesStore } from './store/preferences.js';
import { useAuthStore } from './store/auth.js';
import { LanguageSwitcher } from './components/LanguageSwitcher.js';
import { SandboxPage } from './pages/SandboxPage.js';
import { SoloHubPage } from './pages/SoloHubPage.js';
import { LobbyPage } from './pages/LobbyPage.js';
import { AuthPage } from './pages/AuthPage.js';

type AppTab = 'solo' | 'lobby' | 'profile' | 'sandbox';

function resolveInitialTab(): AppTab {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'sandbox') {
      return 'sandbox';
    }
    if (params.get('join')) {
      return 'lobby';
    }
  }
  return 'solo';
}

export function App() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<AppTab>(resolveInitialTab);
  const user = useAuthStore((s) => s.user);
  const theme = usePreferencesStore((s) => s.theme);
  const toggleTheme = usePreferencesStore((s) => s.toggleTheme);
  const animationSpeed = usePreferencesStore((s) => s.animationSpeed);
  const fourColorDeck = usePreferencesStore((s) => s.fourColorDeck);
  const largeCards = usePreferencesStore((s) => s.largeCards);
  const colorblindSuits = usePreferencesStore((s) => s.colorblindSuits);
  const reducedMotion = usePreferencesStore((s) => s.reducedMotion);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  return (
    <CardPreferencesProvider
      value={{
        animationSpeed,
        fourColorDeck,
        largeCards,
        colorblindSuits,
        reducedMotion,
      }}
    >
      <div className="safe-area-pad flex min-h-screen flex-col bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {tab !== 'sandbox' ? (
          <>
            <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
              <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col">
                  <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
                    {t('app.title')}
                  </h1>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t('app.subtitle')}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <nav className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                    {(['solo', 'lobby', 'profile', 'sandbox'] as AppTab[]).map((item) => {
                      const active = tab === item;
                      const label =
                        item === 'profile' && user
                          ? user.name
                          : t(`app.nav.${item}`);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setTab(item)}
                          className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            active
                              ? 'bg-sky-600 font-bold text-white'
                              : 'text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </nav>

                  <LanguageSwitcher />

                  <button
                    type="button"
                    onClick={() => toggleTheme()}
                    className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                  >
                    {theme === 'dark' ? t('app.theme.light') : t('app.theme.dark')}
                  </button>
                </div>
              </div>
            </header>

            {tab === 'solo' ? (
              <SoloHubPage />
            ) : tab === 'lobby' ? (
              <LobbyPage />
            ) : (
              <AuthPage />
            )}
          </>
        ) : (
          <SandboxPage />
        )}
      </div>
    </CardPreferencesProvider>
  );
}

export default App;
