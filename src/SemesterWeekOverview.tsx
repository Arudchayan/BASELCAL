import { useMemo } from 'react';
import { contactDuration } from './contactHours';
import { semesterWeekOverview } from './semesterWeekOverview';
import { toIsoDate } from './scheduleDates';
import type { StartTerm } from './semesterCalendar';
import type { Course, SemesterId } from './types';

export function SemesterWeekOverview({ courses, semester, startTerm, selectedWeek, onSelect }: {
  courses: Course[];
  semester: SemesterId;
  startTerm: StartTerm;
  selectedWeek: Date;
  onSelect: (monday: Date) => void;
}) {
  const overview = useMemo(() => semesterWeekOverview(courses, semester, startTerm), [courses, semester, startTerm]);
  if (!overview) return null;
  const { rows, clashWeeks, firstClash, peakMinutes, estimated, incomplete } = overview;
  const selected = toIsoDate(selectedWeek);

  return <details style={{ marginBottom: 16, padding: 12, border: '1px solid var(--border-subtle)', borderRadius: 10 }}>
    <summary style={{ cursor: 'pointer' }}>
      <strong>Semester overview</strong> · {clashWeeks} of {rows.length} weeks with known clashes
      {peakMinutes > 0 && ` · Peak ${contactDuration(peakMinutes)}`}
    </summary>
    <p className="micro">
      Choose a week to open it in the timetable, including dated block courses outside the teaching window.
      Contact time counts classes separately (including overlaps), not self-study or assessments.
    </p>
    {estimated && <p className="micro">Estimates include undated weekly timetable slots; verify dates in the course directory.</p>}
    {incomplete.length > 0 && <p className="micro">Schedule incomplete or no teaching slots in this period: {incomplete.map(course => course.title).join('; ')}. Zero known clashes does not guarantee a conflict-free plan.</p>}
    <ul aria-label="Semester scheduled weeks" style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 5, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 235px), 1fr))' }}>
      {rows.map(row => <li key={row.date}>
        <button type="button" className="btn btn--ghost" aria-pressed={selected === row.date}
          style={{ width: '100%', textAlign: 'left', whiteSpace: 'normal', display: 'flex', flexWrap: 'wrap', gap: 5, justifyContent: 'space-between', border: '1px solid var(--border-subtle)' }}
          onClick={() => onSelect(row.monday)}>
          <strong>Week of {row.date}</strong>
          <span>{contactDuration(row.minutes)} contact · {row.clashes} known {row.clashes === 1 ? 'clash' : 'clashes'}</span>
          {row.outsideTeaching && <span className="pill">Outside teaching window</span>}
          {row.estimated && <span className="pill">Estimate</span>}
          {row.date === firstClash && <span className="pill pill--red">First clash</span>}
          {row.minutes > 0 && row.minutes === peakMinutes && <span className="pill">Peak</span>}
          {selected === row.date && <span className="pill">Selected week</span>}
        </button>
      </li>)}
    </ul>
  </details>;
}
