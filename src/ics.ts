import type { PlanState, SemesterId } from './types';
import { SEMESTER_IDS } from './types';
import { addDays, mondayOfWeek, parseIsoDate, semesterRange, sessionExportRange, toIsoDate } from './scheduleDates';
import { parseClockRange } from './time';
export { SEMESTER_RANGES, semesterRange, sessionExportRange } from './scheduleDates';

const DAY_TO_VEVENT: Record<string, string> = {
  Monday: 'MO',
  Tuesday: 'TU',
  Wednesday: 'WE',
  Thursday: 'TH',
  Friday: 'FR',
  Saturday: 'SA',
  Sunday: 'SU',
};

const TZID = 'Europe/Zurich';

/** Europe/Zurich DST rules (CEST last Sun Mar → CET last Sun Oct). */
const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${TZID}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

function icsStampUTC(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function icsDate(d: Date, hhmm: string): string {
  const [h, m] = hhmm.split(':');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(Number(h))}${pad(Number(m))}00`;
}

/** RFC 5545: when DTSTART uses TZID, UNTIL must be UTC. */
function icsUntilUTC(d: Date, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const y = d.getFullYear();
  const month = d.getMonth();
  const day = d.getDate();
  // Resolve Europe/Zurich offset on that calendar day via Intl (no double local TZ).
  const probe = new Date(Date.UTC(y, month, day, 12, 0, 0));
  const offsetLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: TZID,
    timeZoneName: 'shortOffset',
  })
    .formatToParts(probe)
    .find((p) => p.type === 'timeZoneName')?.value;
  const match = offsetLabel?.match(/GMT([+-])(\d+)(?::(\d+))?/i);
  const sign = match?.[1] === '-' ? -1 : 1;
  const hours = match ? Number(match[2]) : 1;
  const mins = match?.[3] ? Number(match[3]) : 0;
  const offsetMs = sign * (hours * 60 + mins) * 60 * 1000;
  const utcMs = Date.UTC(y, month, day, h, m, 0) - offsetMs;
  return icsStampUTC(new Date(utcMs));
}

const DAY_INDEX: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

function firstDateOnDay(from: Date, day: string): Date | null {
  const target = DAY_INDEX[day];
  if (target === undefined) return null;
  const d = new Date(from);
  d.setDate(d.getDate() + ((target - d.getDay() + 7) % 7));
  return d;
}

function icsEscape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export type BuildIcsOptions = {
  sems?: SemesterId[];
  /** When set, only emit events for these planned course ids. */
  courseIds?: readonly string[];
};

export function buildIcs(
  plan: PlanState,
  disclaimer: string,
  semsOrOptions: SemesterId[] | BuildIcsOptions = SEMESTER_IDS,
): string {
  return calendarFor(plan, disclaimer, semsOrOptions).content;
}

function calendarFor(plan: PlanState, disclaimer: string, semsOrOptions: SemesterId[] | BuildIcsOptions) {
  const options: BuildIcsOptions = Array.isArray(semsOrOptions)
    ? { sems: semsOrOptions }
    : semsOrOptions;
  const sems = options.sems ?? SEMESTER_IDS;
  const courseIdFilter = options.courseIds?.length ? new Set(options.courseIds) : null;
  const now = new Date();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniBasel DS Planner//Curriculum Planner//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:UniBasel DS Planner`,
    `X-WR-TIMEZONE:${TZID}`,
    ...VTIMEZONE,
  ];
  const uidSeen = new Map<string, number>();
  let events = 0;
  let omitted = 0;

  for (const sem of sems) {
    const courses = plan[sem];
    if (courses.length === 0) continue;

    for (const course of courses) {
      if (courseIdFilter && !courseIdFilter.has(course.id)) continue;
      if (!course.schedule) continue;
      for (const session of course.schedule) {
        const times = parseClockRange(session.time);
        const byDay = DAY_TO_VEVENT[session.day];
        if (!times || !byDay) continue;
        // Unlike the planning grid, a downloadable calendar must not turn an
        // undated (often historical) weekly slot into confirmed meetings.
        const range = parseIsoDate(session.from) && parseIsoDate(session.until) && sessionExportRange(session, sem);
        if (!range) { omitted++; continue; }
        const first = firstDateOnDay(range.start, session.day);
        if (!first || first > range.until) continue;
        const uidKey = `${course.id}-${byDay}-${times.from.replace(':', '')}-${times.to.replace(':', '')}`;
        const occurrence = (uidSeen.get(uidKey) ?? 0) + 1;
        uidSeen.set(uidKey, occurrence);
        events++;
        const summary = course.code === 'Learning contract' ? course.title : `${course.code} — ${course.title}`;
        lines.push(
          'BEGIN:VEVENT',
          `UID:baselcal-${uidKey}${occurrence > 1 ? `-${occurrence}` : ''}@baselcal.local`,
          `DTSTAMP:${icsStampUTC(now)}`,
          `DTSTART;TZID=${TZID}:${icsDate(first, times.from)}`,
          `DTEND;TZID=${TZID}:${icsDate(first, times.to)}`,
          `RRULE:FREQ=WEEKLY;BYDAY=${byDay};UNTIL=${icsUntilUTC(range.until, '23:59')}`,
          'SEQUENCE:0',
          `SUMMARY:${icsEscape(summary)}`,
          `LOCATION:${icsEscape(session.room || '')}`,
          `DESCRIPTION:${icsEscape(`${course.code} · ${course.cp} CP · ${sem.toUpperCase()} · ${course.module}\n${disclaimer}`)}`,
          'BEGIN:VALARM',
          'TRIGGER:-PT10M',
          'ACTION:DISPLAY',
          `DESCRIPTION:${icsEscape(summary)}`,
          'END:VALARM',
          'END:VEVENT',
        );
      }
    }
  }

  lines.push('END:VCALENDAR');
  return { content: lines.join('\r\n'), events, omitted };
}

export function downloadIcs(
  plan: PlanState,
  disclaimer: string,
  programmeId = 'plan',
  semsOrOptions?: SemesterId[] | BuildIcsOptions,
): { events: number; omitted: number } {
  const options: BuildIcsOptions = Array.isArray(semsOrOptions)
    ? { sems: semsOrOptions }
    : (semsOrOptions ?? {});
  const sems = options.sems ?? SEMESTER_IDS;
  const { content, events, omitted } = calendarFor(plan, disclaimer, { ...options, sems });
  if (events === 0) return { events, omitted };
  const blob = new Blob([content], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const scope = sems.length === 1 ? `-${sems[0]}` : '';
  const courseScope =
    options.courseIds?.length === 1
      ? `-${options.courseIds[0].replace(/[^A-Za-z0-9._-]+/g, '-')}`
      : options.courseIds && options.courseIds.length > 1
        ? `-courses`
        : '';
  a.download = `baselcal-${programmeId}-timetable${scope}${courseScope}-${new Date().toISOString().slice(0, 10)}.ics`;
  a.click();
  URL.revokeObjectURL(url);
  return { events, omitted };
}

/** Default timetable week: today if inside the semester, otherwise semester start Monday. */
export function defaultTimetableWeek(sem: SemesterId, today = new Date()): Date {
  const { start, until } = semesterRange(sem);
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (day >= start && day <= until) return mondayOfWeek(day);
  return mondayOfWeek(start);
}

export function formatWeekLabel(weekMonday: Date): string {
  const end = addDays(weekMonday, 6);
  const fmt = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  return `${fmt(weekMonday)} – ${fmt(end)}`;
}

export function weekInputValue(weekMonday: Date): string {
  return toIsoDate(weekMonday);
}
