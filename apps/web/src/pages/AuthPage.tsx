import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/auth.js';
import { usePreferencesStore } from '../store/preferences.js';

const AVATARS = ['spade', 'heart', 'diamond', 'club', 'crown'] as const;

export interface AuthPageProps {
  readonly onAuthenticated?: () => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const { t } = useTranslation();
  const auth = useAuthStore();
  const language = usePreferencesStore((s) => s.language);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [guestName, setGuestName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [googleEmail, setGoogleEmail] = useState('google.player@example.com');

  const [profileName, setProfileName] = useState(auth.user?.name ?? '');
  const [profileAvatar, setProfileAvatar] = useState(auth.user?.avatar ?? 'spade');
  const [profileSaved, setProfileSaved] = useState(false);

  const [upgradeEmail, setUpgradeEmail] = useState('');
  const [upgradePassword, setUpgradePassword] = useState('');
  const [upgradeName, setUpgradeName] = useState('');
  const [upgradeSuccess, setUpgradeSuccess] = useState(false);

  if (auth.user) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-4">
        <section className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold">{t('auth.profileTitle')}</h2>
              <span className="inline-block rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                {auth.user.isGuest ? t('auth.accountTypeGuest') : t('auth.accountTypeFull')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => auth.logout()}
              className="min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t('auth.logout')}
            </button>
          </div>

          <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-slate-800">
            <span className="font-semibold">{t('auth.userIdLabel')}: </span>
            <code data-testid="profile-user-id" className="font-mono">
              {auth.user.id}
            </code>
          </div>

          {auth.error ? (
            <div role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
              {auth.error}
            </div>
          ) : null}

          {profileSaved ? (
            <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              {t('auth.profileSaved')}
            </div>
          ) : null}

          {upgradeSuccess ? (
            <div className="rounded-xl bg-emerald-100 px-3 py-2 text-xs font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
              {t('auth.upgradeSuccess')}
            </div>
          ) : null}

          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              <span>{t('auth.displayNameLabel')}</span>
              <input
                type="text"
                value={profileName || auth.user.name}
                onChange={(e) => setProfileName(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium">{t('auth.avatarLabel')}</span>
              <div className="flex flex-wrap gap-2">
                {AVATARS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setProfileAvatar(av)}
                    className={`min-h-[36px] rounded-xl border px-3 text-xs font-semibold capitalize ${
                      profileAvatar === av
                        ? 'border-sky-500 bg-sky-600 text-white'
                        : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={auth.loading}
              onClick={async () => {
                setProfileSaved(false);
                await auth.updateProfile({
                  name: profileName || auth.user?.name,
                  avatar: profileAvatar,
                  language,
                });
                setProfileSaved(true);
              }}
              className="min-h-[42px] rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {t('auth.saveProfile')}
            </button>
          </div>
        </section>

        {auth.user.isGuest ? (
          <section className="flex flex-col gap-3 rounded-3xl border border-amber-300 bg-amber-50/70 p-5 shadow-sm dark:border-amber-800 dark:bg-amber-950/30">
            <h3 className="text-base font-extrabold">{t('auth.upgradeTitle')}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">{t('auth.upgradeDesc')}</p>

            <input
              type="email"
              placeholder={t('auth.emailLabel')}
              value={upgradeEmail}
              onChange={(e) => setUpgradeEmail(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="password"
              placeholder={t('auth.passwordLabel')}
              value={upgradePassword}
              onChange={(e) => setUpgradePassword(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              placeholder={t('auth.displayNameLabel')}
              value={upgradeName}
              onChange={(e) => setUpgradeName(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={auth.loading}
              onClick={async () => {
                setUpgradeSuccess(false);
                await auth.upgradeGuest(
                  upgradeEmail,
                  upgradePassword,
                  upgradeName || undefined,
                );
                setUpgradeSuccess(true);
              }}
              className="min-h-[44px] rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              {t('auth.upgradeButton')}
            </button>
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 p-4">
      <section className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-extrabold">{t('auth.title')}</h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">{t('auth.subtitle')}</p>

        {auth.error ? (
          <div role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
            {auth.error}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {t('auth.guestTitle')}
          </span>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder={t('auth.displayNameLabel')}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={auth.loading}
              onClick={async () => {
                await auth.loginAsGuest(guestName || undefined, language);
                onAuthenticated?.();
              }}
              className="min-h-[42px] rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500"
            >
              {t('auth.guestButton')}
            </button>
          </div>
        </div>

        <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
              mode === 'login' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : ''
            }`}
          >
            {t('auth.emailLogin')}
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
              mode === 'register' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : ''
            }`}
          >
            {t('auth.emailRegister')}
          </button>
        </div>

        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (mode === 'login') {
              await auth.loginEmail(email, password);
            } else {
              await auth.registerEmail(email, password, displayName || undefined, language);
            }
            onAuthenticated?.();
          }}
        >
          {mode === 'register' ? (
            <input
              type="text"
              placeholder={t('auth.displayNameLabel')}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          ) : null}
          <input
            type="email"
            required
            placeholder={t('auth.emailLabel')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder={t('auth.passwordLabel')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={auth.loading}
            className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500"
          >
            {mode === 'login' ? t('auth.submitLogin') : t('auth.submitRegister')}
          </button>
        </form>

        <div className="flex flex-col gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="flex gap-2">
            <input
              type="email"
              value={googleEmail}
              onChange={(e) => setGoogleEmail(e.target.value)}
              aria-label={t('auth.googleButton')}
              className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={auth.loading}
              onClick={async () => {
                await auth.loginGoogle(googleEmail);
                onAuthenticated?.();
              }}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
            >
              {t('auth.googleButton')}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
