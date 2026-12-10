import { describe, expect, it } from 'vitest';
import { assignColumns, findConflicts, isMandatoryAttendance, parseTimeRange } from './conflicts';
import type { TimedSession } from './conflicts';
import { COURSES } from './courses';
import type { Course } from './types';

const day = 'Monday';
const course = (id: string, time: string, overrides: Partial<Course> = {}): Course => ({
  ...(COURSES as Course[])[0], id, title: id, when: '', exam: '', schedule: [{ day, time, room: '' }], ...overrides,
});
const timed = (id: string, start: number, end: number): TimedSession => ({
  course: course(id, ''), day, time: '', room: '', start, end,
});

describe('timetable intervals', () => {
  it.each(['09:30-10:15', '09:30 – 10:15', '09:30—10:15'])('parses %s', (value) => {
    expect(parseTimeRange(value)).toEqual({ start: 9.5, end: 10.25 });
  });

  it.each(['', 'TBA', '9:xx-10:00', '10:00-10:00', '10:00-09:00'])('rejects %j', (value) => {
    expect(parseTimeRange(value)).toBeNull();
  });

  it('treats touching ranges as non-overlapping and reports actual overlap', () => {
    const first = course('First', '09:00-10:00');
    const adjacent = course('Adjacent', '10:00-11:00');
    const crossing = course('Crossing', '09:45-10:15');
    expect(findConflicts([first, adjacent])).toEqual([]);
    expect(findConflicts([first, adjacent, crossing]).map(({ courseA, courseB }) =>
      [courseA.id, courseB.id],
    )).toEqual([['First', 'Crossing'], ['Adjacent', 'Crossing']]);
  });

  it('keeps output in input order, separates overlaps and reuses columns at touch points', () => {
    const intervals = [
      timed('Late', 12, 13), timed('Bridge', 9.5, 11), timed('First', 9, 10),
      timed('Touching', 10, 11), timed('Nested', 10.25, 10.5),
    ];
    const columns = assignColumns(intervals);
    expect(columns).toEqual([
      { colIndex: 0, colCount: 1 }, { colIndex: 1, colCount: 3 },
      { colIndex: 0, colCount: 3 }, { colIndex: 0, colCount: 3 }, { colIndex: 2, colCount: 3 },
    ]);
    for (const [i, a] of intervals.entries()) {
      for (const [j, b] of intervals.entries()) {
        if (i < j && Math.max(a.start, b.start) < Math.min(a.end, b.end)) {
          expect(columns[i].colIndex).not.toBe(columns[j].colIndex);
        }
      }
    }
    expect(assignColumns([])).toEqual([]);
  });

  it('distinguishes assessed scheduled work from optional unscheduled work', () => {
    expect(isMandatoryAttendance(course('Lecture', '09:00-10:00', { exam: 'Written exam' }))).toBe(true);
    expect(isMandatoryAttendance(course('Practical', '09:00-10:00', { exam: 'Not mandatory' }))).toBe(true);
    expect(isMandatoryAttendance(course('Project', '', { when: 'Learning contract', exam: 'Project' }))).toBe(false);
    expect(isMandatoryAttendance(course('Independent reading', '', { schedule: [] }))).toBe(false);
  });
});
