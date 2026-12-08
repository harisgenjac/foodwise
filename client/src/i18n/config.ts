import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import bs from './locales/bs.json';

// Only Bosnian (the start and fallback language) is in the main bundle; English is loaded when the
// user switches to it (loadLanguage in ./languages.ts).
i18n
  .use(initReactI18next)
  .init({
    resources: {
      bs: { translation: bs },
    },
    lng: 'bs',
    fallbackLng: 'bs',
    interpolation: {
      escapeValue: false,
    },
  });

// The page's language (index.html starts with "bs") follows the interface language, for screen
// readers and the browser's translate offer.
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});

export default i18n;
