import { useTranslation } from 'react-i18next';
import { usePreferencesStore, type SupportedLanguage } from '../store/preferences.js';
import { useAuthStore } from '../store/auth.js';

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const language = usePreferencesStore((s) => s.language);
  const setLanguage = usePreferencesStore((s) => s.setLanguage);
  const token = useAuthStore((s) => s.token);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const handleChange = (next: SupportedLanguage) => {
    setLanguage(next);
    void i18n.changeLanguage(next);
    if (token) {
      void updateProfile({ language: next }).catch(() => {});
    }
  };

  return (
    <label className="flex items-center gap-1.5 text-xs">
      <span className="sr-only">{t('app.language.label')}</span>
      <select
        aria-label={t('app.language.label')}
        value={language}
        onChange={(e) => handleChange(e.target.value as SupportedLanguage)}
        className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
      >
        <option value="en">{t('app.language.en')}</option>
        <option value="fr">{t('app.language.fr')}</option>
        <option value="mfe">{t('app.language.mfe')}</option>
      </select>
    </label>
  );
}
