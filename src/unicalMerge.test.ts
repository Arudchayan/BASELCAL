import { describe, expect, it } from 'vitest';
import { collectDaySessions, findConflicts } from './conflicts';
import { buildIcs } from './ics';
import { addDays, parseIsoDate, toIsoDate } from './scheduleDates';
import type { Course, PlanState, ScheduleSession } from './types';
import { mergeResolvedSchedule, type UnicalResolvedSession } from './unical';

const ROOM = 'Kollegienhaus, Hörsaal 102';
const catalogSlot: ScheduleSession = { day: 'Thursday', time: '08:15 - 10:00', room: ROOM };
const block = (from: string, until: string): UnicalResolvedSession => ({ day: 'Thursday', time: '08:15 - 10:00', room: '', from, until });
const early = block('2026-09-17', '2026-10-08');
const late = block('2026-10-22', '2026-12-17');

const course = (id: string, schedule: ScheduleSession[]): Course => ({
  id, code: id, title: id, cp: 3, module: 'Electives in Data Science',
  when: 'Every fall sem.', lang: 'English', priority: 'Medium', type: 'Elective',
  note: 'Synthetic test fixture', url: '', description: '', prerequisites: '', lecturer: '', exam: '', schedule,
});

/** Thursdays in HS26 on which the timetable grid shows this course. */
const gridMeetings = (c: Course): string[] => {
  const out: string[] = [];
  for (let monday = parseIsoDate('2026-09-14')!; monday <= parseIsoDate('2026-12-21')!; monday = addDays(monday, 7)) {
    if (collectDaySessions([c], 'Thursday', monday, 's1').length) out.push(toIsoDate(addDays(monday, 3)));
  }
  return out;
};

describe('mergeResolvedSchedule with several UniCal blocks for one slot', () => {
  it('keeps both blocks, in either order, with the catalog room', () => {
    const forward = mergeResolvedSchedule([catalogSlot], [early, late]);
    const reverse = mergeResolvedSchedule([catalogSlot], [late, early]);
    expect(reverse).toEqual(forward);
    expect(forward).toEqual([
      { ...catalogSlot, from: '2026-09-17', until: '2026-10-08' },
      { ...catalogSlot, from: '2026-10-22', until: '2026-12-17' },
    ]);
  });

  it('applies identical blocks once', () => {
    expect(mergeResolvedSchedule([catalogSlot], [early, early, late, late])).toHaveLength(2);
  });

  it('a single block still just dates the catalog session', () => {
    expect(mergeResolvedSchedule([catalogSlot], [early])).toEqual([{ ...catalogSlot, from: '2026-09-17', until: '2026-10-08' }]);
  });

  it('grid shows 13 Thursday meetings with the Oct 15 gap', () => {
    const merged = course('X', mergeResolvedSchedule([catalogSlot], [late, early]));
    const meetings = gridMeetings(merged);
    expect(meetings).toHaveLength(13);
    expect(meetings).not.toContain('2026-10-15');
    expect(meetings[0]).toBe('2026-09-17');
    expect(meetings.at(-1)).toBe('2026-12-17');
  });

  it('clash detection sees each block and never pairs a course with itself', () => {
    const merged = course('X', mergeResolvedSchedule([catalogSlot], [early, late]));
    const inGap = course('GAP', [{ ...catalogSlot, from: '2026-10-15', until: '2026-10-15' }]);
    const inLate = course('LATE', [{ ...catalogSlot, from: '2026-11-05', until: '2026-11-05' }]);
    expect(findConflicts([merged, inGap], 's1')).toEqual([]);
    expect(findConflicts([merged, inLate], 's1')).toMatchObject([{ dateWindow: { from: '2026-11-05', until: '2026-11-05' } }]);
    const overlapping = course('X2', mergeResolvedSchedule([catalogSlot], [early, block('2026-10-01', '2026-10-29')]));
    expect(findConflicts([overlapping], 's1')).toEqual([]);
  });

  it('calendar export emits one event per block with its own dates and UID', () => {
    const merged = course('X', mergeResolvedSchedule([catalogSlot], [late, early]));
    const plan = { s1: [merged], s2: [], s3: [], s4: [] } as PlanState;
    const ics = buildIcs(plan, 'fixture');
    const starts = ics.match(/^DTSTART;TZID=Europe\/Zurich:\d{8}T\d{6}/gm) ?? [];
    expect(starts.map((l) => l.slice(-15, -7))).toEqual(['20260917', '20261022']);
    const uids = ics.match(/^UID:.*/gm) ?? [];
    expect(new Set(uids).size).toBe(2);
    expect(ics).toMatch(/UNTIL=20261008T/);
    expect(ics).toMatch(/UNTIL=20261217T/);
    expect(ics.match(/^LOCATION:.*/gm)).toEqual([`LOCATION:${ROOM.replace(/,/g, '\\,')}`, `LOCATION:${ROOM.replace(/,/g, '\\,')}`]);
  });
});
