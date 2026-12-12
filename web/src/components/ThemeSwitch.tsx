import { useI18n } from '../i18n';
import { useTheme, type Theme } from '../theme';

const THEMES: { value: Theme; icon: string; key: 'theme.light' | 'theme.dark' }[] = [
  { value: 'light', icon: '☀', key: 'theme.light' },
  { value: 'dark', icon: '☾', key: 'theme.dark' },
];

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();
  return (
    <div className="theme-switch" role="group" aria-label={t('theme.label')}>
      {THEMES.map((item) => (
        <button
          key={item.value}
          type="button"
          className={`theme-btn${theme === item.value ? ' on' : ''}`}
          aria-label={t(item.key)}
          aria-pressed={theme === item.value}
          title={t(item.key)}
          onClick={() => setTheme(item.value)}
        >
          <span aria-hidden="true">{item.icon}</span>
        </button>
      ))}
    </div>
  );
}
