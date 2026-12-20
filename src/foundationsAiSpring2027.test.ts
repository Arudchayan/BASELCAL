import { expect, test } from 'vitest';
import { assessmentsFor } from './assessments';
import { sessionMeetsInWeek } from './conflicts';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import type { Course, PlanState } from './types';

const course = COURSES.find(row => row.id === 'ML-13548') as Course;
const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
const mondays = '02-22 03-01 03-08 03-15 03-22 04-05 04-12 04-19 04-26 05-03 05-10 05-24 05-31'.split(' ');
const wednesdays = '02-24 03-03 03-10 03-17 03-24 04-07 04-14 04-21 04-28 05-05 05-12 05-19 05-26 06-02'.split(' ');

test('the two official sections contribute 41 meetings for one 8 CP course', () => {
  expect(course.cp).toBe(8);
  expect(course.url).toContain('306384');
  const preview = previewCalendar(plan, 'Foundations of AI', { sems: ['s2'] });
  expect(preview.count).toBe(41);
  expect(preview.courses[0].dates).toEqual([...mondays,...wednesdays,...wednesdays].sort().map(d=>'2027-'+d));
  const week = (date: string) => course.schedule!.filter(s => sessionMeetsInWeek(s, mondayOfWeek(parseIsoDate(date)!), 's2'));
  expect(week('2027-03-31')).toEqual([]);
  expect(week('2027-05-17').map(s => [s.time,s.room])).toEqual([
    ['14:15 - 16:00','Biozentrum, Hörsaal U1.141'],
    ['16:15 - 18:00','Biozentrum, Seminarraum U1.193'],
  ]);
  expect(preview.ics).toContain('LOCATION:Biozentrum\\, Seminarraum U1.193');
  expect(preview.ics).not.toContain('20270623T140000');
  expect(assessmentsFor(course.id, 's2')).toEqual({ sourceUrl:course.url, entries:[
    {label:'Written exam',certainty:'expected',slots:[{date:'2027-06-23',time:'14:00–16:00'}]},
  ] });
  expect(course.exam).toMatch(/room not published/);
});
