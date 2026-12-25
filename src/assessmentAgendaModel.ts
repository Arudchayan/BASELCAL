import type { assessmentsFor } from './assessments';
import { parseIsoDate } from './scheduleDates';
import { parseClockRange } from './time';

type Listing = ReturnType<typeof assessmentsFor>;
export type AgendaCourse = { id: string; title: string; entries: Listing['entries'] };
type AgendaLabel = { courseId: string; courseTitle: string; label: string; key: string };
export type AgendaSlot = AgendaLabel & {
  assessmentKey: string;
  certainty: 'confirmed' | 'expected' | 'window';
  date: string;
  room?: string;
} & ({ time: string; start: number; end: number } | { time: null; start: null; end: null });
type AgendaUnconfirmed = AgendaLabel & { note: string };
type Overlap = { first: AgendaSlot; second: AgendaSlot };
type TimedSlot = Extract<AgendaSlot, { time: string }>;
export type AgendaDay = { date: string; slots: AgendaSlot[]; confirmed: Overlap[]; possible: Overlap[]; unknown: Overlap[] };

/** Assessment terms cover the academic semester, not just its teaching weeks. */
function termBounds(term: string): [string, string] | null {
  const m = /^(spring|fall)-(\d{4})$/.exec(term);
  if (!m) return null;
  return m[1] === 'spring' ? [`${m[2]}-02-01`, `${m[2]}-07-31`] :
    [`${m[2]}-08-01`, `${Number(m[2]) + 1}-01-31`];
}

/** Read-only chronological view of structured assessment records. Never infer an appointment from prose. */
export function assessmentAgenda(courses: readonly AgendaCourse[], term: string) {
  const bounds = termBounds(term);
  const dates = new Map<string, AgendaSlot[]>();
  const unconfirmed: AgendaUnconfirmed[] = [];
  const seen = new Set<string>();
  for (const course of courses) {
    if (seen.has(course.id)) continue;
    seen.add(course.id);
    course.entries.forEach((entry, i) => {
      const key = JSON.stringify([course.id, i]);
      const label = { courseId: course.id, courseTitle: course.title, label: entry.label, key };
      if (entry.certainty === 'unconfirmed') {
        unconfirmed.push({ ...label, note: entry.note });
        return;
      }
      let unresolved = !entry.slots.length;
      const unique = new Set<string>();
      entry.slots.forEach((slot, j) => {
        const range = parseClockRange(slot.time);
        if (!bounds || !parseIsoDate(slot.date) || slot.date < bounds[0] || slot.date > bounds[1] || (slot.time !== null && !range)) {
          unresolved = true;
          return;
        }
        const identity = JSON.stringify([slot.date, range?.from, range?.to, slot.room]);
        if (unique.has(identity)) return;
        unique.add(identity);
        const rows = dates.get(slot.date) ?? [];
        rows.push({ ...label, key: JSON.stringify([course.id, i, j]), assessmentKey: key, certainty: entry.certainty,
          date: slot.date, room: slot.room, ...(slot.time !== null && range
            ? { time: slot.time, start: range.start, end: range.end }
            : { time: null, start: null, end: null }) });
        dates.set(slot.date, rows);
      });
      if (unresolved) unconfirmed.push({ ...label, note: 'One or more assessment times are unverified or outside the selected term.' });
    });
  }
  const days: AgendaDay[] = [...dates.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, slots]) => {
    slots.sort((a, b) => (a.start ?? 24) - (b.start ?? 24) || (a.end ?? 24) - (b.end ?? 24) || a.courseId.localeCompare(b.courseId) ||
      a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
    const confirmed: Overlap[] = [], possible: Overlap[] = [], unknown: Overlap[] = [];
    const timed = slots.filter((slot): slot is TimedSlot => slot.time !== null);
    timed.forEach((first, i) => {
      for (let j = i + 1; j < timed.length && timed[j].start < first.end; j++) {
        const second = timed[j];
        // Same assessment's alternative windows are not two obligations.
        if (first.assessmentKey === second.assessmentKey || second.end <= first.start) continue;
        const pairs = first.certainty === 'confirmed' && second.certainty === 'confirmed' ? confirmed : possible;
        pairs.push({ first, second });
      }
    });
    // Compare distinct assessment identities once per date, not alternative time rows.
    const pairs = new Set<string>();
    slots.forEach((first, i) => {
      for (const second of slots.slice(i + 1)) {
        if ((first.time !== null && second.time !== null) || first.assessmentKey === second.assessmentKey) continue;
        const pair = JSON.stringify([first.assessmentKey, second.assessmentKey].sort());
        if (pairs.has(pair)) continue;
        pairs.add(pair);
        unknown.push({ first, second });
      }
    });
    return { date, slots, confirmed, possible, unknown };
  });
  return { days, unconfirmed, confirmedCount: days.reduce((n, day) => n + day.confirmed.length, 0),
    possibleCount: days.reduce((n, day) => n + day.possible.length, 0) };
}
