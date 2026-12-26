import { collectDaySessions, MEETING_DAYS } from './conflicts';
import { addDays, toIsoDate } from './scheduleDates';
import type { StartTerm } from './semesterCalendar';
import type { Course, SemesterId } from './types';

export type StudyWindow = { day: string; date: string; start: number; end: number };

/** Gaps between occupied blocks of the *displayed* timetable, not availability.
 * Merge intersecting/adjacent blocks, including duplicate rooms and clashes.
 * Never invent a window before the first or after the last meeting. */
export function studyWindows(courses: Course[], week: Date, sem: SemesterId, startTerm: StartTerm): StudyWindow[] {
  const windows: StudyWindow[] = [];
  for (const [index, day] of MEETING_DAYS.entries()) {
    const sessions = collectDaySessions(courses, day, week, sem, startTerm)
      .map(s => ({ start: Math.round(s.start * 60), end: Math.round(s.end * 60) }))
      .sort((a, b) => a.start - b.start || a.end - b.end);
    if (!sessions.length) continue;
    let end = sessions[0].end;
    for (const session of sessions.slice(1)) {
      if (session.start - end >= 30) {
        windows.push({ day, date: toIsoDate(addDays(week, index)), start: end, end: session.start });
      }
      end = Math.max(end, session.end);
    }
  }
  return windows;
}

export function studyWindowClock(minutes: number): string {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}
