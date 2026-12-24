import { expect, test } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { coursesByVvId } from './unical';
import type { Course, PlanState } from './types';

test('Spring 2027 Drug Discovery uses the current offering without duplicating credits or adding an exam', () => {
  const course = COURSES.find(row => row.id === 'ML-60876') as Course;
  expect(course.url).toMatch(/id=306164$/);
  expect(course.cp).toBe(2);
  expect(course.eligibleModules).toEqual(['Machine Learning Foundations', 'Electives in Data Science']);
  expect(course.exam).toMatch(/Pass\/fail.*No timed exam/);
  for (const id of ['298446', '306164']) {
    expect(coursesByVvId().get(id)?.map(row => row.id)).toEqual(['ML-60876']);
  }
  const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
  expect(previewCalendar(plan, 'Drug Discovery', { sems: ['s2'] }).count).toBe(12);
});
