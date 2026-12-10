import { expect, it } from 'vitest';
import { deDateToIso, mondayOfWeek, parseIsoDate, sessionActiveInWeek, toIsoDate } from './scheduleDates';

it('accepts a real leap day and rejects calendar rollovers and ambiguous input', () => {
  expect(deDateToIso(' 29.02.2024 ')).toBe('2024-02-29');
  expect(deDateToIso('29.02.2023')).toBeNull();
  expect(parseIsoDate('2026-04-31')).toBeNull();
  expect(parseIsoDate('2026-4-01')).toBeNull();
  expect(toIsoDate(mondayOfWeek(new Date(2027, 0, 3)))).toBe('2026-12-28');
});

it('includes the endpoints of an overlapping week and excludes the weeks outside it', () => {
  const base = { day: 'Monday', time: '09:00-10:00', room: '' };
  const bounded = { ...base, from: '2026-03-08', until: '2026-03-09' };
  expect(sessionActiveInWeek(bounded, new Date(2026, 1, 23))).toBe(false);
  expect(sessionActiveInWeek(bounded, new Date(2026, 2, 2))).toBe(true);
  expect(sessionActiveInWeek(bounded, new Date(2026, 2, 9))).toBe(true);
  expect(sessionActiveInWeek(bounded, new Date(2026, 2, 16))).toBe(false);
  expect(sessionActiveInWeek(base, new Date(2026, 2, 16))).toBe(true);
});
