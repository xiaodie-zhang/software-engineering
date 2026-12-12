import { useI18n, type Lang } from '../i18n';

const LANGS: Lang[] = ['en', 'zh'];

export function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label={t('common.language')}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          className={`lang-btn${lang === l ? ' on' : ''}`}
          onClick={() => setLang(l)}
        >
          {t(l === 'en' ? 'lang.en' : 'lang.zh')}
        </button>
      ))}
    </div>
  );
}
