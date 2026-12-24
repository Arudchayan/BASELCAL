import { expect, it } from 'vitest';
import { collectDaySessions, findConflicts, sessionMeetsInWeek } from './conflicts';
import { parseIsoDate } from './scheduleDates';
import type { Course, ScheduleSession } from './types';

const makeSlot = (day: string, from: string, until = from): ScheduleSession =>
  ({ day, from, until, time: '08:45 - 13:00', room: 'Pro Iure EG.44' });
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const intensive = { id: 'E-58920', title: 'Causal Inference', schedule: days.map((day, i) => makeSlot(day, `2027-02-0${i + 1}`)) } as Course;
const regular = { id: 'weekly', title: 'Weekly seminar', schedule: [makeSlot('Monday', '2027-02-01', '2027-03-01')] } as Course;
const early = parseIsoDate('2027-02-01')!;

it('shows four intensive slots before lectures without showing a weekly class', () => {
  for (const day of days) {
    expect(collectDaySessions([intensive, regular], day, early, 's2').map(slot => slot.course.id)).toEqual(['E-58920']);
  }
  expect(collectDaySessions([intensive, regular], 'Monday', parseIsoDate('2027-02-22')!, 's2').map(slot => slot.course.id))
    .toEqual(['weekly']);
  expect(collectDaySessions([intensive], 'Monday', early, 's1')).toEqual([]);
  expect(collectDaySessions([intensive], 'Monday', parseIsoDate('2027-02-08')!, 's2')).toEqual([]);
});

it('uses the same dated window for clashes and excludes invalid weekdays and breaks', () => {
  const other = { id: 'other', title: 'Another intensive', schedule: [makeSlot('Monday', '2027-02-01')] } as Course;
  const pairs = findConflicts([intensive, regular, other], 's2', early);
  expect(pairs.map(pair => [pair.courseA.id, pair.courseB.id, pair.dateWindow])).toEqual([
    ['E-58920', 'other', { from: '2027-02-01', until: '2027-02-01' }],
  ]);
  expect(sessionMeetsInWeek(makeSlot('Tuesday', '2027-02-01'), early, 's2')).toBe(false);
  const easter = makeSlot('Wednesday', '2027-03-31');
  const easterWeek = parseIsoDate('2027-03-29')!;
  expect(sessionMeetsInWeek(easter, easterWeek, 's2')).toBe(false);
});


it('omits cancelled recurring meetings without changing the adjacent weeks', () => {
  const courses = ['analysis', 'computing'].map(id => ({ id, schedule: [
    makeSlot('Friday', '2026-11-20', '2026-12-04'),
  ] }) as Course);
  for (const [date, count] of [['2026-11-16', 2], ['2026-11-23', 0], ['2026-11-30', 2]] as const) {
    const monday = parseIsoDate(date)!;
    expect(collectDaySessions(courses, 'Friday', monday, 's1')).toHaveLength(count);
    expect(findConflicts(courses, 's1', monday)).toHaveLength(count / 2);
  }
});

it('ignores Easter-only clashes and reports April 7 as the sole real overlap', () => {
  const courses = (until: string) => ['one', 'two'].map(id => ({ id, schedule: [
    makeSlot('Wednesday', '2027-03-29', until),
  ] }) as Course);
  const easter = parseIsoDate('2027-03-29')!;
  const april = parseIsoDate('2027-04-05')!;
  expect(findConflicts(courses('2027-04-02'), 's2', easter)).toEqual([]);
  expect(findConflicts(courses('2027-04-02'), 's2')).toEqual([]);
  const mixed = courses('2027-04-09');
  expect(findConflicts(mixed, 's2', easter)).toEqual([]);
  expect(findConflicts(mixed, 's2', april)).toHaveLength(1);
  expect(findConflicts(mixed, 's2')).toMatchObject([
    { dateWindow: { from: '2027-04-07', until: '2027-04-07' } },
  ]);
});
