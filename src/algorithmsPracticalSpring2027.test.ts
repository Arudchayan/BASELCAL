import { expect, test } from 'vitest';
import { findConflicts } from './conflicts';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import { mapEventIdsToCourses } from './unical';
import type { Course, PlanState } from './types';

const catalog = COURSES as readonly Course[];
const practical = catalog.find(row => row.id === 'AD-62061')!;
const rl = catalog.find(row => row.id === 'ML-78174')!;
const room = 'Pharmazentrum, Seminarraum U1075';
const wednesdays = '02-24 03-03 03-10 03-17 03-24 04-07 04-14 04-21 04-28 05-05 05-12 05-19 05-26 06-02'
  .split(' ').map(date => '2027-' + date);

test('maps only the current and historical Wednesday practical to one 2 CP course', () => {
  const mapped = mapEventIdsToCourses(['297723', '306392', '306393']);
  expect(mapped.matched.map(row => [row.id, row.cp])).toEqual([['AD-62061', 2]]);
  expect(mapped.ambiguous).toEqual([]);
  expect(mapped.unknownIds).toEqual(['306393']);
  expect(practical.url).toMatch(/id=306392$/);
});

test('exports only the 14 source dates as 10:15–12:00 Zurich meetings, without dated midterms', () => {
  const plan: PlanState = { s1: [practical], s2: [], s3: [], s4: [] };
  const preview = previewCalendar(plan, 'Algorithms practical', { sems: ['s1'], startTerm: 'spring-2027' });
  expect(preview.count).toBe(14);
  expect(preview.courses[0].dates).toEqual(wednesdays);
  expect(preview.ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(preview.ics.match(/DTSTART;TZID=Europe\/Zurich:2027\d{4}T101500/g)).toHaveLength(2);
  expect(preview.ics.match(/DTEND;TZID=Europe\/Zurich:2027\d{4}T120000/g)).toHaveLength(2);
  expect(preview.ics.match(/LOCATION:Pharmazentrum/g)).toHaveLength(2);
  expect(practical.exam).toContain('dates not published');
});

test('Wednesday group avoids the 12 Friday clashes of the alternate group', () => {
  const alternate = { ...practical, schedule: [
    ['02-26', '03-19'], ['04-09', '04-30'], ['05-14', '06-04'],
  ].map(([from, until]) => ({
    day: 'Friday', time: '14:15 - 16:00', room,
    from: '2027-' + from, until: '2027-' + until,
  })) };
  const fridays = '02-26 03-05 03-12 03-19 04-09 04-16 04-23 04-30 05-14 05-21 05-28 06-04'.split(' ');
  for (const date of fridays) {
    const monday = mondayOfWeek(parseIsoDate('2027-' + date)!);
    expect(findConflicts([practical, rl], 's1', monday, true, 'spring-2027'), date).toHaveLength(0);
    expect(findConflicts([alternate, rl], 's1', monday, true, 'spring-2027'), date).toHaveLength(1);
  }
});
