import { describe, expect, it } from 'vitest';
import { collectDaySessions, findConflicts } from './conflicts';
import { buildIcs } from './ics';
import { addDays, parseIsoDate, toIsoDate } from './scheduleDates';
import type { Course, PlanState, ScheduleSession } from './types';
import type { UnicalResolvedSession } from './unical';
import { mergeResolvedSchedule } from './unicalApply';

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

/** Every date the ICS export puts on the calendar: each VEVENT's weekly RRULE expanded to its UNTIL. */
const icsOccurrences = (ics: string): string[] => {
  const out: string[] = [];
  for (const vevent of ics.split('BEGIN:VEVENT').slice(1)) {
    const start = vevent.match(/DTSTART;TZID=Europe\/Zurich:(\d{4})(\d{2})(\d{2})T/)!;
    const until = vevent.match(/UNTIL=(\d{4})(\d{2})(\d{2})T/)!;
    const last = `${until[1]}-${until[2]}-${until[3]}`;
    for (let d = parseIsoDate(`${start[1]}-${start[2]}-${start[3]}`)!; toIsoDate(d) <= last; d = addDays(d, 7)) out.push(toIsoDate(d));
  }
  return out.sort();
};
const exportOne = (c: Course) => buildIcs({ s1: [c], s2: [], s3: [], s4: [] } as PlanState, 'fixture');
/** Rooms the timetable grid shows for this course in the week containing `isoThursday`. */
const gridRoomsOn = (c: Course, isoThursday: string) =>
  collectDaySessions([c], 'Thursday', addDays(parseIsoDate(isoThursday)!, -3), 's1').map((s) => s.room);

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

  it('disjoint control: 13 grid meetings and 13 exported dates, Oct 15 left out', () => {
    const merged = course('X', mergeResolvedSchedule([catalogSlot], [early, late]));
    const dates = icsOccurrences(exportOne(merged));
    expect(dates).toHaveLength(13);
    expect(new Set(dates).size).toBe(13);
    expect(dates).not.toContain('2026-10-15');
  });

  it('overlapping blocks in the same room become one series: each date once', () => {
    const overlap = block('2026-10-01', '2026-10-29');
    for (const order of [[early, overlap], [overlap, early]]) {
      const merged = course('X', mergeResolvedSchedule([catalogSlot], order));
      expect(merged.schedule).toEqual([{ ...catalogSlot, from: '2026-09-17', until: '2026-10-29' }]);
      expect(gridRoomsOn(merged, '2026-10-01')).toEqual([ROOM]);
      expect(gridRoomsOn(merged, '2026-10-08')).toEqual([ROOM]);
      const dates = icsOccurrences(exportOne(merged));
      expect(dates).toEqual(['2026-09-17', '2026-09-24', '2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22', '2026-10-29']);
      expect(exportOne(merged).match(/^UID:/gm)).toHaveLength(1);
    }
  });

  it('overlapping blocks in a different room stay separate sessions', () => {
    const otherRoom: UnicalResolvedSession = { ...block('2026-10-01', '2026-10-29'), room: 'Biozentrum, U1.111' };
    const merged = course('X', mergeResolvedSchedule([catalogSlot], [otherRoom, early]));
    expect(merged.schedule).toEqual([
      { ...catalogSlot, from: '2026-09-17', until: '2026-10-08' },
      { ...catalogSlot, room: 'Biozentrum, U1.111', from: '2026-10-01', until: '2026-10-29' },
    ]);
    expect(gridRoomsOn(merged, '2026-10-01').sort()).toEqual(['Biozentrum, U1.111', ROOM].sort());
    expect(icsOccurrences(exportOne(merged))).toHaveLength(9);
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
