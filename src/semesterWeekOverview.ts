import { weeklyContactHours, CONTACT_DAYS } from './contactHours';
import { findConflicts, sessionMeetsInWeek } from './conflicts';
import { addDays, mondayOfWeek, parseIsoDate, toIsoDate } from './scheduleDates';
import { semesterPeriod, type StartTerm } from './semesterCalendar';
import { parseClockRange } from './time';
import type { Course, SemesterId } from './types';

/** Read-only weekly summaries for the published lecture window.
 * Same contact-minute and clash models as the planner; no new date guesses.
 */
export function semesterWeekOverview(courses: Course[], semester: SemesterId, startTerm: StartTerm) {
  const period = semesterPeriod(semester, startTerm);
  const from = parseIsoDate(period.from ?? undefined);
  const until = parseIsoDate(period.until ?? undefined);
  if (!from || !until) return null;

  const incomplete = new Set<Course>();
  const scheduled = new Set<Course>();
  const rows: { monday: Date; date: string; minutes: number; clashes: number; estimated: boolean }[] = [];
  for (const course of courses) {
    if (course.scheduleStatus === 'contract' || course.scheduleStatus === 'thesis' || course.scheduleStatus === 'unknown' ||
        !course.schedule?.length || course.schedule.some(session => !CONTACT_DAYS.includes(session.day) || !parseClockRange(session.time))) {
      incomplete.add(course);
    }
  }
  for (let monday = mondayOfWeek(from); monday <= until; monday = addDays(monday, 7)) {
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
