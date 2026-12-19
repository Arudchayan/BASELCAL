import { describe, expect, it } from 'vitest';
import { previewCalendar } from './ics';
import type { Course, PlanState } from './types';

const mia = {
  id: 'E-53822', code: '53822', title: 'Deep Learning for Medical Image Analysis',
  cp: 3, module: 'Electives in Data Science',
  schedule: [{ day: 'Wednesday', time: '15:15 - 17:00', room: 'Fixture room', from: '2027-02-24', until: '2027-06-02' }],
} as Course;
const undated = { ...mia, id: 'undated', code: 'UNDATED',
  schedule: [{ day: 'Wednesday', time: '15:15 - 17:00', room: 'Fixture room' }] } as Course;

describe('calendar export preview', () => {
  it('counts the exact weekly instances emitted in the file after the Easter exclusion', () => {
    const plan: PlanState = { s1: [], s2: [mia, undated], s3: [], s4: [] };
    const before = JSON.stringify(plan);
    const preview = previewCalendar(plan, 'fixture', { sems: ['s2'] });
    const rows = preview.ics.split('\r\n');
    const start = rows.find(line => line.startsWith('DTSTART;TZID'))!.split(':')[1].slice(0, 8);
    const until = /UNTIL=(\d{8})/.exec(preview.ics)![1];
    const exception = rows.find(line => line.startsWith('EXDATE;TZID'))!.split(':')[1].slice(0, 8);
    const day = new Date(start.replace(/^(....)(..)(..)$/, '$1-$2-$3'));
    const expanded: string[] = [];
    for (; day.toISOString().slice(0, 10).replaceAll('-', '') <= until; day.setUTCDate(day.getUTCDate() + 7)) {
      const iso = day.toISOString().slice(0, 10);
      if (iso.replaceAll('-', '') !== exception) expanded.push(iso);
    }
    expect(expanded).toEqual(preview.courses[0].dates);
    expect(preview).toMatchObject({ count: 14, first: '2027-02-24', last: '2027-06-02' });
    expect(expanded).toEqual(expect.arrayContaining(['2027-03-24', '2027-04-07']));
    expect(preview.breaks).toEqual(['2027-03-31 · Easter break']);
    expect(preview.courses[0].estimated).toBe(true);
    expect(preview.omitted).toEqual([expect.objectContaining({ reason: 'Meeting date range is not confirmed' })]);
    expect(preview.ics).not.toContain('UNDATED');
    expect(JSON.stringify(plan)).toBe(before);
  });

  it('retains the plan but omits dates outside the chosen start term', () => {
    const plan: PlanState = { s1: [], s2: [mia], s3: [], s4: [] };
    expect(previewCalendar(plan, 'fixture', { startTerm: 'spring-2027', sems: ['s2'] }))
      .toMatchObject({ count: 0, omitted: [expect.objectContaining({ reason: 'Outside the selected semester' })] });
    expect(previewCalendar(plan, 'fixture', { sems: ['s2'] }).count).toBe(14);
  });
});
