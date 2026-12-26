import { weeklyContactHours, CONTACT_DAYS } from './contactHours';
import { findConflicts, sessionMeetsInWeek } from './conflicts';
import { addDays, mondayOfWeek, parseIsoDate, toIsoDate } from './scheduleDates';
import { semesterPeriod, type StartTerm } from './semesterCalendar';
import { parseClockRange } from './time';
import type { Course, SemesterId } from './types';

/** Read-only summaries for lecture weeks and explicit extra meeting weeks.
 * Same contact-minute and clash models as the planner; no new date guesses.
 */
export function semesterWeekOverview(courses: Course[], semester: SemesterId, startTerm: StartTerm) {
  const period = semesterPeriod(semester, startTerm);
  const from = parseIsoDate(period.from ?? undefined);
  const until = parseIsoDate(period.until ?? undefined);
  if (!from || !until) return null;

  const incomplete = new Set<Course>();
  const scheduled = new Set<Course>();
  const rows: { monday: Date; date: string; minutes: number; clashes: number; estimated: boolean; outsideTeaching: boolean }[] = [];
  const firstMonday = mondayOfWeek(from);
  const weeks = new Set<number>();
  for (let monday = firstMonday; monday <= until; monday = addDays(monday, 7)) weeks.add(+monday);
  for (const course of courses) {
    if (course.scheduleStatus === 'contract' || course.scheduleStatus === 'thesis' || course.scheduleStatus === 'unknown' ||
        !course.schedule?.length || course.schedule.some(session => !CONTACT_DAYS.includes(session.day) || !parseClockRange(session.time))) {
      incomplete.add(course);
    }
    // Only exact, valid meetings in this academic term can extend the
    // published lecture window. Reuse the timetable's weekday/term guard.
    for (const session of course.schedule ?? []) {
      const date = parseIsoDate(session.from);
      if (!date || session.from !== session.until || !parseClockRange(session.time)) continue;
      const monday = mondayOfWeek(date);
      if (sessionMeetsInWeek(session, monday, semester, startTerm)) weeks.add(+monday);
    }
  }
  for (const timestamp of [...weeks].sort((a, b) => a - b)) {
    const monday = new Date(timestamp);
    const active = courses.flatMap(course => (course.schedule ?? [])
      .filter(session => CONTACT_DAYS.includes(session.day) && !!parseClockRange(session.time) &&
        sessionMeetsInWeek(session, monday, semester, startTerm))
      .map(session => ({ course, session })));
    for (const { course } of active) scheduled.add(course);
    rows.push({
      monday,
      date: toIsoDate(monday),
      minutes: weeklyContactHours(courses, monday, semester, startTerm).totalMinutes,
      clashes: findConflicts(courses, semester, monday, false, startTerm).length,
      estimated: active.some(({ session }) => !parseIsoDate(session.from) || !parseIsoDate(session.until)),
      outsideTeaching: monday < firstMonday || monday > until,
    });
  }
  for (const course of courses) if (!scheduled.has(course)) incomplete.add(course);
  return {
    rows,
    clashWeeks: rows.filter(row => row.clashes > 0).length,
    firstClash: rows.find(row => row.clashes > 0)?.date,
    peakMinutes: Math.max(0, ...rows.map(row => row.minutes)),
    estimated: rows.some(row => row.estimated),
    incomplete: [...incomplete],
  };
}
