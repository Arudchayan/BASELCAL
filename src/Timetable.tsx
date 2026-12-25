import { OptionalPanel } from './OptionalPanel';
import { useStartTerm } from './startTermContext';
import { DEFAULT_START_TERM, semesterPeriod, semestersFor } from './semesterCalendar';
import type { SwapChoice } from './planSwap';
import { lazy, useEffect, useRef, useState } from 'react';
import { BookOpen, Calendar, AlertTriangle, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import {
  WEEKDAYS,
  WEEKEND_DAYS,
  assignColumns,
  collectDaySessions,
  findConflicts,
  formatConflictWindow,
  isMandatoryAttendance,
  sessionMeetsInWeek,
} from './conflicts';
import type { Course, PlanState, SemesterId } from './types';
import { creditModule } from './types';
import { sessionKindLabel } from './sessionKind';
import { courseFullLabel, displayCode } from './courseLabel';
import { getModuleColor } from './moduleColor';
import { findTightTransfers, sameTransferSession, TRANSFER_WALKING_KMH } from './transfers';
import { AssessmentsPanel } from './AssessmentsPanel';
import { SemesterWeekOverview } from './SemesterWeekOverview';
import { addDays, mondayOfWeek, toIsoDate } from './scheduleDates';
import { studyWindows, studyWindowClock } from './studyWindows';
import { defaultTimetableWeek, formatWeekLabel, weekInputValue } from './ics';

// Leaflet (via CampusRoutePlanner) is code-split so the timetable chunk stays
// light; the map section suspends to the existing panel styling below.
const CampusRoutePlanner = lazy(() =>
  import('./CampusRoutePlanner').then((m) => ({ default: m.CampusRoutePlanner })),
);

const SwapPreview = lazy(() => import('./SwapPreview').then(m => ({ default: m.SwapPreview })));

/**
 * Agenda list is the ≤720px fallback for the grid. It is only mounted on narrow
 * viewports (not merely hidden with CSS) so desktop DOM queries never match
 * duplicate day/course text twice. Query must match `@media (max-width: 720px)`.
 */
function useNarrowViewport(query = '(max-width: 720px)'): boolean {
  const [matches, setMatches] = useState<boolean>(
    () => typeof window !== 'undefined' && typeof window.matchMedia !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia === 'undefined') return;
    const list = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(list.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export function Timetable({
  plan,
  activeSem,
  setActiveSem,
  onExportSemester,
  onExportCourse,
  onImportUnical,
  onShowDetails,
  shortlist,
  onApplySwap,
}: {
  plan: PlanState;
  activeSem: SemesterId;
  setActiveSem: (sem: SemesterId) => void;
  onExportSemester: () => void;
  onExportCourse: (courseId: string) => void;
  onImportUnical?: () => void;
  onShowDetails?: (course: Course) => void;
  shortlist: Course[];
  onApplySwap: (sem: SemesterId, id: string, choice: SwapChoice) => void;
}) {
  const startTerm = useStartTerm();
  const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  const HOUR_HEIGHT = 60;

  const period = semesterPeriod(activeSem, startTerm);
  const plannedCourses = plan[activeSem] || [];
  const isNarrow = useNarrowViewport();
  const [weekMonday, setWeekMonday] = useState(() => defaultTimetableWeek(activeSem, undefined, startTerm));
  const weekendDays = WEEKEND_DAYS.filter((day) => collectDaySessions(plannedCourses, day, weekMonday, activeSem, startTerm).length > 0);
  const days = [...WEEKDAYS, ...weekendDays];
  const agendaDays = isNarrow ? days.map(day => ({
    day, sessions: collectDaySessions(plannedCourses, day, weekMonday, activeSem, startTerm),
  })).filter(({ sessions }) => sessions.length > 0) : [];
  const weekendGridWidth = weekendDays.length ? 640 + weekendDays.length * 116 : undefined;
  const gridScrollRef = useRef<HTMLDivElement>(null);
  const [gridOverflows, setGridOverflows] = useState(false);
  useEffect(() => {
    const scroller = gridScrollRef.current;
    const grid = scroller?.firstElementChild;
    if (!scroller || !grid) return;
    const measure = () => setGridOverflows(scroller.scrollWidth > scroller.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [period.provisional]);
  const gridCanScroll = !isNarrow && gridOverflows;
  const conflicts = findConflicts(plannedCourses, activeSem, weekMonday, false, startTerm);
  const windows = studyWindows(plannedCourses, weekMonday, activeSem, startTerm);
  const transfers = findTightTransfers(plannedCourses, weekMonday, activeSem, startTerm);
  const hasTightTransfer = (session: Parameters<typeof sameTransferSession>[0]) =>
    transfers.some(({ to }) => sameTransferSession(to, session));

  const [showCampusRoute, setShowCampusRoute] = useState(false);
  const [swap, setSwap] = useState<Course[] | null>(null);

  useEffect(() => {
    setSwap(null);
    setWeekMonday(defaultTimetableWeek(activeSem, undefined, startTerm));
  }, [activeSem, startTerm]);

  const unscheduledCourses = plannedCourses.filter((course) => !course.schedule || course.schedule.length === 0);
  const offThisWeek = plannedCourses.filter((course) => {
    if (!course.schedule || course.schedule.length === 0) return false;
    return !course.schedule.some((sess) => sessionMeetsInWeek(sess, weekMonday, activeSem, startTerm));
  });

  const totalCp = plannedCourses.reduce((sum, c) => sum + c.cp, 0);
  let rawHours = 0;
  for (const d of days) {
    const seen = new Set<string>();
    for (const sess of collectDaySessions(plannedCourses, d, weekMonday, activeSem, startTerm)) {
      const key = `${sess.course.id}|${sess.time}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rawHours += sess.end - sess.start;
    }
  }
  const contactHours = Math.round(rawHours * 2) / 2;

  const formatTime = (hour: number) => `${hour.toString().padStart(2, '0')}:00`;

  return (
    <div className="glass-panel timetable-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column' }}>
      <div className="timetable-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Calendar size={20} color="var(--accent-primary)" />
          Weekly Timetable Preview
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <span className="micro-label">{period.provisional ? 'Dates unpublished' : `≈ ${contactHours}h contact / week`} · {totalCp} CP</span>
          </div>
          <div className="segmented" role="group" aria-label="Timetable semester">
            {semestersFor(startTerm).map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveSem(s.id as SemesterId)}
                aria-pressed={activeSem === s.id}
                className={activeSem === s.id ? 'is-active' : undefined}
              >
                {startTerm === DEFAULT_START_TERM ? s.title.split('·')[0].trim() : s.title}
              </button>
            ))}
          </div>
          {onImportUnical && (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onImportUnical}
              title="Paste a UniCal calendar link to fill Sem 1"
            >
              Import UniCal
            </button>
          )}
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onExportSemester}
            disabled={plannedCourses.length === 0 || period.provisional}
            title="Download this semester only as a calendar file"
          >
            Export Sem {activeSem.slice(1)} (.ics)
          </button>
        </div>
      </div>

      {period.provisional ? <p role="note">Provisional term: teaching dates are unpublished. The weekly grid and semester calendar are unavailable.</p> : <>
      <AssessmentsPanel courses={plannedCourses} semester={activeSem} />
      <SemesterWeekOverview courses={plannedCourses} semester={activeSem} startTerm={startTerm}
        selectedWeek={weekMonday} onSelect={setWeekMonday} />

      <div className="timetable-weeknav" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <span className="micro-label" style={{ margin: 0 }}>Week of</span>
        <button type="button" className="icon-btn" aria-label="Previous week" onClick={() => setWeekMonday((w) => addDays(w, -7))}>
          <ChevronLeft size={15} />
        </button>
        <input
          type="date"
          aria-label="Timetable week date"
          value={weekInputValue(weekMonday)}
          onChange={(e) => {
            if (!e.target.value) return;
            const [y, m, d] = e.target.value.split('-').map(Number);
            setWeekMonday(mondayOfWeek(new Date(y, m - 1, d)));
          }}
          style={{ padding: '6px 8px', fontFamily: 'var(--font-mono)', fontSize: 12 }}
        />
        <button type="button" className="icon-btn" aria-label="Next week" onClick={() => setWeekMonday((w) => addDays(w, 7))}>
          <ChevronRight size={15} />
        </button>
        <span className="micro" style={{ margin: 0 }}>{formatWeekLabel(weekMonday)}</span>
        <button type="button" className="btn btn--ghost" onClick={() => setWeekMonday(defaultTimetableWeek(activeSem, undefined, startTerm))}>
          Reset week
        </button>
      </div>

      {plannedCourses.length > 0 && <details style={{ marginBottom: 16 }}>
        <summary style={{ cursor: 'pointer' }}>
          Between-class study windows · {windows.length} {windows.length === 1 ? 'gap' : 'gaps'} of at least 30 min
        </summary>
        <p className="micro">Week of {toIsoDate(weekMonday)} · Between scheduled meetings only. Allow for travel, meals, exams and unpublished activities; these are not guaranteed free times.</p>
        {windows.length ? <ul aria-label="Between-class study windows" style={{ paddingLeft: 22 }}>
          {windows.map(({ day, date, start, end }) => <li key={date + ':' + start}>
            {day} {date} · {studyWindowClock(start)}–{studyWindowClock(end)} · {end - start} min
          </li>)}
        </ul> : <p className="micro">No gaps of at least 30 minutes between the displayed meetings this week.</p>}
      </details>}

      {plannedCourses.length === 0 && (
        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          No courses in this semester. Switch to Board to add some, load the example outline, or import a UniCal link.
        </p>
      )}

      {offThisWeek.length > 0 && (
        <div
          style={{
            marginBottom: 16,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'var(--bg-secondary)',
            borderLeft: '3px solid var(--border-strong)',
            fontSize: 12.5,
            color: 'var(--text-secondary)',
            lineHeight: 1.5,
          }}
        >
          <strong style={{ color: 'var(--text-primary)' }}>
            Not meeting in week of {toIsoDate(weekMonday)}
          </strong>
          {' — '}
          {offThisWeek.map((c) => courseFullLabel(c)).join('; ')}
        </div>
      )}

      {conflicts.length > 0 && (
        <div
          role="alert"
          style={{
            marginBottom: 16,
            padding: '14px 16px',
            borderRadius: 10,
            background: 'var(--bad-bg)',
            borderLeft: '3px solid var(--bad)',
          }}
        >
          <h3
            style={{
              margin: '0 0 10px 0',
              fontSize: 13,
              color: 'var(--bad)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <AlertTriangle size={16} /> {conflicts.length} timetable conflict
            {conflicts.length === 1 ? '' : 's'} this week
          </h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {conflicts.map((c, i) => (
              <li key={i}>
                <strong>{c.day}</strong>: {courseFullLabel(c.courseA)} ({c.timeA}) overlaps{' '}
                {courseFullLabel(c.courseB)} ({c.timeB})
                {c.dateWindow && <> · {formatConflictWindow(c.dateWindow)}</>}
                {' '}<button type="button" className="btn btn--ghost" onClick={() => setSwap(c.courseA.id === c.courseB.id ? [c.courseA] : [c.courseA, c.courseB])}>Try a swap</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {transfers.length > 0 && (
        <section aria-labelledby="timetable-transfers-title" style={{
          marginBottom: 16, padding: '12px 16px', border: '1px dashed var(--warn)', borderRadius: 10,
        }}>
          <h3 id="timetable-transfers-title">Tight campus transfers</h3>
          <p className="micro">Estimated straight-line walking time at {TRANSFER_WALKING_KMH} km/h.
            Actual routes may take longer. These are not timetable clashes.</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {transfers.map(({ day, from, to, gapMinutes, walkingMinutes }, i) => (
              <li key={i}><strong>{day}</strong>: {from.course.title} ({from.room}) → {to.course.title} ({to.room}).
                {' '}{gapMinutes} min between classes; estimated walk {walkingMinutes} min.</li>
            ))}
          </ul>
        </section>
      )}

      {swap && <OptionalPanel name="Swap preview" onClose={() => setSwap(null)} allowOffline>
        <SwapPreview plan={plan} sem={activeSem} participants={swap} shortlist={shortlist}
        onClose={() => setSwap(null)} onApply={(id, choice) => {
          onApplySwap(activeSem, id, choice);
          setSwap(null);
        }} />
      </OptionalPanel>}

      <div style={{ display: 'flex', gap: '16px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div
            style={{
              width: 14,
              height: 14,
              borderRadius: 3,
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderLeft: '3px solid var(--accent-primary)',
            }}
          />
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Mandatory Attendance</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div
            style={{
              width: 14,
              height: 14,
              borderRadius: 3,
              background: 'var(--bg-secondary)',
              border: '1px dashed var(--border-subtle)',
              borderLeft: '3px solid var(--border-strong)',
            }}
          />
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Flexible (Exam Only)</span>
        </div>
      </div>

      {(activeSem !== 's1' || startTerm !== DEFAULT_START_TERM) && (
        <div style={{ marginBottom: 16, padding: '12px 14px', borderRadius: 10, background: 'var(--warn-bg)', borderLeft: '3px solid var(--warn)', color: 'var(--text-secondary)', fontSize: 12.5, lineHeight: 1.5 }}>
          <strong style={{ color: 'var(--warn)' }}>Provisional timetable.</strong>{' '}
          {startTerm === DEFAULT_START_TERM
            ? 'Fall 2027 and later offerings and meeting times have not yet been audited against the live VV semester. Treat this as a planning sketch and recheck it before enrollment.'
            : 'The course catalogue can contain archived schedules. Confirm course meetings for your selected term in the official listing.'}
        </div>
      )}

      <div style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn btn--ghost"
          aria-expanded={showCampusRoute}
          aria-controls="campus-route-panel"
          onClick={() => setShowCampusRoute((open) => !open)}
        >
          {showCampusRoute ? 'Hide campus map and route' : 'Show campus map and route'}
        </button>
      </div>
      <div id="campus-route-panel" hidden={!showCampusRoute}>
        {showCampusRoute && (
          <OptionalPanel name="Campus map">
            <CampusRoutePlanner courses={plannedCourses} weekMonday={weekMonday} semester={activeSem} />
          </OptionalPanel>
        )}
      </div>

      {gridCanScroll && (
        <p className="micro-label" aria-hidden="true" style={{ margin: '0 0 6px', textAlign: 'right' }}>
          scroll →
        </p>
      )}
      <div
        ref={gridScrollRef}
        className="timetable-scroll"
        role={gridCanScroll ? 'region' : undefined}
        aria-label={gridCanScroll ? 'Weekly timetable grid' : undefined}
        tabIndex={gridCanScroll ? 0 : undefined}
      >
      <div className="timetable-grid" style={{ display: 'grid', gridTemplateColumns: `60px repeat(${days.length}, 1fr)`, minWidth: weekendGridWidth, background: 'var(--border-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '12px', overflow: 'hidden' }}>
        <div style={{ background: 'var(--bg-secondary)', padding: '12px' }} />
        {days.map((d) => (
          <div key={d} className="tt-day-head">
            {d}
          </div>
        ))}

        <div style={{ background: 'var(--bg-secondary)', position: 'relative', height: `${(HOURS.length - 1) * HOUR_HEIGHT}px` }}>
          {HOURS.slice(0, -1).map((h, i) => (
            <div
              key={h}
              className="tt-hour"
              style={{ top: i * HOUR_HEIGHT }}
            >
              {formatTime(h)}
            </div>
          ))}
        </div>

        {days.map((d) => {
          const sessions = collectDaySessions(plannedCourses, d, weekMonday, activeSem, startTerm);
          const columns = assignColumns(sessions);

          return (
            <div
              key={d}
              style={{
                background: 'var(--bg-primary)',
                position: 'relative',
                height: `${(HOURS.length - 1) * HOUR_HEIGHT}px`,
                borderLeft: '1px solid var(--border-subtle)',
              }}
            >
              {HOURS.slice(0, -1).map((h, i) => (
                <div
                  key={h}
                  style={{
                    position: 'absolute',
                    top: i * HOUR_HEIGHT,
                    left: 0,
                    width: '100%',
                    borderTop: i > 0 ? '1px solid var(--border-subtle)' : 'none',
                    boxSizing: 'border-box',
                  }}
                />
              ))}

              {sessions.map((sess, i) => {
                const top = (sess.start - 8) * HOUR_HEIGHT;
                const height = (sess.end - sess.start) * HOUR_HEIGHT;
                const { colIndex, colCount } = columns[i];
                const widthPercent = 96 / colCount;
                const leftOffset = 2 + colIndex * widthPercent;
                const width = widthPercent - (colCount > 1 ? 2 : 0);
                const isConflict = colCount > 1;
                const mandatory = isMandatoryAttendance(sess.course);
                const kindLabel = sessionKindLabel(sess.kind);

                // Clamp visual position into grid but still show off-hours with a hint
                const visualTop = Math.max(-4, Math.min(top, (HOURS.length - 2) * HOUR_HEIGHT));
                const visualHeight = Math.max(18, height - 2);

                return (
                  <div
                    key={`${sess.course.id}-${i}`}
                    title={`${courseFullLabel(sess.course)}\n${kindLabel ? `${kindLabel}\n` : ''}${sess.time}\n${sess.room}\n${mandatory ? 'MANDATORY' : 'FLEXIBLE'}`}
                    className={'tt-session' + (isConflict ? ' tt-session--conflict' : '')}
                    style={{
                      top: visualTop + 'px',
                      left: leftOffset + '%',
                      width: width + '%',
                      height: visualHeight + 'px',
                      borderStyle: mandatory ? 'solid' : 'dashed',
                      outline: hasTightTransfer(sess) ? '2px dashed var(--warn)' : undefined,
                      outlineOffset: hasTightTransfer(sess) ? '-2px' : undefined,
                      boxSizing: 'border-box',
                      opacity: sess.start < 8 || sess.end > 19 ? 0.85 : 1,
                    }}
                  >
                    {onShowDetails && (
                      <button
                        type="button"
                        className="tt-session__details"
                        aria-label={`Details for ${courseFullLabel(sess.course)}, ${d} ${sess.time}`}
                        onClick={() => onShowDetails(sess.course)}
                      />
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                          <div
                            className="mono"
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: 'var(--accent-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              lineHeight: 1.2,
                            }}
                          >
                            {displayCode(sess.course)}
                          </div>
                          {kindLabel && <span className="tt-kind">{kindLabel}</span>}
                        </div>
                        <strong
                          style={{
                            display: 'block',
                            color: 'var(--text-primary)',
                            marginBottom: '2px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            flex: 1,
                            fontSize: 11,
                          }}
                        >
                          {sess.course.title}
                        </strong>
                      </div>
                      <div className="tt-session__actions">
                        <button
                          type="button"
                          className="tt-session__ics"
                          aria-label={`Download calendar for ${courseFullLabel(sess.course)}`}
                          title="Download .ics for this course"
                          onClick={(e) => {
                            e.stopPropagation();
                            onExportCourse(sess.course.id);
                          }}
                        >
                          <Download size={11} strokeWidth={2.25} aria-hidden />
                        </button>
                        {mandatory && (
                          <span
                            className="tt-badge"
                            style={{ background: 'var(--accent-primary)', color: 'var(--on-accent)' }}
                          >
                            M
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mono" style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--text-muted)' }}>
                      {sess.time}
                    </div>
                    <div
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 9.5,
                        color: 'var(--text-secondary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {sess.room}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      </div>

      {agendaDays.length > 0 && (
      <section className="timetable-agenda" aria-label="Day-by-day agenda view">
        {agendaDays.map(({ day: d, sessions }) => {
          return (
            <section key={d} className="timetable-agenda__day">
              <h4 className="timetable-agenda__heading">{d}</h4>
              <ul className="timetable-agenda__list">
                {sessions.map((sess, i) => (
                  <li
                    key={`${sess.course.id}-${i}`}
                    className="timetable-agenda__item"
                    style={{
                      borderLeftColor: getModuleColor(creditModule(sess.course)),
                      outline: hasTightTransfer(sess) ? '2px dashed var(--warn)' : undefined,
                      outlineOffset: hasTightTransfer(sess) ? '-2px' : undefined,
                    }}
                  >
                    <div className="timetable-agenda__row">
                      <div className="mono timetable-agenda__time">{sess.time}</div>
                      <button
                        type="button"
                        className="tt-session__ics"
                        aria-label={`Download calendar for ${courseFullLabel(sess.course)}`}
                        title="Download .ics for this course"
                        onClick={() => onExportCourse(sess.course.id)}
                      >
                        <Download size={12} strokeWidth={2.25} aria-hidden />
                      </button>
                    </div>
                    {onShowDetails ? (
                      <button
                        type="button"
                        className="timetable-agenda__details"
                        onClick={() => onShowDetails(sess.course)}
                        aria-label={`Details for ${courseFullLabel(sess.course)}`}
                      >
                        <span className="timetable-agenda__code">{displayCode(sess.course)}</span>
                        {sessionKindLabel(sess.kind) && (
                          <span className="tt-kind">{sessionKindLabel(sess.kind)}</span>
                        )}
                        <span className="timetable-agenda__title">{sess.course.title}</span>
                        <span className="timetable-agenda__room">{sess.room}</span>
                        <span className="timetable-agenda__hint">Tap for details</span>
                      </button>
                    ) : (
                      <>
                        <div className="timetable-agenda__code">
                          {displayCode(sess.course)}
                          {sessionKindLabel(sess.kind) && (
                            <span className="tt-kind">{sessionKindLabel(sess.kind)}</span>
                          )}
                        </div>
                        <div className="timetable-agenda__title">{sess.course.title}</div>
                        <div className="timetable-agenda__room">{sess.room}</div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </section>
      )}

      {(() => {
        if (unscheduledCourses.length === 0) return null;
        return (
        <div
          style={{
            marginTop: '24px',
            background: 'var(--bg-secondary)',
            padding: '16px',
            borderRadius: '12px',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <h3
            style={{
              margin: '0 0 12px 0',
              fontSize: 16,
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <BookOpen size={16} color="var(--accent-primary)" />
            Unscheduled courses ({unscheduledCourses.length}) — no fixed timetable; learning contracts &amp; thesis are
            remote-friendly
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {unscheduledCourses.map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span className="module-dot" style={{ background: getModuleColor(creditModule(c)) }} />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{courseFullLabel(c)}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {displayCode(c)} · {c.cp} CP · {creditModule(c)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        );
      })()}
      </>}
    </div>
  );
}
