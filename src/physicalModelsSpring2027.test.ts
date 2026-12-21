import { expect, test } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { coursesByVvId } from './unical';
import type { Course, PlanState } from './types';

test('Physical Models keeps its four credits and both catalogue IDs, without inventing an exam event', () => {
  const course = COURSES.find(row => row.id === 'E-74535') as Course;
  expect(course.cp).toBe(4);
  expect(course.url).toMatch(/id=305442$/);
  expect(course.exam).toContain('not published');
  for (const id of ['297979', '305442']) {
    expect(coursesByVvId().get(id)?.map(row => row.id)).toEqual(['E-74535']);
  }
  const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
  expect(previewCalendar(plan, 'Physical Models', { sems: ['s2'] }).count).toBe(28);
});
