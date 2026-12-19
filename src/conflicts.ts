import { DEFAULT_START_TERM, type StartTerm } from './semesterCalendar.ts';
import type { Course, ScheduleSession, SemesterId } from './types';
import { addDays, parseIsoDate, sessionExportRange, teachingBreakOn, toIsoDate } from './scheduleDates.ts';
import { parseClockRange } from './time.ts';

export type TimedSession = ScheduleSession & {
  course: Course;
  start: number;
  end: number;
};

export function parseTimeRange(timeStr: string): { start: number; end: number } | null {
  const range = parseClockRange(timeStr);
  return range ? { start: range.start, end: range.end } : null;
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && a.end > b.start;
}

/**
 * Greedy interval graph coloring: assign columns so overlapping sessions
 * never share a column. Returns colIndex and colCount per session (same order as input).
 */
export function assignColumns(sessions: TimedSession[]): Array<{ colIndex: number; colCount: number }> {
  if (sessions.length === 0) return [];

  const indexed = sessions.map((s, i) => ({ s, i }));
  indexed.sort((a, b) => {
    if (a.s.start !== b.s.start) return a.s.start - b.s.start;
    if (a.s.end !== b.s.end) return a.s.end - b.s.end;
    return a.s.course.title.localeCompare(b.s.course.title);
  });

  const colOf: number[] = new Array(sessions.length).fill(0);
  const active: Array<{ end: number; col: number }> = [];

  for (const { s, i } of indexed) {
    for (let k = active.length - 1; k >= 0; k--) {
      if (active[k].end <= s.start) active.splice(k, 1);
    }
    const used = new Set(active.map((a) => a.col));
    let col = 0;
    while (used.has(col)) col += 1;
    colOf[i] = col;
    active.push({ end: s.end, col });
  }

  // Per connected-overlap component, colCount = max(col)+1 among members
  const n = sessions.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    if (parent[x] !== x) parent[x] = find(parent[x]);
    return parent[x];
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (overlaps(sessions[i], sessions[j])) union(i, j);
    }
  }

  const maxColByRoot = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    maxColByRoot.set(r, Math.max(maxColByRoot.get(r) ?? 0, colOf[i]));
  }

  return sessions.map((_, i) => ({
    colIndex: colOf[i],
    colCount: (maxColByRoot.get(find(i)) ?? 0) + 1,
  }));
}

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as const;
export const WEEKEND_DAYS: readonly string[] = ['Saturday', 'Sunday'];
const MEETING_DAYS: readonly string[] = [...WEEKDAYS, ...WEEKEND_DAYS];

type SessionWindow = { start: Date | null; until: Date | null };

function meetingWindow(session: ScheduleSession, semester?: SemesterId, startTerm?: StartTerm): SessionWindow | null {
  if (semester) {
    // Like calendar export, an explicitly dated slot is not a meeting on a published break.
    if (session.from && session.from === session.until && teachingBreakOn(session.from)) return null;
    return sessionExportRange(session, semester, startTerm);
  }
  const start = parseIsoDate(session.from);
  const until = parseIsoDate(session.until);
  return start && until && start > until ? null : { start, until };
}

/** The actual scheduled weekday, not any overlap with the Monday–Sunday window. */
export function sessionMeetsInWeek(session: ScheduleSession, weekMonday: Date, semester?: SemesterId, startTerm: StartTerm = DEFAULT_START_TERM): boolean {
  const day = MEETING_DAYS.indexOf(session.day);
  if (day < 0) return false;
  if (!semester && !parseIsoDate(session.from) && !parseIsoDate(session.until)) return true;
  const date = addDays(weekMonday, day);
  const window = meetingWindow(session, semester, startTerm);
  return window !== null && (!window.start || date >= window.start) && (!window.until || date <= window.until);
}

function maxStart(a: Date | null, b: Date | null): Date | null {
  return a && b ? (a >= b ? a : b) : a ?? b;
}

function minEnd(a: Date | null, b: Date | null): Date | null {
  return a && b ? (a <= b ? a : b) : a ?? b;
}

function firstMeeting(start: Date, weekday: number): Date {
  return addDays(start, (weekday - start.getDay() + 7) % 7);
}

function lastMeeting(until: Date, weekday: number): Date {
  return addDays(until, -((until.getDay() - weekday + 7) % 7));
}

