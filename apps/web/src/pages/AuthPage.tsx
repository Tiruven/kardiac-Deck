import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  AdminReportEntry,
  MatchReplayResult,
  PlayerMetaProfile,
  TitleDefinition,
} from '@card-game/shared';
import { api } from '../services/api.js';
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

  const [metaProfile, setMetaProfile] = useState<PlayerMetaProfile | null>(null);
  const [allTitles, setAllTitles] = useState<TitleDefinition[]>([]);
  const [selectedTitleId, setSelectedTitleId] = useState<string>('');
  const [replayResult, setReplayResult] = useState<MatchReplayResult | null>(null);
  const [reports, setReports] = useState<AdminReportEntry[]>([]);

  useEffect(() => {
    if (!auth.token || !auth.user) return;
    void api
      .getMetaProfile(auth.token)
      .then((res) => {
        setMetaProfile(res.profile);
        setAllTitles(res.titles);
        setSelectedTitleId(res.profile?.selectedTitleId ?? '');
      })
      .catch(() => {});
    void api
      .getAdminReports()
      .then((res) => setReports(res.reports))
      .catch(() => {});
  }, [auth.token, auth.user]);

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

          {metaProfile ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-100 p-3 text-xs dark:bg-slate-800">
              <span className="font-bold text-sky-700 dark:text-sky-300">
                {t('profile.levelLabel', { level: metaProfile.globalStats.level })}
              </span>
              <span>{t('profile.totalGamesLabel', { count: metaProfile.globalStats.totalGames })}</span>
              <span>{t('profile.bestStreakLabel', { count: metaProfile.globalStats.bestStreak })}</span>
              <span className="font-mono font-bold">
                {t('social.friendCodeLabel', { code: metaProfile.friendCode })}
              </span>
            </div>
          ) : null}

          {metaProfile ? (
            <label className="flex flex-col gap-1 text-xs font-medium">
              <span>{t('profile.displayedTitle')}</span>
              <select
                value={selectedTitleId}
                onChange={async (e) => {
                  const next = e.target.value || null;
                  setSelectedTitleId(e.target.value);
                  if (auth.token) {
                    await api.selectTitle(auth.token, next).catch(() => {});
                  }
                }}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">{t('profile.noTitle')}</option>
                {metaProfile.unlockedTitleIds.map((tid) => {
                  const def = allTitles.find((d) => d.id === tid);
                  return (
                    <option key={tid} value={tid}>
                      {t(def?.labelKey ?? `titles.${tid}`)}
                    </option>
                  );
                })}
              </select>
            </label>
          ) : null}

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
                        ? 'border-sky-500 bg-sky-700 text-white'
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
              className="min-h-[42px] rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-50"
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

        {metaProfile ? (
          <section className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-extrabold">
              {t('profile.achievementsTitle', {
                unlocked: metaProfile.achievements.filter((a) => a.unlockedAt !== null).length,
                total: metaProfile.achievements.length,
              })}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {metaProfile.achievements.map((item) => {
                const isDone = item.unlockedAt !== null;
                return (
                  <div
                    key={item.definition.id}
                    className={`rounded-2xl border p-3 text-xs ${
                      isDone
                        ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30'
                        : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span>{t(item.definition.titleKey)}</span>
                      <span>
                        {item.progress}/{item.definition.targetCount}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                      {t(item.definition.descriptionKey)}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {metaProfile && metaProfile.recentMatches.length > 0 ? (
          <section className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-extrabold">{t('profile.recentMatchesTitle')}</h3>
            {replayResult ? (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
              >
                {replayResult.verified
                  ? t('profile.replayVerified', {
                      seed: replayResult.seed.slice(0, 8),
                      actions: replayResult.actionCount,
                    })
                  : t('profile.replayMismatch')}
              </div>
            ) : null}
            <ul className="flex flex-col gap-2 text-xs">
              {metaProfile.recentMatches.map((m) => (
                <li
                  key={m.matchId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 dark:border-slate-800"
                >
                  <span>
                    <strong>{m.gameId}</strong> ({m.myResult}, {m.myScore})
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.getMatchReplay(m.matchId);
                      setReplayResult(res.replay);
                    }}
                    className="min-h-[34px] rounded-lg bg-sky-700 px-3 py-1 font-bold text-white"
                  >
                    {t('profile.verifyReplay')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-extrabold">{t('profile.moderationTitle')}</h3>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-600 dark:text-slate-300">{t('profile.noReports')}</p>
          ) : (
            <ul className="flex flex-col gap-2 text-xs">
              {reports.map((rep) => (
                <li
                  key={rep.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 dark:border-slate-800"
                >
                  <span>
                    {rep.reason} ({rep.status})
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.updateAdminReport(rep.id, 'reviewed');
                        setReports((prev) =>
                          prev.map((r) => (r.id === rep.id ? res.report : r)),
                        );
                      }}
                      className="min-h-[34px] rounded-lg bg-emerald-700 px-2.5 py-1 font-bold text-white"
                    >
                      {t('profile.markReviewed')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.updateAdminReport(rep.id, 'dismissed');
                        setReports((prev) =>
                          prev.map((r) => (r.id === rep.id ? res.report : r)),
                        );
                      }}
                      className="min-h-[34px] rounded-lg bg-slate-200 px-2.5 py-1 font-bold text-slate-800"
                    >
                      {t('profile.dismissReport')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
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
          <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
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
              className="min-h-[42px] rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500"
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
            className="min-h-[44px] rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500"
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
