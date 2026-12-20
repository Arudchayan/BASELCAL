import { expect, it } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import type { Course, PlanState } from './types';

it('exports the official Spring 2027 Computer Networks lecture dates only', () => {
  const course = COURSES.find(row => row.id === 'S-15728') as Course;
  expect(course).toMatchObject({ cp: 4, timetableVerifiedAt: '2026-12-20' });
  expect(course.url).toMatch(/id=306402$/);
  expect(course.exam).toContain('unconfirmed');
  expect(course.exam).not.toContain('June 02/03');
  const days = ['02-26', '03-05', '03-12', '03-19', '04-09', '04-16', '04-23', '04-30', '05-14', '05-21', '05-28', '06-04'];
  const dates = days.map(day => '2027-' + day);
  expect(course.schedule?.every(slot => slot.day === 'Friday' && slot.time === '10:15 - 12:00' &&
    slot.room === 'Spiegelgasse 1, Seminarraum 00.003')).toBe(true);
  const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
  const preview = previewCalendar(plan, 'fixture', { sems: ['s2'] });
  expect(preview).toMatchObject({ count: 12, omitted: [], courses: [{ dates, estimated: true }] });
  const expanded: string[] = [];
  for (const entry of preview.ics.split('BEGIN:VEVENT').slice(1)) {
    const start = /DTSTART;TZID=Europe\/Zurich:(\d{8})T101500/.exec(entry)![1];
    const until = /UNTIL=(\d{8})/.exec(entry)![1];
    const date = new Date(start.replace(/^(....)(..)(..)$/, '$1-$2-$3'));
    for (; date.toISOString().slice(0, 10).replaceAll('-', '') <= until; date.setUTCDate(date.getUTCDate() + 7)) {
      expanded.push(date.toISOString().slice(0, 10));
    }
  }
  expect(expanded).toEqual(dates);
  expect(previewCalendar(plan, 'fixture', { startTerm: 'spring-2027', sems: ['s2'] }).count).toBe(0);
});