export function collectDaySessions(
  courses: Course[],
  day: string,
  weekMonday?: Date | null,
  semester?: SemesterId,
  startTerm?: StartTerm,
): TimedSession[] {
  const out: TimedSession[] = [];
  for (const course of courses) {
    // Synthetic contracts/thesis have empty schedule → naturally excluded, no clash
    for (const sess of course.schedule || []) {
      if (sess.day !== day) continue;
      if (weekMonday && !sessionMeetsInWeek(sess, weekMonday, semester, startTerm)) continue;
      const range = parseTimeRange(sess.time);
      if (!range) continue;
      // Include sessions even outside 08–19 so they appear in conflict reports
      out.push({ ...sess, course, start: range.start, end: range.end });
    }
  }
  return out;
}

export type ConflictPair = {
  day: string;
  timeA: string;
  timeB: string;
  courseA: Course;
  courseB: Course;
  dateWindow: { from: string; until: string } | null;
};

export function formatConflictWindow(window: ConflictPair['dateWindow']): string | null {
  if (!window) return null;
  const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
  const from = parseIsoDate(window.from);
  const until = parseIsoDate(window.until);
  if (!from || !until) return null;
  return window.from === window.until ? format.format(from) : `${format.format(from)} – ${format.format(until)}`;
}

export function findConflicts(
  courses: Course[],
  semester?: SemesterId,
  weekMonday?: Date,
  allSessionPairs = false,
  startTerm?: StartTerm,
): ConflictPair[] {
  const pairs: ConflictPair[] = [];
  const seen = new Set<string>();

  const plannedDays = new Set(courses.flatMap((course) => (course.schedule ?? []).map((session) => session.day)));
  for (const [index, day] of MEETING_DAYS.entries()) {
    if (!plannedDays.has(day)) continue;
    const sessions = collectDaySessions(courses, day, weekMonday, semester, startTerm);
    const weekday = (index + 1) % 7; // Date: Sunday is 0.
    const windows = sessions.map((session) => meetingWindow(session, semester, startTerm));
    for (let i = 0; i < sessions.length; i++) {
      for (let j = i + 1; j < sessions.length; j++) {
        const a = sessions[i];
        const b = sessions[j];
        // Two blocks of the same course (e.g. before and after a break) are not a clash.
        if (a.course.id === b.course.id) continue;
        const aWindow = windows[i];
        const bWindow = windows[j];
        if (!overlaps(a, b) || !aWindow || !bWindow) continue;

        const start = maxStart(aWindow.start, bWindow.start);
        const until = minEnd(aWindow.until, bWindow.until);
        const first = start && firstMeeting(start, weekday);
        const last = until && lastMeeting(until, weekday);
        if (first && last && first > last) continue;

        const key = [a.course.id, b.course.id, day].sort().join('|');
        if (!allSessionPairs && seen.has(key)) continue;
        seen.add(key);
        const hasDate = parseIsoDate(a.from) || parseIsoDate(a.until) || parseIsoDate(b.from) || parseIsoDate(b.until);
        pairs.push({
          day,
          timeA: a.time,
          timeB: b.time,
          courseA: a.course,
          courseB: b.course,
          dateWindow: hasDate && first && last ? { from: toIsoDate(first), until: toIsoDate(last) } : null,
        });
      }
    }
  }
  return pairs;
}

export function isMandatoryAttendance(course: Course): boolean {
  const exam = (course.exam || '').toLowerCase();
  const title = (course.title || '').toLowerCase();
  const when = (course.when || '').toLowerCase();
  // Learning contracts / thesis are not fixed physical attendance
  if (when.includes('learning contract')) return false;
  if (title.includes('thesis')) return false;
  // Explicit optional language (e.g. Sci Comp lecture exercises "warmly recommended")
  if (
    exam.includes('not mandatory') ||
    exam.includes('warmly recommended') ||
    exam.includes('not compulsory')
  ) {
    // Still mandatory if the course itself is graded via continuous assessment / practical
    // and is not the pure "lecture exam" path — practicals stay mandatory.
    if (title.includes('practical') || when.includes('practical')) return true;
  }
  if (title.includes('practical') || title.includes('seminar')) return true;
  if (title.includes('practical course')) return true;
  // Any continuous-assessment / participation course with a schedule is attendance-sensitive
  if (
    exam.includes('continuous') ||
    exam.includes('active') ||
    exam.includes('participation') ||
    exam.includes('homework') ||
    exam.includes('project') ||
    exam.includes('presentation')
  ) {
    return true;
  }
  // Scheduled lectures with a final exam still occupy the slot — treat as mandatory for clash UI
  if ((course.schedule || []).length > 0 && (exam.includes('exam') || exam.includes('examen'))) {
    return true;
  }
  return false;
}

/** True when both courses look attendance-sensitive (used to highlight hard clashes). */
export function isHardClash(a: Course, b: Course): boolean {
  return isMandatoryAttendance(a) && isMandatoryAttendance(b);
}
