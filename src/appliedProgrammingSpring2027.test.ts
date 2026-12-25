import { expect, it } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import type { Course, PlanState } from './types';

it('shows Spring 2027 Applied Programming Projects admission without changing either timetable', () => {
  const course = COURSES.find(({ id }) => id === 'E-64323') as Course;
  expect(course).toMatchObject({ cp: 3, url: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=307587' });
  expect(course.note).toContain('Application required; max. 12');
  expect(course.note).toContain('Self Services, then in ADAM');
  expect(course.note).toContain('Digital Humanities students have priority if oversubscribed');
  expect(course.note).toContain('No auditors. German in Spring 2027; English in Fall 2026.');
  expect(course.prerequisites).toContain('Demonstrated basic programming knowledge');
  expect(course.exam).toContain('pass/fail');
  expect(course.exam).toContain('No separate repeat exam');
  expect(course.syllabus).toEqual(['Carry out a small software project on a topic of your choice; using AI tools is encouraged.']);
  const plan: PlanState = { s1: [course], s2: [course], s3: [], s4: [] };
  expect(previewCalendar(plan, 'Fall', { sems: ['s1'] })).toMatchObject({ count: 13 });
  const spring = previewCalendar(plan, 'Spring', { sems: ['s2'] });
  expect(spring).toMatchObject({ count: 13 });
  expect(spring.courses[0].dates).not.toContain('2027-03-29');
  expect(spring.courses[0].dates).not.toContain('2027-05-17');
  expect(spring.courses[0].dates.at(-1)).toBe('2027-05-31');
});
