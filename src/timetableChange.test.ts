import { describe, expect, it } from 'vitest';
import { compareTimetable, readTimetableSnapshot, timetableSnapshot } from './timetableChange';

const url = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=302796';
const first = { day: 'Thursday', time: '09:15 - 10:00', room: 'Room A' };
const second = { day: 'Friday', time: '10:15 - 11:00', room: 'Room C' };
const section = { id: 'fixture-group-1', url, schedule: [first, second] };
const baseline = timetableSnapshot(section);
const withFirst = (fields: Partial<typeof first>) => timetableSnapshot({ ...section, schedule: [{ ...first, ...fields }, second] });

describe('planned section timetable comparison', () => {
  it('shows the old and new room, omitting the unchanged slot', () => {
    expect(compareTimetable(baseline, withFirst({ room: 'Room B' }))).toMatchObject({
      kind: 'changed', before: [{ room: 'Room A' }], after: [{ room: 'Room B' }],
    });
  });

  it('shows the old and new time', () => {
    expect(compareTimetable(baseline, withFirst({ time: '11:15 - 12:00' }))).toMatchObject({
      kind: 'changed', before: [{ time: '09:15–10:00' }], after: [{ time: '11:15–12:00' }],
    });
  });

  it('ignores row order and time formatting', () => {
    const reordered = timetableSnapshot({ ...section, schedule: [second, { ...first, time: '9:15–10:00' }] });
    expect(compareTimetable(baseline, reordered)).toEqual({ kind: 'same' });
  });

  it('keeps a new or legacy plan honest about the missing baseline', () => {
    expect(compareTimetable(null, baseline)).toEqual({ kind: 'no-baseline' });
  });

  it.each([undefined, { ...section, url: '' }, { ...section, schedule: [] },
    { ...section, schedule: [first, { ...second, room: 'see VV' }] },
    { ...section, provenance: { stale: true } }])('leaves an incomplete catalogue unconfirmed', (current) => {
    expect(compareTimetable(baseline, timetableSnapshot(current))).toEqual({ kind: 'unconfirmed' });
  });

  it('does not compare a different official offering or group', () => {
    expect(compareTimetable(baseline, timetableSnapshot({ ...section, url: url.replace('302796', '302797') })))
      .toEqual({ kind: 'unconfirmed' });
    expect(compareTimetable(baseline, timetableSnapshot({ ...section, id: 'fixture-group-2' })))
      .toEqual({ kind: 'unconfirmed' });
  });

  it('accepts a stored baseline but not a malformed or unofficial listing', () => {
    const saved = { ...baseline, title: 'Example section', savedOn: '2026-12-11' };
    expect(readTimetableSnapshot(JSON.stringify(saved))).toEqual(saved);
    expect(readTimetableSnapshot(JSON.stringify({ ...saved, listing: 'https://example.org/?id=302796' }))).toBeNull();
    expect(readTimetableSnapshot('{')).toBeNull();
  });
});
