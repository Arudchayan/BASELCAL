import { parseClockRange } from './time';
import type { Course, ScheduleSession } from './types';

type TimetableCourse = Pick<Course, 'id' | 'url' | 'schedule' | 'scheduleStatus' | 'provenance'>;
type Slot = Pick<ScheduleSession, 'day' | 'time' | 'room' | 'from' | 'until'>;
export type TimetableSnapshot = { section: string; listing: string; slots: Slot[] };
export type SavedTimetable = TimetableSnapshot & { title: string; savedOn: string };

export const timetableStorageKey = (programmeId: string) => `basel-timetable-baseline-v1:${programmeId}`;

export function officialTimetableLink(url: string | undefined): string | null {
  try {
    const parsed = new URL(url ?? '');
    const id = parsed.searchParams.get('id');
    if (parsed.origin !== 'https://vorlesungsverzeichnis.unibas.ch' ||
        !id || !/^\d+$/.test(id) || parsed.username || parsed.password ||
        !/^\/(en|de)\/course-directory\/?$/.test(parsed.pathname)) return null;
    return `https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=${id}`;
  } catch {
    return null;
  }
}

function normalizeSlots(rows: unknown): Slot[] | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const slots: Slot[] = [];
  const date = (v: unknown) => v === undefined || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v));
  for (const row of rows) {
    if (!row || typeof row.day !== 'string' || typeof row.room !== 'string' ||
        !date(row.from) || !date(row.until)) return null;
    const day = row.day.trim();
    const room = row.room.trim().replace(/\s+/g, ' ');
    const clock = parseClockRange(row.time);
    if (!/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.test(day) || !clock ||
        !room || /^(?:see\s+(?:vv|course.*)|tba|tbd|unpublished|unknown|not (?:published|specified|available)|online\s*\(tba\)|[-–—?]+)$/i.test(room)) return null;
    slots.push({ day, time: `${clock.from}–${clock.to}`, room, from: row.from, until: row.until });
  }
  return slots;
}

export function timetableSnapshot(course?: TimetableCourse): TimetableSnapshot | null {
  if (!course || course.provenance?.stale || (course.scheduleStatus && course.scheduleStatus !== 'scheduled')) return null;
  const listing = officialTimetableLink(course.url);
  const slots = normalizeSlots(course.schedule);
  return listing && slots ? { section: course.id, listing, slots } : null;
}

export function readTimetableSnapshot(value: string | null): SavedTimetable | null {
  try {
    if (!value) return null;
    const parsed = JSON.parse(value);
    if (typeof parsed?.section !== 'string' || !parsed.section || typeof parsed.listing !== 'string' ||
        typeof parsed.title !== 'string' || typeof parsed.savedOn !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(parsed.savedOn)) return null;
    const listing = officialTimetableLink(parsed.listing);
    const slots = normalizeSlots(parsed.slots);
    return listing && slots ? { section: parsed.section, listing, slots, title: parsed.title, savedOn: parsed.savedOn } : null;
  } catch {
    return null;
  }
}

const slotKey = ({ day, time, room, from, until }: Slot) =>
  JSON.stringify([day, time, room.toLowerCase(), from ?? null, until ?? null]);

function unmatched(left: Slot[], right: Slot[]): Slot[] {
  const available = right.map(slotKey);
  return left.filter((slot) => {
    const i = available.indexOf(slotKey(slot));
    if (i === -1) return true;
    available.splice(i, 1);
    return false;
  });
}

export function compareTimetable(previous: TimetableSnapshot | null, current: TimetableSnapshot | null) {
  if (!current || (previous && (previous.section !== current.section || previous.listing !== current.listing))) {
    return { kind: 'unconfirmed' } as const;
  }
  if (!previous) return { kind: 'no-baseline' } as const;
  const before = unmatched(previous.slots, current.slots);
  const after = unmatched(current.slots, previous.slots);
  return before.length || after.length ? { kind: 'changed', before, after } as const : { kind: 'same' } as const;
}

export function loadSavedTimetable(programmeId: string): SavedTimetable | null {
  try {
    return readTimetableSnapshot(localStorage.getItem(timetableStorageKey(programmeId)));
  } catch {
    return null;
  }
}
