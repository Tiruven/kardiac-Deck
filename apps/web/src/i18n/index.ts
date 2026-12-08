import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import fr from './locales/fr.json';
import mfe from './locales/mfe.json';

function readPersistedLanguage(): 'en' | 'fr' | 'mfe' {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = window.localStorage.getItem('card-game-preferences-v1');
    if (!raw) return 'en';
    const parsed = JSON.parse(raw) as { state?: { language?: string } };
    const lang = parsed?.state?.language;
    if (lang === 'fr' || lang === 'mfe' || lang === 'en') {
      return lang;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'en';
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
    mfe: { translation: mfe },
  },
  lng: readPersistedLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
