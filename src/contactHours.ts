import type { StartTerm } from './semesterCalendar';
import { sessionMeetsInWeek, WEEKDAYS, WEEKEND_DAYS } from './conflicts';
import { parseClockRange } from './time';
import type { Course, SemesterId } from './types';

export const CONTACT_DAYS = [...WEEKDAYS, ...WEEKEND_DAYS];

export function weeklyContactHours(courses: readonly Course[], weekMonday?: Date, semester?: SemesterId, startTerm?: StartTerm) {
  const minutesByDay = CONTACT_DAYS.map(() => 0);
  const noFixedSchedule: Course[] = [];
  const seen = new Set<string>();
  for (const course of courses) {
    let hasFixedTime = false;
    if (course.scheduleStatus !== 'contract' && course.scheduleStatus !== 'thesis' && course.scheduleStatus !== 'unknown') {
      for (const session of course.schedule ?? []) {
        const day = CONTACT_DAYS.indexOf(session.day);
        const range = parseClockRange(session.time);
        if (day < 0 || !range) continue;
        hasFixedTime = true;
        if (weekMonday && !sessionMeetsInWeek(session, weekMonday, semester, startTerm)) continue;
        const key = JSON.stringify([course.id, day, range.from, range.to]);
        if (seen.has(key)) continue;
        seen.add(key);
        minutesByDay[day] += Math.round((range.end - range.start) * 60);
      }
    }
    if (!hasFixedTime) noFixedSchedule.push(course);
  }
  return { minutesByDay, totalMinutes: minutesByDay.reduce((a, b) => a + b, 0), noFixedSchedule };
}

export function contactDuration(minutes: number): string {
  if (minutes % 30 === 0) return `${minutes / 60} h`;
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
