import { en, zh, type MessageKey } from './messages';

export type Lang = 'zh' | 'en';
export type TFunction = (key: MessageKey, params?: Record<string, string | number>) => string;

const STORAGE_KEY = 'racepulse_lang';
let currentLang: Lang | null = null;

export function loadLang(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'en' || v === 'zh') return v;
  } catch {
    /* no storage available */
  }
  return 'en';
}

export function getLang(): Lang {
  if (currentLang === null) currentLang = loadLang();
  return currentLang;
}

export function persistLang(lang: Lang): void {
  currentLang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

export function translate(
  lang: Lang,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const dict = lang === 'zh' ? zh : en;
  let text = dict[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}
