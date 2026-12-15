import { describe, expect, it } from 'vitest';
import { findConflicts } from './conflicts';
import type { Course } from './types';
import { findTightTransfers } from './transfers';

const c = (id: string, time: string, room: string, date = '2026-09-21') => ({
  id, title: id, schedule: [{ day: 'Monday', time, room, from: date, until: date }],
}) as Course;
const first = c('A', '09:00–10:00', 'Alte Universität, Hörsaal');
const transfers = (...courses: Course[]) => findTightTransfers(courses, new Date(2026, 8, 21), 's1');

describe('tight campus transfers', () => {
  it('warns once for a far five-minute transfer, even with a duplicate row', () => {
    const next = c('B', '10:05–11:00', 'Biozentrum U1.111');
    expect(transfers(first, next, next)).toMatchObject([{
      day: 'Monday', gapMinutes: 5, walkingMinutes: 13,
      from: { room: 'Alte Universität, Hörsaal' }, to: { room: 'Biozentrum U1.111' },
    }]);
  });

  it('distinguishes the Physics building from Physical Chemistry', () => {
    const physics = c('B', '10:05–11:00', 'Physik, Seminarzimmer 4.1');
    const chemistry = c('C', '10:05–11:00', 'Chemie, Physikalische, Kleiner Hörsaal PC 4.04');
    expect(transfers(first, physics)).toMatchObject([{ gapMinutes: 5, walkingMinutes: 16 }]);
    expect(transfers(first, chemistry)).toEqual([]);
  });

  it('includes an exact back-to-back transfer, but not a direct overlap', () => {
    const next = c('B', '10:00–11:00', 'Biozentrum');
    expect(transfers(first, next)[0].gapMinutes).toBe(0);
    expect(findConflicts([first, next], 's1', new Date(2026, 8, 21))).toEqual([]);
    expect(transfers(first, c('B', '09:59–11:00', 'Biozentrum'))).toEqual([]);
  });

  it('ignores same-building, unmapped, sufficient gaps and meetings outside the week', () => {
    for (const next of [
      c('B', '10:00–11:00', 'Alte Universität, other room'),
      c('B', '10:00–11:00', 'Not listed'),
      c('B', '10:30–11:00', 'Biozentrum'),
      c('B', '10:00–11:00', 'Biozentrum', '2026-09-28'),
    ]) expect(transfers(first, next)).toEqual([]);
  });

  it('does not assume a route through parallel or intervening unmapped sessions', () => {
    const next = c('C', '10:05–11:00', 'Biozentrum');
    expect(transfers(first, c('B', '09:30–10:02', 'Kollegienhaus'), next)).toEqual([]);
    expect(transfers(first, c('B', '10:00–10:02', ''), next)).toEqual([]);
  });
});
