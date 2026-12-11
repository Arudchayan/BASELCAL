import { describe, expect, it } from 'vitest';
import { findConflicts, parseTimeRange } from './conflicts';
import { buildIcs } from './ics';
import { parseClockRange } from './time';
import type { Course, PlanState } from './types';

describe('parseClockRange', () => {
  it.each([
    ['8:15-10:00', '08:15', '10:00', 8.25, 10],
    ['08:15–10:00', '08:15', '10:00', 8.25, 10],
    ['08:15 — 10:00', '08:15', '10:00', 8.25, 10],
    [' 00:00 - 23:59 ', '00:00', '23:59', 0, 23 + 59 / 60],
  ])('parses %j', (time, from, to, start, end) => {
    expect(parseClockRange(time)).toEqual({ from, to, start, end });
  });

  it.each([
    '', '25:00-26:00', '08:75-09:00', '10:00-09:00', '10:00-10:00', '8-10', '8:15-10',
    '24:00-24:30', '08:00-09:60', '8:5-9:00', 'Mo 08:15-10:00', '08:15-10:00 (block)',
  ])('rejects %j', (time) => {
    expect(parseClockRange(time)).toBeNull();
    expect(parseTimeRange(time)).toBeNull();
  });

  it('rejects non-string input', () => {
    expect(parseClockRange(undefined)).toBeNull();
    expect(parseClockRange(null)).toBeNull();
  });
});

const course = (id: string, time: string): Course => ({
  id, code: id, title: id, cp: 1, module: 'Electives in Data Science',
  when: 'Every fall sem.', lang: 'English', priority: 'Medium', type: 'Elective',
  note: 'Synthetic test fixture', url: '', description: '', prerequisites: '', lecturer: '', exam: '',
  schedule: [{ day: 'Tuesday', time, room: 'Fixture room' }],
});
const plan = (...courses: Course[]): PlanState => ({ s1: courses, s2: [], s3: [], s4: [] });

describe('clash detection and ICS agree on the same strings', () => {
  it('an impossible time creates neither a phantom clash nor a calendar event', () => {
    const bad = course('BAD', '25:00-26:30');
    const other = course('OK', '08:15-10:00');
    expect(findConflicts([bad, course('BAD2', '25:30-26:00')])).toEqual([]);
    const ics = buildIcs(plan(bad, other), 'fixture');
    expect(ics).not.toContain('BAD');
    expect(ics).toContain('DTSTART;TZID=Europe/Zurich:');
  });

  it('short-hour and en-dash forms export the same zero-padded wall clock', () => {
    const vevents = (time: string) =>
      buildIcs(plan(course('X', time)), 'fixture').split('\n').filter((l) => /^(DTSTART|DTEND|UID)/.test(l)).join('\n');
    expect(vevents('8:15-10:00')).toBe(vevents('08:15–10:00'));
    expect(vevents('8:15-10:00')).toMatch(/DTSTART;TZID=Europe\/Zurich:\d{8}T081500/);
    expect(findConflicts([course('A', '8:15-10:00'), course('B', '09:00–09:30')])).toHaveLength(1);
  });
});
