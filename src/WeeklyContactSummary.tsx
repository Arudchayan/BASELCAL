import { CONTACT_DAYS, contactDuration, type weeklyContactHours } from './contactHours';
import { toIsoDate } from './scheduleDates';

export function ContactHours({ load, week, compact = false }: {
  load: ReturnType<typeof weeklyContactHours>;
  week: Date;
  compact?: boolean;
}) {
  const max = Math.max(1, ...load.minutesByDay);
  const dayTotals = CONTACT_DAYS.map((day, i) => `${day}: ${contactDuration(load.minutesByDay[i])}`);
  return <div style={{ marginTop: 6 }}>
    <div aria-live={compact ? 'polite' : undefined} aria-atomic={compact || undefined} className="micro" style={{ margin: 0 }}>
      <strong>{contactDuration(load.totalMinutes)} contact time</strong> · Week of {toIsoDate(week)}
    </div>
    <div role="img" aria-label={dayTotals.join(', ')} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3, marginTop: 5 }}>
      {dayTotals.map((label, i) => <div key={label} title={label} aria-hidden="true"
        style={{ height: 20, display: 'flex', flexDirection: 'column', justifyContent: 'end', fontSize: 9, textAlign: 'center' }}>
        <span style={{ height: Math.round(10 * load.minutesByDay[i] / max), background: 'var(--accent-primary)', borderRadius: 2 }} />
        <span>{CONTACT_DAYS[i].slice(0, 2)}</span>
      </div>)}
    </div>
    {!compact && <>
      <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0 12px', padding: 0, listStyle: 'none', fontSize: 12 }}>
        {dayTotals.map(label => <li key={label}>{label}</li>)}
      </ul>
      {load.noFixedSchedule.length > 0 && <p className="micro">No fixed schedule: {load.noFixedSchedule.map(course => course.title).join(', ')}.</p>}
    </>}
  </div>;
}
