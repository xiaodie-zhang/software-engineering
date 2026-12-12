import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { getLang, persistLang, translate, type Lang, type TFunction } from './store';

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: TFunction;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => getLang());

  useEffect(() => {
    persistLang(lang);
    document.title = translate(lang, 'app.title');
  }, [lang]);

  const value: I18nValue = {
    lang,
    setLang,
    t: (key, params) => translate(lang, key, params),
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

export type { Lang, TFunction };
