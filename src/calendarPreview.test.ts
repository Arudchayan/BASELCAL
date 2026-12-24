import { describe, expect, it } from 'vitest';
import { buildIcs, previewCalendar } from './ics';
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

describe('dated meetings outside lecture weeks', () => {
  it('exports every published Causal Inference date once, including the early block', () => {
    // University of Basel VV 306209 (Spring 2027): the detailed rows, not its weekly header.
    const dates = ['2027-02-01', '2027-02-02', '2027-02-03', '2027-02-04', '2027-03-02',
      '2027-03-09', '2027-03-23', '2027-04-06', '2027-04-20', '2027-05-04', '2027-05-18'];
    const course = { ...mia, id: 'causal', code: '58920', title: 'Causal Inference for Policy Evaluation',
      schedule: dates.map((date, i) => ({
        day: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'][i] ?? 'Tuesday',
        time: i < 4 ? '08:45 - 13:00' : i === 4 || i === 10 ? '16:15 - 17:45' : '16:15 - 19:45',
        room: 'Fixture room', from: date, until: date,
      })),
    } as Course;
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const preview = previewCalendar(plan, 'fixture', { sems: ['s2'] });
    expect(preview).toMatchObject({ count: 11, omitted: [], courses: [{ dates, estimated: false }] });
    for (const ics of [preview.ics, buildIcs(plan, 'fixture', ['s2'])]) {
      const rows = [...ics.matchAll(/^DTSTART;TZID=Europe\/Zurich:(\d{8})T(\d{6})$/gm)];
      expect(rows.map(row => row[1])).toEqual(dates.map(date => date.replaceAll('-', '')));
      expect(rows.slice(0, 4).map(row => row[2])).toEqual(Array(4).fill('084500'));
      expect(ics).not.toContain('RRULE:FREQ=WEEKLY');
    }
    const wrongTerm: PlanState = { ...plan, s1: [course], s2: [] };
    expect(previewCalendar(wrongTerm, 'fixture', { sems: ['s1'] }).count).toBe(0);
  });

  it('keeps recurring ranges bounded and excludes explicit holiday slots', () => {
    const course = { ...mia, schedule: [
      { day: 'Wednesday', time: '15:15 - 17:00', room: 'Weekly', from: '2027-02-03', until: '2027-02-24' },
      { day: 'Wednesday', time: '08:45 - 13:00', room: 'Holiday', from: '2027-03-31', until: '2027-03-31' },
      { day: 'Thursday', time: '08:45 - 13:00', room: 'Wrong weekday', from: '2027-02-03', until: '2027-02-03' },
    ] } as Course;
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const preview = previewCalendar(plan, 'fixture', { sems: ['s2'] });
    expect(preview).toMatchObject({ count: 1, first: '2027-02-24', last: '2027-02-24',
      breaks: ['2027-03-31 · Easter break'] });
    expect(preview.ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=WE;');
    expect(preview.ics).not.toContain('DTSTART;TZID=Europe/Zurich:20270331');
    expect(preview.ics).not.toContain('DTSTART;TZID=Europe/Zurich:20270203');
  });
});
