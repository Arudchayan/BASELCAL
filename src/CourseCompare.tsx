import { useStartTerm } from './startTermContext';
import { semestersFor, type StartTerm } from './semesterCalendar';
import { useRef, useState, type CSSProperties } from 'react';
import { findConflicts, formatConflictWindow } from './conflicts';
import { getPlacementWarnings, parseOffering } from './offering';
import { eligibleModulesFor, type Course, type PlanState, type SemesterId } from './types';
import { useFocusTrap } from './useFocusTrap';
import { courseDegreeImpact } from './courseDegreeImpact';

const missing = 'Not specified';

function comparisonRows(course: Course, courses: Course[], sem: SemesterId, startTerm: StartTerm, plan: PlanState, canAdd: boolean) {
  const offering = parseOffering(course.when);
  const clashes = findConflicts([...courses.filter(({ id }) => id !== course.id), course], sem, undefined, false, startTerm)
    .filter(({ courseA, courseB }) => courseA.id === course.id || courseB.id === course.id);
  const warnings = getPlacementWarnings(course, sem, startTerm);
  const degree = courseDegreeImpact(course, plan, canAdd);
  return [
    ['Credits', `${course.cp} CP`],
    ['Eligible modules', eligibleModulesFor(course).join(', ') || missing],
    ['Degree-bucket impact', degree.impact],
    ['Alternate allocations', degree.alternatives],
    ['Offering', course.when ? `${course.when} (${offering.season}${offering.biennial ? ', biennial' : ''})` : missing],
    ['Scheduled sessions', course.schedule?.map(({ day, time, from, until }) =>
      `${day} ${time}${from || until ? ` (from ${from || missing}; until ${until || missing})` : ''}`).join('\n') || missing],
    ['Rooms', course.schedule?.map(({ day, time, room }) => `${day} ${time}: ${room?.trim() || missing}`).join('\n') || missing],
    ['Exam', course.exam?.trim() || missing],
    ['Lecturer', course.lecturer?.trim() || missing],
    ['Prerequisites', course.prerequisites?.trim() || missing],
    ['Clashes with my plan?', clashes.length ? clashes.map(({ day, timeA, timeB, dateWindow, courseA, courseB }) => {
      const other = courseA.id === course.id ? courseB : courseA;
      const dates = formatConflictWindow(dateWindow);
      return `${other.title}: ${day} ${timeA} / ${timeB}${dates ? ` (${dates})` : ''}`;
    }).join('\n') : course.schedule?.length ? 'No clashes in listed sessions' : 'Not specified: no listed sessions to compare'],
    ['Placement warnings', warnings.map(({ message }) => message).join('\n') || 'None flagged'],
  ] as const;
}

export function CourseCompare({ courses, plan, initialSemester, onClose, onAdd, canAdd }: {
  courses: Course[];
  plan: PlanState;
  initialSemester: SemesterId;
  onClose: () => void;
  onAdd: (course: Course, sem: SemesterId) => void;
  canAdd: (course: Course) => boolean;
}) {
  const startTerm = useStartTerm();
  const semesters = semestersFor(startTerm);
  const [sem, setSem] = useState(initialSemester);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useFocusTrap(dialogRef, { onEscape: onClose, initialFocusRef: closeRef });
  const comparison = courses.map(course => comparisonRows(course, plan[sem], sem, startTerm, plan, canAdd(course)));
  const semesterLabel = semesters.find(({ id }) => id === sem)?.title.split('·')[0].trim() ?? sem;

  return <div className="course-compare-overlay">
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="course-compare-title" className="glass-panel course-compare-dialog">
      <header className="course-compare-header">
        <h2 id="course-compare-title">Compare courses</h2>
        <button ref={closeRef} type="button" className="btn btn--ghost" onClick={onClose}>Close comparison</button>
      </header>
      <label>Check against semester{' '}
        <select value={sem} onChange={(event) => setSem(event.target.value as SemesterId)}>
          {semesters.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select>
      </label>
      <p>Rows marked “Differs” vary between these courses.</p>
      <div className="course-compare-results" role="region" aria-label="Comparison details" tabIndex={0}>
        <div className="course-compare-columns" style={{ '--course-columns': courses.length } as CSSProperties}>
          {courses.map((course, column) => {
            const canAddCourse = canAdd(course);
            const planned = !canAddCourse && semesters.find(({ id }) => plan[id].some(item => item.id === course.id));
            const variant = !canAddCourse && !planned && course.projectVariantGroup &&
              semesters.find(({ id }) => plan[id].some(item => item.projectVariantGroup === course.projectVariantGroup));
            const actionLabel = canAddCourse ? `Add to ${semesterLabel}`
              : planned ? `Already planned in ${planned.title.split('·')[0].trim()}`
              : variant ? `Variant already planned in ${variant.title.split('·')[0].trim()}`
              : 'Already planned or variant planned';
            return <section key={course.id} className="course-compare-card" aria-label={course.title}>
              <h3>{course.title} <span className="pill">{course.code}</span></h3>
              <dl>{comparison[column].map(([label, value], row) => {
                const differs = comparison.some(items => items[row][1] !== value);
                return <div key={label} className={differs ? 'course-compare-differs' : undefined}>
                  <dt>{label}{differs && <small>Differs</small>}</dt>
                  <dd>{value}</dd>
                </div>;
              })}</dl>
              <button type="button" className="btn btn--ghost" aria-disabled={!canAddCourse}
                aria-label={`${actionLabel}: ${course.title} (${course.code})`}
                onClick={() => { if (canAddCourse) onAdd(course, sem); }}>
                {actionLabel}
              </button>
            </section>;
          })}
        </div>
      </div>
    </div>
  </div>;
}
