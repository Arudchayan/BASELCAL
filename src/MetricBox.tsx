import { Search } from 'lucide-react';
import type { BucketStatus, RuleKind } from './degreeRules';

export function MetricBox({
  label, value, target, earned, color, kind, status, onBrowse, total,
}: {
  label: string;
  value: number;
  target: number;
  earned: number;
  color: string;
  kind: RuleKind;
  status: BucketStatus;
  onBrowse?: () => void;
  total: boolean;
}) {
  const pct = (cp: number) => target > 0 ? Math.min(100, cp / target * 100) : 100;
  const excess = status === 'overshoot';

  return (
    <div className={total ? 'metric metric-total' : 'metric'}>
      <div className="metric-top">
        {onBrowse ? (
          <button type="button" onClick={onBrowse} aria-label={`Browse ${label} courses`}>
            {label} <Search size={13} aria-hidden="true" />
          </button>
        ) : <strong>{label}</strong>}
        <span className="metric-kind">{kind === 'exact' ? 'exact' : 'min'}</span>
      </div>
      <div className="metric-figures">
        <span className="num"><strong className="metric-value">{value}</strong> / {target}</span>
        <span className="metric-note">
          {total ? `${earned} CP completed / ${value} CP planned` : `${earned} earned`}
        </span>
      </div>
      <div className="metric-bar" aria-hidden="true" style={{color: excess ? 'var(--bad)' : color}}>
        <div style={{ width: `${pct(value)}%` }} />
        <div style={{ width: `${pct(earned)}%` }} />
      </div>
      {excess && <strong className="metric-excess">Overshoot by {value - target} CP</strong>}
    </div>
  );
}
