import { DEFAULT_START_TERM, semesterPeriod, type StartTerm } from './semesterCalendar';
import type { PlanState, SemesterId } from './types';
import { SEMESTER_IDS } from './types';
import { addDays, mondayOfWeek, semesterRange, sessionExportRange, toIsoDate, parseIsoDate } from './scheduleDates';
import { parseClockRange } from './time';
export { semesterRange, sessionExportRange } from './scheduleDates';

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

/** Explicit VV dates use the academic semester, not its shorter lecture window. */
function academicTermContains(iso: string, period: ReturnType<typeof semesterPeriod>): boolean {
  if (period.provisional) return false;
  // The published Basel academic semesters run Feb–Jul and Aug–Jan.
  const year = Number(period.term.split('-')[1]);
  return period.season === 'spring'
    ? iso >= `${year}-02-01` && iso <= `${year}-07-31`
    : iso >= `${year}-08-01` && iso <= `${year + 1}-01-31`;
}

function icsEscape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export type BuildIcsOptions = {
  sems?: SemesterId[];
  startTerm?: StartTerm;
  /** When set, only emit events for these planned course ids. */
  courseIds?: readonly string[];
};

type PreviewCourse = { id: string; label: string; dates: string[]; estimated: boolean };
type OmittedSlot = { label: string; reason: string };
export type CalendarPreview = {
  ics: string;
  courses: PreviewCourse[];
  omitted: OmittedSlot[];
  breaks: string[];
  count: number;
  first?: string;
  last?: string;
};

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

