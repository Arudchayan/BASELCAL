import { expect, test } from 'vitest';
import { assessmentsFor } from './assessments';
import { sessionMeetsInWeek } from './conflicts';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import type { Course, PlanState } from './types';

const tuesdays = '02-23 03-02 03-09 03-16 03-23 04-06 04-13 04-20 04-27 05-04 05-11 05-18 05-25 06-01'.split(' ');
const wednesdays = '02-24 03-03 03-10 03-17 03-24 04-07 04-14 04-21 04-28 05-05 05-12 05-19 05-26 06-02'.split(' ');
const course = COURSES.find(row => row.id === 'ML-17165') as Course;
const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };

test('Machine Learning shares 8 CP across two lectures and one practical per teaching week', () => {
  expect(course.cp).toBe(8);
  expect(course.url).toBe('https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306398');
  const weeks = tuesdays.map(day => mondayOfWeek(parseIsoDate('2027-' + day)!));
  for (const monday of weeks) {
    expect(course.schedule!.filter(session => sessionMeetsInWeek(session, monday, 's2')).map(({day,time,room}) => [day,time,room])).toEqual([
      ['Tuesday', '10:15 - 12:00', 'Physik, Neuer Hörsaal 1, Foyer EG'],
      ['Wednesday', '14:15 - 16:00', 'Kollegienhaus, Hörsaal 120'],
      ['Wednesday', '16:15 - 18:00', 'Biozentrum, Hörsaal U1.141'],
    ]);
  }
  expect(course.schedule!.some(s => sessionMeetsInWeek(s, mondayOfWeek(parseIsoDate('2027-03-30')!), 's2'))).toBe(false);
});

test('export includes all 42 official meetings and treats the exam as expected, not a teaching event', () => {
  const output = previewCalendar(plan,'Machine Learning',{sems:['s2']});
  expect(output.count).toBe(42);
  expect(output.omitted).toEqual([]);
  expect(output.courses[0].dates).toEqual([...tuesdays,...wednesdays,...wednesdays].sort().map(day=>'2027-'+day));
  const actual:string[] = [];
  for (const [ , body] of output.ics.matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)) {
    const [ , start, clock] = body.match(/DTSTART;TZID=Europe\/Zurich:(\d{8})T(\d{6})/)!;
    const until = body.match(/UNTIL=(\d{8})T/)?.[1] ?? start;
    const exclude = new Set(body.match(/EXDATE;TZID=Europe\/Zurich:([^\r\n]+)/)?.[1].split(',') ?? []);
    const day = new Date(start.replace(/^(....)(..)(..)$/, '$1-$2-$3'));
    for (; day.toISOString().slice(0,10).replaceAll('-','') <= until; day.setUTCDate(day.getUTCDate()+7)) {
      const ymd = day.toISOString().slice(0,10);
      if (!exclude.has(ymd.replaceAll('-','')+'T'+clock)) actual.push(ymd.slice(5)+'T'+clock);
    }
  }
  expect(actual.sort()).toEqual([...tuesdays.map(d=>d+'T101500'),...wednesdays.flatMap(d=>[d+'T141500',d+'T161500'])].sort());
  expect(course.exam).toContain('M.E. Müller Saal U1.111');
  expect(assessmentsFor(course.id,'s2').entries).toEqual([
    { label:'Written exam', certainty:'expected', slots:[{date:'2027-06-15',time:'14:00–16:00',room:'Biozentrum, M.E. Müller Saal U1.111'}] },
  ]);
});
