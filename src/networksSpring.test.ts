import { expect, it } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import type { Course, PlanState } from './types';

it('exports both official Spring 2027 Computer Networks sections exactly once', () => {
  const course = COURSES.find(row => row.id === 'S-15728') as Course;
  expect(course).toMatchObject({ cp: 4, timetableVerifiedAt: '2026-12-24' });
  expect(course.url).toMatch(/id=306402$/);
  expect(course.exam).toContain('unconfirmed');
  expect(course.exam).not.toContain('June 02/03');
  // VV 306402 (15728-01) and 306403 (15728-02) share the same credits.
  const lectureDays = ['02-26', '03-05', '03-12', '03-19', '04-09', '04-16', '04-23', '04-30', '05-14', '05-21', '05-28', '06-04'];
  const practicalDays = ['02-22', '03-01', '03-08', '03-15', '03-22', '04-05', '04-12', '04-19', '04-26', '05-03', '05-10', '05-24', '05-31'];
  const lectures = lectureDays.map(day => '2027-' + day);
  const practicals = practicalDays.map(day => '2027-' + day);
  expect(course.schedule?.filter(slot => slot.kind === 'lecture').every(slot => slot.day === 'Friday' &&
    slot.time === '10:15 - 12:00' && slot.room === 'Spiegelgasse 1, Seminarraum 00.003')).toBe(true);
  expect(course.schedule?.filter(slot => slot.kind === 'practical').every(slot => slot.day === 'Monday' &&
    slot.time === '14:15 - 15:00' && slot.room === 'Spiegelgasse 1, Seminarraum U1.001')).toBe(true);
  const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
  const preview = previewCalendar(plan, 'fixture', { sems: ['s2'] });
  expect(preview).toMatchObject({ count: 25, omitted: [], courses: [{ dates: [...lectures, ...practicals].sort(), estimated: true }] });
  const expanded = { '101500': [] as string[], '141500': [] as string[] };
  for (const entry of preview.ics.split('BEGIN:VEVENT').slice(1)) {
    const [, start, time] = /DTSTART;TZID=Europe\/Zurich:(\d{8})T(101500|141500)/.exec(entry)!;
    const until = /UNTIL=(\d{8})/.exec(entry)![1];
    const date = new Date(start.replace(/^(....)(..)(..)$/, '$1-$2-$3'));
    for (; date.toISOString().slice(0, 10).replaceAll('-', '') <= until; date.setUTCDate(date.getUTCDate() + 7)) {
      expanded[time as keyof typeof expanded].push(date.toISOString().slice(0, 10));
    }
  }
  expect(expanded['101500']).toEqual(lectures);
  expect(expanded['141500']).toEqual(practicals);
  expect(practicals).not.toContain('2027-03-29');
  expect(practicals).not.toContain('2027-05-17');
  expect(previewCalendar(plan, 'fixture', { startTerm: 'spring-2027', sems: ['s2'] }).count).toBe(0);
});
