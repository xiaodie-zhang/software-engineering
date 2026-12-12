import { useI18n } from '../i18n';
import { flagVisual } from '../raceFlags';

export function FlagIcon({ flag, category }: { flag: string | null; category: string | null }) {
  const { t } = useI18n();
  const v = flagVisual(flag, category);
  const label = v.labelKey ? t(v.labelKey) : category?.trim() || t('flag.event');

  return (
    <svg className="flag-icon" viewBox="0 0 16 16" width={14} height={14} role="img" aria-label={label}>
      <title>{label}</title>
      <path d="M3 1.5v13" stroke="#9aa1ac" strokeWidth="1.4" strokeLinecap="round" />
      {v.kind === 'checkered' ? (
        <>
          <rect x="4" y="2" width="10" height="7" fill="#e8eaee" />
          <path d="M4 2h5v3.5H4zM9 5.5h5V9H9z" fill="#151920" />
        </>
      ) : v.kind === 'black-white' ? (
        <>
          <rect x="4" y="2" width="10" height="7" fill="#e8eaee" />
          <path d="M4 2h5v7H4z" fill="#151920" />
        </>
      ) : (
        <path d="M4 2h10l-2 3.5 2 3.5H4z" fill={v.color} />
      )}
    </svg>
  );
}
