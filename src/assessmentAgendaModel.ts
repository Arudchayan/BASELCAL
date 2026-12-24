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
  time: string;
  room?: string;
  start: number;
  end: number;
};
type AgendaUnconfirmed = AgendaLabel & { note: string };
type Overlap = { first: AgendaSlot; second: AgendaSlot };
export type AgendaDay = { date: string; slots: AgendaSlot[]; confirmed: Overlap[]; possible: Overlap[] };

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
        if (!bounds || !parseIsoDate(slot.date) || slot.date < bounds[0] || slot.date > bounds[1] || !range) {
          unresolved = true;
          return;
        }
        const identity = JSON.stringify([slot.date, range.from, range.to, slot.room]);
        if (unique.has(identity)) return;
        unique.add(identity);
        const rows = dates.get(slot.date) ?? [];
        rows.push({ ...label, key: JSON.stringify([course.id, i, j]), assessmentKey: key, certainty: entry.certainty,
          date: slot.date, time: slot.time, room: slot.room, start: range.start, end: range.end });
        dates.set(slot.date, rows);
      });
      if (unresolved) unconfirmed.push({ ...label, note: 'One or more assessment times are unverified or outside the selected term.' });
    });
  }
  const days: AgendaDay[] = [...dates.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, slots]) => {
    slots.sort((a, b) => a.start - b.start || a.end - b.end || a.courseId.localeCompare(b.courseId) ||
      a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
    const confirmed: Overlap[] = [], possible: Overlap[] = [];
    slots.forEach((first, i) => {
      for (let j = i + 1; j < slots.length && slots[j].start < first.end; j++) {
        const second = slots[j];
        // Same assessment's alternative windows are not two obligations.
        if (first.assessmentKey === second.assessmentKey || second.end <= first.start) continue;
        const pairs = first.certainty === 'confirmed' && second.certainty === 'confirmed' ? confirmed : possible;
        pairs.push({ first, second });
      }
    });
    return { date, slots, confirmed, possible };
  });
  return { days, unconfirmed, confirmedCount: days.reduce((n, day) => n + day.confirmed.length, 0),
    possibleCount: days.reduce((n, day) => n + day.possible.length, 0) };
}