function renderCalendar(
  plan: PlanState,
  disclaimer: string,
  semsOrOptions: SemesterId[] | BuildIcsOptions,
  reviewed: boolean,
): CalendarPreview {
  const options: BuildIcsOptions = Array.isArray(semsOrOptions)
    ? { sems: semsOrOptions }
    : semsOrOptions;
  const sems = options.sems ?? SEMESTER_IDS;
  const startTerm = options.startTerm ?? DEFAULT_START_TERM;
  const provisional = sems.filter(sem => semesterPeriod(sem, startTerm).provisional);
  const courseIdFilter = options.courseIds?.length ? new Set(options.courseIds) : null;
  const now = new Date();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniBasel DS Planner//Curriculum Planner//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:UniBasel DS Planner`,
    `X-WR-TIMEZONE:${TZID}`,
    ...(startTerm === DEFAULT_START_TERM ? [] : [
      `X-BASELCAL-START-TERM:${startTerm}`,
      'X-BASELCAL-SCHEDULE:Planning estimate; verify course meetings with the official listing',
    ]),
    ...(provisional.length ? [`X-BASELCAL-PROVISIONAL:${provisional.map(sem => semesterPeriod(sem, startTerm).term).join(',')}; unpublished periods omitted`] : []),
    ...VTIMEZONE,
  ];
  const uidSeen = new Map<string, number>();
  const courses: PreviewCourse[] = [];
  const omitted: OmittedSlot[] = [];
  const breaks = new Set<string>();

  for (const sem of sems) {
    const scheduledCourses = plan[sem];
    if (scheduledCourses.length === 0) continue;

    const period = semesterPeriod(sem, startTerm);
    for (const course of scheduledCourses) {
      if (courseIdFilter && !courseIdFilter.has(course.id)) continue;
      const label = course.code === 'Learning contract' ? course.title : `${course.code} — ${course.title}`;
      const entry: PreviewCourse = { id: `${sem}-${course.id}`, label, dates: [], estimated: false };
      if (reviewed && !course.schedule?.length) omitted.push({ label, reason: 'No dated timetable slots' });
      for (const session of course.schedule ?? []) {
        const omit = (reason: string) => {
          if (reviewed) omitted.push({ label: `${label} · ${session.day} ${session.time}`, reason });
        };
        const times = parseClockRange(session.time);
        const byDay = DAY_TO_VEVENT[session.day];
        if (!times || !byDay) { omit('Invalid weekday or time'); continue; }
        const from = parseIsoDate(session.from);
        const until = parseIsoDate(session.until);
        if (reviewed && (!from || !until)) { omit('Meeting date range is not confirmed'); continue; }
        const oneOff = from && session.from === session.until ? from : null;
        const range = oneOff
          ? (academicTermContains(toIsoDate(oneOff), period) ? { start: oneOff, until: oneOff } : null)
          : sessionExportRange(session, sem, startTerm);
        if (!range) {
          omit(period.provisional ? 'Semester dates are unpublished' : 'Outside the selected semester');
          continue;
        }
        const first = firstDateOnDay(range.start, session.day);
        if (!first || first > range.until) { omit('No meeting in the selected semester'); continue; }
        const included: string[] = [];
        const excluded: Date[] = [];
        if (reviewed || oneOff) {
          for (let day = first; day <= range.until; day = addDays(day, 7)) {
            const iso = toIsoDate(day);
            const closure = BREAKS.find(breakPeriod => iso >= breakPeriod.from && iso <= breakPeriod.until);
            if (closure) {
              excluded.push(day);
              breaks.add(`${iso} · ${closure.label}`);
            } else included.push(iso);
          }
          if (!included.length) { omit('All meetings fall in a teaching break'); continue; }
          if (reviewed) {
            entry.dates.push(...included);
            entry.estimated ||= !oneOff;
          }
        }
        const uidKey = `${startTerm === DEFAULT_START_TERM ? '' : startTerm + '-'}${course.id}-${byDay}-${times.from.replace(':', '')}-${times.to.replace(':', '')}`;
        const occurrence = (uidSeen.get(uidKey) ?? 0) + 1;
        uidSeen.set(uidKey, occurrence);
        const summary = label;
        lines.push(
          'BEGIN:VEVENT',
          `UID:baselcal-${uidKey}${occurrence > 1 ? `-${occurrence}` : ''}@baselcal.local`,
          `DTSTAMP:${icsStampUTC(now)}`,
          `DTSTART;TZID=${TZID}:${icsDate(first, times.from)}`,
          `DTEND;TZID=${TZID}:${icsDate(first, times.to)}`,
          ...(oneOff ? [] : [`RRULE:FREQ=WEEKLY;BYDAY=${byDay};UNTIL=${icsUntilUTC(range.until, '23:59')}`]),
          ...(excluded.length ? [`EXDATE;TZID=${TZID}:${excluded.map(day => icsDate(day, times.from)).join(',')}`] : []),
          'SEQUENCE:0',
          `SUMMARY:${icsEscape(summary)}`,
          `LOCATION:${icsEscape(session.room || '')}`,
          `DESCRIPTION:${icsEscape(`${course.code} · ${course.cp} CP · ${sem.toUpperCase()} · ${course.module}\n${disclaimer}${startTerm === DEFAULT_START_TERM ? '' : '\nPlanning estimate; confirm this course meeting in the official listing.'}`)}`,
          'BEGIN:VALARM',
          'TRIGGER:-PT10M',
          'ACTION:DISPLAY',
          `DESCRIPTION:${icsEscape(summary)}`,
          'END:VALARM',
          'END:VEVENT',
        );
      }
      if (entry.dates.length) courses.push({ ...entry, dates: entry.dates.sort() });
    }
  }

  lines.push('END:VCALENDAR');
  const dates = courses.flatMap(course => course.dates).sort();
  return { ics: lines.join('\r\n'), courses, omitted, breaks: [...breaks].sort(),
    count: dates.length, first: dates[0], last: dates.at(-1) };
}

/** Legacy serializer for existing callers. Interactive exports use the reviewed snapshot below. */
export function buildIcs(plan: PlanState, disclaimer: string, options: SemesterId[] | BuildIcsOptions = SEMESTER_IDS): string {
  return renderCalendar(plan, disclaimer, options, false).ics;
}

export function previewCalendar(plan: PlanState, disclaimer: string, options: BuildIcsOptions): CalendarPreview {
  return renderCalendar(plan, disclaimer, options, true);
}

export function downloadIcs(
  ics: string,
  programmeId = 'plan',
  semsOrOptions?: SemesterId[] | BuildIcsOptions,
): void {
  const options: BuildIcsOptions = Array.isArray(semsOrOptions)
    ? { sems: semsOrOptions }
    : (semsOrOptions ?? {});
  const sems = options.sems ?? SEMESTER_IDS;
  const blob = new Blob([ics], {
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
}

/** Default timetable week: today if inside the semester, otherwise semester start Monday. */
export function defaultTimetableWeek(sem: SemesterId, today = new Date(), startTerm?: StartTerm): Date {
  const period = semesterRange(sem, startTerm);
  if (!period) return mondayOfWeek(today);
  const { start, until } = period;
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
