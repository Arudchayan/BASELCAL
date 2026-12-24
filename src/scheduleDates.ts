import { semesterPeriod, DEFAULT_START_TERM, type StartTerm } from './semesterCalendar.ts';
import type { ScheduleSession, SemesterId } from './types';

export function parseIsoDate(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

/** `dd.mm.yyyy` → `yyyy-mm-dd` */
export function deDateToIso(value: string): string | null {
  const match = value.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const iso = `${yyyy}-${mm}-${dd}`;
  return parseIsoDate(iso) ? iso : null;
}

export function mondayOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + offset);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** True when the Monday–Sunday week overlaps the session’s [from, until] (inclusive). Missing bounds = always on. */
export function sessionActiveInWeek(session: ScheduleSession, weekMonday: Date): boolean {
  const weekEnd = addDays(weekMonday, 6);
  const from = parseIsoDate(session.from);
  const until = parseIsoDate(session.until);
  if (from && weekEnd < from) return false;
  if (until && weekMonday > until) return false;
  return true;
}


type Range = { start: Date; until: Date };

export function semesterRange(sem: SemesterId, startTerm: StartTerm = DEFAULT_START_TERM): Range | null {
  const period = semesterPeriod(sem, startTerm);
  const start = parseIsoDate(period.from ?? undefined), until = parseIsoDate(period.until ?? undefined);
  return start && until ? { start, until } : null;
}

function maxDate(a: Date, b: Date): Date {
  return a.getTime() >= b.getTime() ? a : b;
}

function minDate(a: Date, b: Date): Date {
  return a.getTime() <= b.getTime() ? a : b;
}

// Published lecture-free periods and one-day closures:
// https://www.unibas.ch/en/Studies/In-My-Studies/Dates-Events/Semester-Dates.html
// https://www.unibas.ch/en/Studies/Before-My-Studies/Dates-Events/No-Lectures.html
const BREAKS = [
  ['2026-11-27', '2026-11-27', 'Dies Academicus'],
  ['2026-12-21', '2027-01-01', 'Christmas break'],
  ['2027-03-25', '2027-04-02', 'Easter break'],
  ['2027-05-06', '2027-05-06', 'Ascension Day'],
  ['2027-05-07', '2027-05-07', 'Friday after Ascension Day'],
  ['2027-05-17', '2027-05-17', 'Whit Monday'],
  ['2027-12-27', '2027-12-31', 'Christmas break'],
  ['2028-03-06', '2028-03-10', 'Basel Carnival'],
  ['2028-04-13', '2028-04-17', 'Easter break'],
  ['2028-12-25', '2029-01-01', 'Christmas break'],
  ['2029-03-29', '2029-04-02', 'Easter break'],
  ['2029-12-24', '2030-01-01', 'Christmas break'],
  ['2030-03-11', '2030-03-15', 'Basel Carnival'],
  ['2030-04-18', '2030-04-22', 'Easter break'],
  ['2030-12-23', '2031-01-01', 'Christmas break'],
  ['2031-03-03', '2031-03-07', 'Basel Carnival'],
  ['2031-04-10', '2031-04-14', 'Easter break'],
  ['2031-12-22', '2032-01-01', 'Christmas break'],
  ['2032-03-25', '2032-03-29', 'Easter break'],
].map(([from, until, label]) => ({ from, until, label }));

export function teachingBreakOn(iso: string): string | undefined {
  return BREAKS.find(period => iso >= period.from && iso <= period.until)?.label;
}

/** Explicit VV dates use the academic semester, not its shorter lecture window. */
function academicTermContains(iso: string, period: ReturnType<typeof semesterPeriod>): boolean {
  if (period.provisional) return false;
  // The published Basel academic semesters run Feb–Jul and Aug–Jan.
  const year = Number(period.term.split('-')[1]);
  return period.season === 'spring'
    ? iso >= `${year}-02-01` && iso <= `${year}-07-31`
    : iso >= `${year}-08-01` && iso <= `${year + 1}-01-31`;
}

/** Explicit one-offs use the academic term; recurring windows use lecture dates. */
export function sessionExportRange(
  session: ScheduleSession,
  sem: SemesterId,
  startTerm?: StartTerm,
): { start: Date; until: Date } | null {
  const fromDate = parseIsoDate(session.from);
  if (fromDate && session.from === session.until) {
    return academicTermContains(toIsoDate(fromDate), semesterPeriod(sem, startTerm))
      ? { start: fromDate, until: fromDate }
      : null;
  }
  const period = semesterRange(sem, startTerm);
  if (!period) return null;
  const { start: semStart, until: semUntil } = period;
  const from = fromDate ?? semStart;
  const until = parseIsoDate(session.until) ?? semUntil;
  const start = maxDate(semStart, from);
  const end = minDate(semUntil, until);
  if (end < start) return null;
  return { start, until: end };
}
