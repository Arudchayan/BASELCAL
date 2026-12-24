import { expect, it } from 'vitest';
import { assessmentsFor } from './assessments';
import { sessionMeetsInWeek } from './conflicts';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import type { Course, PlanState } from './types';

it('keeps both Modern Reinforcement Learning Friday slots on their published Spring 2027 dates only', () => {
  const course = COURSES.find(item => item.id === 'ML-78174') as Course;
  const url = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306380';
  const dates = '02-26 03-05 03-12 03-19 04-09 04-16 04-23 04-30 05-14 05-21 05-28 06-04'
    .split(' ').map(day => `2027-${day}`);
  expect(course.url).toBe(url);
  expect(course.cp).toBe(4);
  const sessions = (date: string) =>
    course.schedule!.filter(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate(date)!)));
  for (const date of dates) {
    const slots = sessions(date);
    expect(slots.map(slot => slot.time)).toEqual(['14:15 - 16:00', '16:15 - 17:00']);
    expect(slots.every(slot => slot.room === 'Spiegelgasse 1, Seminarraum 00.003')).toBe(true);
  }
  for (const date of ['2027-03-26', '2027-04-02', '2027-05-07']) expect(sessions(date)).toHaveLength(0);
  const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
  const preview = previewCalendar(plan, 'VV dates', { sems: ['s2'] });
  expect(preview.count).toBe(24);
  expect(preview.courses[0].dates).toEqual(dates.flatMap(date => [date, date]));
  expect(preview.omitted).toEqual([]);
  for (const start of ['20270226', '20270409', '20270514']) {
    expect(preview.ics).toContain(`DTSTART;TZID=Europe/Zurich:${start}T141500`);
    expect(preview.ics).toContain(`DTSTART;TZID=Europe/Zurich:${start}T161500`);
  }
  expect(preview.ics).not.toContain('20260713');
  expect(preview.ics).not.toContain('Written exam');
  expect(assessmentsFor(course.id, 's2')).toMatchObject({
    sourceUrl: url, entries: [{ label: 'Written exam', certainty: 'unconfirmed' }],
  });
  expect(assessmentsFor(course.id, 's1').sourceUrl).toBeUndefined();
});
