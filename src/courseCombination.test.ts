import { describe, expect, it } from 'vitest';
import { compareCourseCombinations } from './courseCombination';
import { COURSES } from './courses';
import type { Course, ScheduleSession } from './types';

const course = (id: string) => (COURSES as Course[]).find(c => c.id === id)!;
const ml = course('ML-17165');
const imaging = course('E-53822');
const pair = (a: Course, b: Course, planned: Course[] = []) =>
  compareCourseCombinations([a, b], planned, 's2', 'fall-2026')[0];
const meeting = (time: string, from = '2027-02-24', until = '2027-03-24'): ScheduleSession =>
  ({ day: 'Wednesday', time, room: '', from, until });
const fixture = (id: string, schedule: ScheduleSession[]): Course =>
  ({ ...ml, id, title: id, schedule });

describe('shortlisted course combination preview', () => {
  it('shows both lecture and practical clashes across both published date windows, even with an empty board', () => {
    const result = pair(ml, imaging);
    expect(result.incomplete).toEqual([]);
    expect(result.estimated).toEqual([]);
    expect(result.overlaps).toHaveLength(4);
    expect(new Set(result.overlaps.map(r => r.timeA))).toEqual(new Set(['14:15 - 16:00', '16:15 - 18:00']));
    expect(new Set(result.overlaps.map(r => r.dateWindow?.from))).toEqual(new Set(['2027-02-24', '2027-04-07']));
    expect(result.overlaps.every(r => r.timeB === '15:15 - 17:00')).toBe(true);
  });

  it('checks each distinct pair once for a three-course selection', () => {
    const c = fixture('Third', [meeting('09:00 - 10:00')]);
    const results = compareCourseCombinations([ml, imaging, c, ml], [], 's2', 'fall-2026');
    expect(results.map(row => [row.a.id, row.b.id])).toEqual([[ml.id, imaging.id], [ml.id, c.id], [imaging.id, c.id]]);
    expect(results.map(row => row.overlaps.length)).toEqual([4, 0, 0]);
  });

  it('respects disjoint date windows, back-to-back times, and a teaching break', () => {
    const normal = fixture('a', [meeting('10:00 - 11:00')]);
    expect(pair(normal, fixture('b', [meeting('10:30 - 11:30', '2027-04-07', '2027-04-28')])).overlaps).toEqual([]);
    expect(pair(normal, fixture('b', [meeting('11:00 - 12:00')])).overlaps).toEqual([]);
    const breakMeeting = meeting('10:00 - 11:00', '2027-03-31', '2027-03-31');
    expect(pair(fixture('a', [breakMeeting]), fixture('b', [breakMeeting])).overlaps).toEqual([]);
  });

  it('does not infer a spring timetable in a fall or provisional semester', () => {
    for (const sem of ['s1', 's3'] as const) {
      const result = compareCourseCombinations([ml, imaging], [], sem, 'fall-2026')[0];
      expect(result.overlaps).toEqual([]);
      expect(result.incomplete.map(c => c.id)).toEqual([ml.id, imaging.id]);
    }
  });

  it('does not infer a clear schedule from missing or malformed sessions, and labels weekly estimates', () => {
    const a = fixture('a', [{ day: 'Wednesday', time: '10:00 - 11:00', room: '' }, meeting('garbage')]);
    const b = fixture('b', [{ ...meeting('10:00 - 11:00'), from: 'bad-date' }]);
    const result = pair(a, b);
    expect(result.overlaps).toEqual([]);
    expect(result.incomplete.map(c => c.id)).toEqual(['a', 'b']);
    expect(result.estimated.map(c => c.id)).toEqual(['a']);
    expect(pair(a, fixture('b', [])).incomplete.map(c => c.id)).toEqual(['a', 'b']);
    expect(pair(a, fixture('b', [meeting('10:30 - 11:30')])).overlaps).toHaveLength(1);
  });

  it('flags mutually exclusive contract variants without suggesting schedule compatibility', () => {
    const a = course('ML-PROJ6'), b = course('ML-PROJ12');
    const result = pair(a, b);
    expect(result.exclusive).toBe(true);
    expect(result.overlaps).toEqual([]);
    expect(pair(a, ml).exclusive).toBe(false);
    expect(pair(a, ml).incomplete.map(c => c.id)).toEqual([a.id]);
  });

  it('uses the selected semester’s existing imported schedule, without mutating the originals', () => {
    const updated = { ...ml, schedule: [meeting('08:00 - 09:00')] };
    const candidates = [ml, imaging];
    const before = JSON.stringify([candidates, updated]);
    expect(pair(ml, imaging, [updated]).overlaps).toEqual([]);
    expect(pair(ml, imaging, []).overlaps).toHaveLength(4);
    expect(JSON.stringify([candidates, updated])).toBe(before);
  });

  it('collapses duplicated catalogue rows without dropping distinct times or windows', () => {
    const a = fixture('a', [meeting('10:00 - 11:00'), meeting('10:00 - 11:00')]);
    const b = fixture('b', [meeting('10:30 - 11:30'), meeting('10:30 - 11:30')]);
    expect(pair(a, b).overlaps).toHaveLength(1);
  });
});
