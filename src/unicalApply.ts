/**
 * Applying resolved UniCal schedules to matched courses. Only the (lazy)
 * UniCal import dialog uses this, so it lives apart from unical.ts, which
 * startup code imports for parsing shared plan links.
 */
import type { Course, ScheduleSession } from './types';
import {
  extractVvIdFromCourseUrl,
  normalizeEventId,
  type UnicalResolvedEvent,
  type UnicalResolvedSession,
} from './unical';

/**
 * Merge UniCal date blocks onto catalog sessions (matched by day+time).
 *
 * UniCal can list the same weekly slot more than once with different date
 * blocks (e.g. a break mid-term). Blocks for the same slot and room that
 * overlap are combined into one, so no date is emitted twice; blocks separated
 * by a gap, or in a different room, stay separate sessions. The earliest
 * block dates the catalog session and each further block becomes its own
 * session. A block without a room keeps the catalog room. Blocks are sorted
 * first so the result does not depend on UniCal's order.
 */
export function mergeResolvedSchedule(
  catalog: ScheduleSession[] | undefined,
  resolved: UnicalResolvedSession[],
): ScheduleSession[] {
  const base = (catalog || []).map((s) => ({ ...s }));
  if (resolved.length === 0) return base;

  const normTime = (t: string) => t.replace(/\s*[-–—]\s*/g, '-').replace(/\s+/g, '');
  const slotKey = (s: { day: string; time: string }) => `${s.day}|${normTime(s.time)}`;
  const catalogSessions = [...base];
  const template = (res: UnicalResolvedSession) => catalogSessions.find((s) => slotKey(s) === slotKey(res));

  // Effective room: UniCal's if given, otherwise the catalog room for that slot.
  const blocks = resolved
    .map((res) => ({ res, room: res.room || template(res)?.room || '', from: res.from, until: res.until }))
    .sort((x, y) =>
      `${slotKey(x.res)}|${x.room}|${x.from}|${x.until}`.localeCompare(`${slotKey(y.res)}|${y.room}|${y.from}|${y.until}`),
    );

  // Combine overlapping blocks of the same slot and room (ISO dates compare as strings).
  const combined: typeof blocks = [];
  for (const block of blocks) {
    const prev = combined[combined.length - 1];
    if (prev && slotKey(prev.res) === slotKey(block.res) && prev.room === block.room && block.from <= prev.until) {
      if (block.until > prev.until) prev.until = block.until;
    } else {
      combined.push({ ...block });
    }
  }
  combined.sort((x, y) => `${slotKey(x.res)}|${x.from}|${x.room}`.localeCompare(`${slotKey(y.res)}|${y.from}|${y.room}`));

  const updated = new Set<ScheduleSession>();
  for (const block of combined) {
    const target = catalogSessions.find((s) => slotKey(s) === slotKey(block.res) && !updated.has(s));
    if (target) {
      target.from = block.from;
      target.until = block.until;
      if (block.room) target.room = block.room;
      updated.add(target);
    } else {
      base.push({
        day: block.res.day,
        time: template(block.res)?.time ?? block.res.time,
        room: block.room || 'TBA',
        from: block.from,
        until: block.until,
      });
    }
  }
  return base;
}

export async function resolveUnicalEvents(
  eventIds: string[],
): Promise<{ events: UnicalResolvedEvent[]; error?: string; datesEnriched: boolean }> {
  try {
    const res = await fetch('/api/unical-resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventIds }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return {
        events: [],
        datesEnriched: false,
        error: typeof body.error === 'string' ? body.error : `Resolve failed (${res.status})`,
      };
    }
    const data = await res.json();
    const events = Array.isArray(data.events) ? (data.events as UnicalResolvedEvent[]) : [];
    return { events, datesEnriched: events.some((e) => e.schedule?.length > 0) };
  } catch {
    return {
      events: [],
      datesEnriched: false,
      error: 'Could not reach UniCal resolve API — using catalog times without live date ranges.',
    };
  }
}

/**
 * How many matched courses actually received a usable UniCal schedule, and how
 * many keep catalog times (UniCal returned nothing usable for them: timeout,
 * error, or a page without dated weekly slots). Unknown or ambiguous ids are
 * not matched courses and are not counted.
 */
export function countUnicalEnrichment(
  matched: Course[],
  events: UnicalResolvedEvent[],
): { updated: number; catalogOnly: number } {
  const usable = new Set(
    events.filter((e) => e.schedule?.length > 0).map((e) => normalizeEventId(e.vvId)),
  );
  let updated = 0;
  for (const course of matched) {
    const vvId = extractVvIdFromCourseUrl(course.url);
    if (vvId && usable.has(vvId)) updated += 1;
  }
  return { updated, catalogOnly: matched.length - updated };
}

/** Retain catalog order and count enrichment only for the courses being imported. */
export function selectUnicalCourses(
  courses: Course[],
  selectedIds: ReadonlySet<string>,
  events: UnicalResolvedEvent[],
): { courses: Course[]; enrichedCount: number } {
  const selected = courses.filter(course => selectedIds.has(course.id));
  return { courses: selected, enrichedCount: countUnicalEnrichment(selected, events).updated };
}

const courseCount = (n: number) => `${n} course${n === 1 ? '' : 's'}`;

/** Preview line: say exactly how many matched courses UniCal updated. */
export function enrichmentSummary(updated: number, total: number): string {
  if (total === 0) return '';
  if (updated === 0) return ' · using catalog times (live date enrich unavailable)';
  if (updated === total) return ` · ${courseCount(updated)} updated from UniCal`;
  const rest = total - updated;
  return ` · ${courseCount(updated)} updated from UniCal; ${rest} ${rest === 1 ? 'uses' : 'use'} catalog times`;
}

export function applyResolvedSchedules(
  courses: Course[],
  events: UnicalResolvedEvent[],
): Course[] {
  const byVv = new Map(events.map((e) => [normalizeEventId(e.vvId), e]));
  return courses.map((course) => {
    const vvId = extractVvIdFromCourseUrl(course.url);
    if (!vvId) return course;
    const resolved = byVv.get(vvId);
    if (!resolved?.schedule?.length) return course;
    return {
      ...course,
      schedule: mergeResolvedSchedule(course.schedule, resolved.schedule),
      importedTimetable: { section: vvId },
    };
  });
}
