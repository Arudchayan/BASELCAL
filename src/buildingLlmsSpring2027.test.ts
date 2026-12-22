import { expect, it } from 'vitest';
import { assessmentsFor } from './assessments';
import { COURSES } from './courses';

it('shows the Spring 2027 Building Large Language Models assessment without scheduling an exam', () => {
  const course = COURSES.find(item => item.id === 'ML-80986');
  const spring = assessmentsFor('ML-80986', 's2');
  expect(spring.sourceUrl).toBe('https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306885#perf');
  expect(spring.entries).toEqual([{
    label: 'Continuous assessment',
    certainty: 'unconfirmed',
    note: 'Register by enrolling in the course; no repeat exam. Tasks and dates are not published.',
  }]);
  expect(course?.exam).toBe(`${spring.entries[0].label}. ${'note' in spring.entries[0] ? spring.entries[0].note : ''}`);
  expect(assessmentsFor('ML-80986', 's1').sourceUrl).toBeUndefined();
  expect(assessmentsFor('ML-80986', 's3').sourceUrl).toBeUndefined();
});
