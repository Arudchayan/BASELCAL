import { expect, test } from 'vitest';
import { assessmentsFor } from './assessments';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import type { Course, PlanState } from './types';

const course = COURSES.find(row => row.id === 'AD-10906') as Course;
const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
const dates = [
  '02-24', '02-25', '03-03', '03-04', '03-10', '03-11', '03-17', '03-18', '03-24',
  '04-07', '04-08', '04-14', '04-15', '04-21', '04-22', '04-28', '04-29',
  '05-05', '05-12', '05-13', '05-19', '05-20', '05-26', '05-27', '06-02', '06-03',
].map(date => `2027-${date}`);

test('Spring 2027 matches all 26 lecture dates, excludes closures, and does not schedule the exam', () => {
  expect(course.cp).toBe(6);
  expect(course.url).toContain('306363');
  const preview = previewCalendar(plan, 'Algorithms', { sems: ['s2'] });
  expect(preview.count).toBe(26);
  expect(preview.courses[0].dates).toEqual(dates);
  expect(preview.ics).toContain('LOCATION:Biozentrum\\, Hörsaal U1.131');
  expect(preview.ics).toContain('LOCATION:Alte Universität\\, Hörsaal -101');
  expect(preview.ics).not.toContain('20270609T');
  expect(assessmentsFor(course.id, 's2')).toEqual({
    sourceUrl: course.url,
    registrationUrl: 'https://philnat.unibas.ch/de/examen/',
    entries: [{ label: 'Written exam', certainty: 'confirmed', slots: [{ date: '2027-06-09', time: null, room: 'Biozentrum U1.101 and U1.131' }], note: 'Register for the exam separately in University of Basel Services.' }],
  });
  expect(assessmentsFor(course.id, 's1').sourceUrl).toBeUndefined();
  expect(assessmentsFor(course.id, 's1').registrationUrl).toBeUndefined();
});
