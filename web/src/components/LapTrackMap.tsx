import { useI18n } from '../i18n';
import { trackGeometry, type TrackPoint } from '../trackMap';

export function LapTrackMap({ points, title }: { points: TrackPoint[]; title: string }) {
  const { t } = useI18n();
  const geo = trackGeometry(points, 800, 400, 24);

  return (
    <div className="panel">
      <div className="panel-head">{title}</div>
      <div className="panel-body">
        {geo == null ? (
          <span className="hint-note">{t('common.noLocationData')}</span>
        ) : (
          <svg
            viewBox="0 0 800 400"
            preserveAspectRatio="xMidYMid meet"
            style={{ width: '100%', height: 320, display: 'block' }}
            role="img"
            aria-label={title}
          >
            <polyline
              points={geo.polyline}
              fill="none"
              stroke="#3987e5"
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx={geo.start.x} cy={geo.start.y} r={6} fill="#00c853" />
            <text x={geo.start.x + 10} y={geo.start.y - 10} fill="#9aa1ac" fontSize={12}>
              {t('common.startFinish')}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
