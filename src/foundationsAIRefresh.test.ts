import { expect, it } from 'vitest';
import { COURSES } from './courses';

it('shows the official Spring 2027 Foundations of AI assessment and objectives', () => {
  const course = COURSES.find(({ id }) => id === 'ML-13548');
  expect(course).toMatchObject({ cp: 8, url: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306384' });
  expect(course?.exam).toContain('23 June 2027, 14:00–16:00; room unpublished');
  expect(course?.exam).toContain('Grade: exam only');
  expect(course?.exam).toContain('Submit all exercise sheets and discuss solutions in half of sessions');
  expect(course?.exam).toContain('Course registration covers the exam; no separate repeat exam');
  expect(course?.syllabus).toContain('Select, implement and evaluate standard algorithms to solve AI problems.');
  const schedule = course?.schedule ?? [];
  expect(schedule.length).toBeGreaterThan(0);
  expect(schedule.every((row) => 'kind' in row && (row.kind === 'lecture' || row.kind === 'practical'))).toBe(true);
});
