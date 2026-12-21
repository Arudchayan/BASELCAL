import { expect, it } from 'vitest';
import { COURSES } from './courses';
import { sessionKindLabel } from './sessionKind';
import type { Course } from './types';

const course = (id: string) => COURSES.find((item) => item.id === id) as Course;

it('labels lectures, practicals and seminars from the published sections', () => {
  const ml = course('ML-17165');
  expect(ml.schedule!.filter((s) => s.day === 'Wednesday' && s.time === '16:15 - 18:00').every((s) => s.kind === 'practical')).toBe(true);
  expect(ml.schedule!.filter((s) => !(s.day === 'Wednesday' && s.time === '16:15 - 18:00')).every((s) => s.kind === 'lecture')).toBe(true);

  const geometry = course('M-81076');
  expect(geometry.schedule!.filter((s) => s.day === 'Monday').every((s) => s.kind === 'practical')).toBe(true);
  expect(geometry.schedule!.filter((s) => s.day === 'Tuesday').every((s) => s.kind === 'lecture')).toBe(true);

  expect(course('ML-80986').schedule!.every((s) => s.kind === 'lecture-practical')).toBe(true);
  expect(course('ML-45366').schedule!.every((s) => s.kind === 'seminar')).toBe(true);
  expect(course('AD-62061').schedule!.every((s) => s.kind === 'practical')).toBe(true);
  expect(sessionKindLabel('practical')).toBe('PRAC');
  expect(sessionKindLabel(undefined)).toBeUndefined();
});
