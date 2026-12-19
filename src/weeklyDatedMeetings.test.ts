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
