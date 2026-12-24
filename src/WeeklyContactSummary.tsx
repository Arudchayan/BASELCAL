import { CONTACT_DAYS, contactDuration, type weeklyContactHours } from './contactHours';
import { toIsoDate } from './scheduleDates';

export function ContactHours({ load, week, compact = false }: {
  load: ReturnType<typeof weeklyContactHours>;
  week: Date;
  compact?: boolean;
}) {
  const max = Math.max(1, ...load.minutesByDay);
  const durations = load.minutesByDay.map(contactDuration);
  const dayTotals = CONTACT_DAYS.map((day, i) => `${day}: ${durations[i]}`);
  return <div style={{ marginTop: 6 }}>
    <div aria-live={compact ? 'polite' : undefined} aria-atomic={compact || undefined} className="micro" style={{ margin: 0 }}>
      <strong>{contactDuration(load.totalMinutes)} contact time</strong> · Week of {toIsoDate(week)}
    </div>
    <div role="img" aria-label={dayTotals.join(', ')} className="contact-days">
      {dayTotals.map((label, i) => <div key={label} title={label} aria-hidden="true">
        <span className="contact-bar" style={{ height: Math.round(10 * load.minutesByDay[i] / max) }} />
        <span>{CONTACT_DAYS[i].slice(0, 2)}</span>
        {compact && <span>{durations[i]}</span>}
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
