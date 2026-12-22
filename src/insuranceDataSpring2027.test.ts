import { expect, test } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { coursesByVvId } from './unical';
import type { Course, PlanState } from './types';

test('Spring 2027 Insurance Data Analytics uses the current offering without duplicating credits or adding an exam', () => {
  const course = COURSES.find(row => row.id === 'E-58492') as Course;
  expect(course.url).toMatch(/id=305291$/);
  expect(course.cp).toBe(4);
  expect(course.module).toBe('Electives in Data Science');
  expect(course.syllabus).toEqual([
    'Apply machine learning to pricing and reserving in life and non-life insurance.',
    'Prepare and present an assigned topic.',
  ]);
  expect(course.exam).toMatch(/mündliche Prüfung/);
  for (const id of ['289773', '305291']) {
    expect(coursesByVvId().get(id)?.map(row => row.id)).toEqual(['E-58492']);
  }
  const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
  expect(previewCalendar(plan, 'Insurance Data Analytics', { sems: ['s2'] }).count).toBe(12);
});
