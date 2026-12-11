import { describe, expect, it } from 'vitest';
import { assignColumns, findConflicts, isMandatoryAttendance, parseTimeRange, type TimedSession } from './conflicts';
import type { Course, ScheduleSession } from './types';

const session = (time: string, day = 'Monday'): ScheduleSession => ({ day, time, room: 'Fixture room' });
const course = (id: string, schedule: ScheduleSession[] = []): Course => ({
  id, code: id, title: id, cp: 1, module: 'Electives in Data Science',
  when: 'Every fall sem.', lang: 'English', priority: 'Medium', type: 'Elective',
  note: 'Synthetic test fixture', url: '', description: '', prerequisites: '', lecturer: '', exam: '', schedule,
});
const timed = (id: string, start: number, end: number): TimedSession => ({
  ...session(''), start, end, course: course(id),
});

describe('time ranges and layout', () => {
  it.each(['08:15 - 09:45', '08:15–09:45', '08:15—09:45'])('parses %s', (time) => {
    expect(parseTimeRange(time)).toEqual({ start: 8.25, end: 9.75 });
  });

  it.each(['', 'not a time', '08:00', '08:00 - 08:00', '09:00 - 08:00', 'xx:00 - 08:00'])('rejects "%s"', (time) => {
    expect(parseTimeRange(time)).toBeNull();
  });

  it('does not count touching endpoints as a clash or a single overlap group', () => {
    const a = course('A', [session('08:00 - 09:00')]);
    const b = course('B', [session('09:00 - 10:00')]);
    expect(findConflicts([a, b])).toEqual([]);
    expect(assignColumns([timed('C', 8, 9), timed('D', 8.5, 9), timed('E', 9, 10)])).toEqual([
      { colIndex: 0, colCount: 2 },
      { colIndex: 1, colCount: 2 },
      { colIndex: 0, colCount: 1 },
    ]);
  });

  it('separates every overlapping pair in an unsorted chain and reuses columns at boundaries', () => {
    const sessions = [timed('C', 10, 12), timed('A', 8, 10), timed('D', 14, 15), timed('B', 9, 11)];
    const result = assignColumns(sessions);
    expect(result.map((c) => c.colCount)).toEqual([2, 2, 1, 2]);
    expect(result.map((c) => c.colIndex)).toEqual([0, 0, 0, 1]);
    for (const [i, left] of sessions.entries()) {
      for (const [j, right] of sessions.entries()) {
        if (i < j && Math.max(left.start, right.start) < Math.min(left.end, right.end)) {
          expect(result[i].colIndex).not.toBe(result[j].colIndex);
        }
      }
    }
  });

  it('reports an overlapping pair only once per day and never across days', () => {
    const a = course('A', [session('08:00 - 11:00'), session('08:00 - 10:00', 'Tuesday')]);
    const b = course('B', [session('08:30 - 09:30'), session('09:30 - 10:30')]);
    const c = course('C', [session('09:00 - 11:00', 'Wednesday')]);
    const results = findConflicts([a, b, c]);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ day: 'Monday', courseA: { id: 'A' }, courseB: { id: 'B' } });
  });

  it.each([['Saturday', '2026-09-19'], ['Sunday', '2026-09-20']])(
    'detects a dated %s clash only on its actual meeting week',
    (day, date) => {
      const onDate = (time: string) => ({ ...session(time, day), from: date, until: date });
      const a = course('A', [onDate('10:00 - 12:00')]);
      const b = course('B', [onDate('11:00 - 13:00')]);
      const actual = findConflicts([a, b], 's1', new Date(2026, 8, 14));
      expect(actual).toHaveLength(1);
      expect(actual[0]).toMatchObject({ day, dateWindow: { from: date, until: date } });
      expect(findConflicts([a, b], 's1', new Date(2026, 8, 21))).toEqual([]);

      const onlyMonday = course('C', [{ ...onDate('11:00 - 13:00'), from: '2026-09-21', until: '2026-09-21' }]);
      expect(findConflicts([a, onlyMonday], 's1')).toEqual([]);
    },
  );

  it('keeps practicals attendance-sensitive without assigning a fixed slot to a contract', () => {
    const fixture = course('A', [session('08:00 - 10:00')]);
    expect(isMandatoryAttendance({ ...fixture, title: 'Practical', exam: 'Exercises warmly recommended' })).toBe(true);
    expect(isMandatoryAttendance({ ...fixture, when: 'Learning contract', exam: 'Continuous assessment' })).toBe(false);
  });
});
