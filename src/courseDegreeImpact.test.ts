import { expect, it } from 'vitest';
import { courseDegreeImpact } from './courseDegreeImpact';
import type { Course, CourseModule, PlanState } from './types';

const math = 'Mathematical Foundations';
const electives = 'Electives in Data Science';
function course(id: string, cp: number, module: CourseModule, extra: Partial<Course> = {}): Course {
  return { id, code: id, title: id, cp, module, type: 'Lecture', when: '', lang: '', priority: '', note: '', url: '', ...extra } as Course;
}
const board = (...courses: Course[]): PlanState => ({ s1: courses, s2: [], s3: [], s4: [] });

it('uses the exact rule engine for a foundation minimum and its aggregate', () => {
  const p = board(course('base', 18, math));
  const result = courseDegreeImpact(course('candidate', 6, math), p, true);
  expect(result.impact).toContain('Mathematical Foundations: 18 → 24 CP (target 18; minimum met)');
  expect(result.impact).toContain('Foundations Sum: 18 → 24 CP (target 64; 40 CP short)');
  expect(result.impact).not.toContain('over exact target');
});

it('distinguishes exact elective met, shortage and overshoot', () => {
  const candidate = course('candidate', 3, electives);
  expect(courseDegreeImpact(candidate, board(course('base', 17, electives)), true).impact)
    .toContain('17 → 20 CP (target 20; exact target met)');
  expect(courseDegreeImpact(candidate, board(course('base', 19, electives)), true).impact)
    .toContain('19 → 22 CP (target 20; 2 CP over exact target)');
  expect(courseDegreeImpact(candidate, board(course('base', 10, electives)), true).impact)
    .toContain('10 → 13 CP (target 20; 7 CP short)');
});

it('previews each cross-listed allocation separately, preserving current allocations and all bytes', () => {
  const plan = board(course('allocated', 8, math, { eligibleModules: [math, electives], allocatedModule: electives }));
  const candidate = course('cross-listed', 8, math, { eligibleModules: [math, electives], allocatedModule: electives });
  const before = JSON.stringify({ plan, candidate });
  const result = courseDegreeImpact(candidate, plan, true);
  expect(result.impact).toContain('Default allocation: Mathematical Foundations');
  expect(result.impact).toContain('Mathematical Foundations: 0 → 8 CP');
  expect(result.impact).not.toContain('Electives in Data Science:');
  expect(result.alternatives).toContain('Hypothetical only — Electives in Data Science');
  expect(result.alternatives).toContain('Electives in Data Science: 8 → 16 CP');
  expect(result.alternatives).not.toContain('Mathematical Foundations:');
  expect(JSON.stringify({ plan, candidate })).toBe(before);
});

it('never treats admission as an MSc bucket or invents a personal target', () => {
  const result = courseDegreeImpact(course('admission', 8, 'Admission requirement', { type: 'Admission' }), board(), true);
  expect(result.impact).toContain('+8 CP towards your configurable admission requirement');
  expect(result.impact).toContain('not part of the MSc total');
  expect(result.impact).not.toContain('target 0');
});

it('blocks duplicate IDs, mutually exclusive variants and other disabled additions', () => {
  const candidate = course('variant-6', 6, math, { projectVariantGroup: 'ml-project' });
  const other = course('variant-12', 12, math, { projectVariantGroup: 'ml-project' });
  expect(courseDegreeImpact(candidate, { ...board(), s4: [candidate] }, false).impact).toBe('Already planned — no additional CP');
  expect(courseDegreeImpact(candidate, { ...board(), s3: [other] }, true).impact).toBe('Project variant already planned — no additional CP');
  expect(courseDegreeImpact(candidate, board(), false).impact).toBe('Cannot add to this plan — no additional CP');
});

it('includes exact MSc total, not configurable grand total, when a hypothetical addition changes it', () => {
  const result = courseDegreeImpact(course('candidate', 3, electives), board(course('base', 118, math)), true);
  expect(result.impact).toContain('MSc Total: 118 → 121 CP (target 120; 1 CP over exact target)');
  expect(result.impact).not.toContain('Grand Total');
});
