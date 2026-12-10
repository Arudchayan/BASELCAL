import { expect, it } from 'vitest';
import { deDateToIso, mondayOfWeek, parseIsoDate, sessionActiveInWeek, toIsoDate } from './scheduleDates';

it('rejects invalid dates instead of rolling to another month', () => {
  expect(parseIsoDate('2027-02-29')).toBeNull();
  expect(deDateToIso('31.04.2027')).toBeNull();
  expect(deDateToIso('29.02.2028')).toBe('2028-02-29');
});

it('includes both meeting date boundaries and excludes the surrounding weeks', () => {
  const session = { day: 'Monday', time: '09:00 - 10:00', room: 'Fixture room', from: '2027-01-10', until: '2027-01-18' };
  expect(['2026-12-28', '2027-01-04', '2027-01-18', '2027-01-25'].map((iso) =>
    sessionActiveInWeek(session, parseIsoDate(iso)!),
  )).toEqual([false, true, true, false]);
  expect(toIsoDate(mondayOfWeek(parseIsoDate('2027-01-10')!))).toBe('2027-01-04');
});
