import { COURSES } from './courses';
import { expect, it } from 'vitest';
import { createPrerequisiteMatcher, findPrerequisiteHints } from './prerequisites';
import type { Course, PlanState } from './types';

const reference = { id: 'a', code: '12345', title: 'Machine Learning' } as Course;
const advanced = { id: 'b', code: '23456', title: 'Applied Models', prerequisites: 'VV 12345-01 or equivalent Machine Learning.' } as Course;
const makePlan = (s1: Course[], s2: Course[] = [], s3: Course[] = []): PlanState => ({ s1, s2, s3, s4: [] });

it('deduplicates exact title and code matches, using advisory wording and original text', () => {
  const hints = findPrerequisiteHints(makePlan([advanced], [], [reference]), [reference, advanced]);
  expect(hints.get('b')).toEqual([{ level: 'info', referenceId: 'a', message: 'VV names Machine Learning; it is planned in Sem 3.', quote: advanced.prerequisites }]);
});
it('includes same semester and missing references but skips earlier ones', () => {
  const catalogue = [reference, advanced];
  expect(findPrerequisiteHints(makePlan([reference, advanced]), catalogue).get('b')?.[0].message).toContain('Sem 1');
  expect(findPrerequisiteHints(makePlan([advanced]), catalogue).get('b')?.[0].message).toContain('not in this plan');
  expect(findPrerequisiteHints(makePlan([reference], [advanced]), catalogue).size).toBe(0);
});
it('does not infer generic references, substrings, URLs or ambiguous numbers', () => {
  const duplicate = { ...reference, id: 'c', title: 'Other Course' };
  const match = createPrerequisiteMatcher([reference, advanced, duplicate]);
  for (const prerequisites of ['basic programming knowledge', 'basic machine learning knowledge', 'X12345 912345', 'see https://example.test/23456', '12345']) {
    expect(match({ ...advanced, prerequisites })).toEqual([]);
  }
  expect(match({ ...advanced, prerequisites: 'Machine Learning' })).toEqual([reference]);
});
it('uses catalogue text instead of a stale or edited plan copy', () => {
  expect(findPrerequisiteHints(makePlan([{ ...advanced, prerequisites: 'fake' }]), [reference, advanced]).get('b')?.[0].quote)
    .toBe(advanced.prerequisites);
});

it('does not turn VV subject background into enrolment in a specific course', () => {
  const match = createPrerequisiteMatcher(COURSES);
  const course = (id: string) => COURSES.find(row => row.id === id)!;
  expect(match(course('ML-45366'))).toEqual([]);
  expect(match({ ...course('ML-45366'), prerequisites: 'Some first introduction to Machine Learning, as for example taught in the course pattern recognition.' })).toEqual([]);
  expect(match(course('ML-66937'))).toEqual([]);
  expect(match(course('S-17164')).map(row => row.id)).toContain('S-45402');
  expect(match(course('E-64376')).map(row => row.id)).toContain('E-64375');
  const named = createPrerequisiteMatcher([reference, advanced]);
  expect(named({ ...advanced, prerequisites: 'The course Machine Learning is recommended, or equivalent study.' })).toEqual([reference]);
});

it('recognizes an official offering note before an explicit prerequisite, not general background', () => {
  const course = (id: string) => COURSES.find(row => row.id === id)!;
  const privacy = course('S-67924');
  const systems = course('S-45402');
  const hints = findPrerequisiteHints(makePlan(
    [{ ...advanced, id: privacy.id }], [], [{ ...reference, id: systems.id }],
  ));
  expect(hints.get(privacy.id)?.map(hint => hint.referenceId)).toEqual([systems.id]);
  const match = createPrerequisiteMatcher(COURSES);
  for (const prerequisites of [
    'Foundations of Distributed Systems (offered in the fall semester) is not a prerequisite.',
    'Foundations of Distributed Systems (as background) is a prerequisite.',
    'Knowledge of Foundations of Distributed Systems (offered in the fall semester) is a prerequisite.',
  ]) {
    expect(match({ ...privacy, prerequisites })).toEqual([]);
  }
});
