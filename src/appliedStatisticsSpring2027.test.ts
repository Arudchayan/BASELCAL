import { expect, test } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { coursesByVvId } from './unical';
import type { Course, PlanState } from './types';

test('Spring 2027 Applied Statistics links the published course without exporting an unannounced meeting or exam', () => {
  const course = COURSES.find(row => row.id === 'E-49935') as Course;
  const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
  expect(course.url).toBe('https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=305401');
  expect(course.cp).toBe(1);
  expect(course.note).toContain('Dates and rooms have not been announced');
  expect(course.exam).toContain('exam on day 3');
  expect(course.schedule).toEqual([]);
  expect(previewCalendar(plan, 'Applied Statistics', { sems: ['s2'] }).count).toBe(0);
  for (const id of ['297916', '305401']) {
    expect(coursesByVvId().get(id)?.map(row => row.id)).toEqual(['E-49935']);
  }
});
