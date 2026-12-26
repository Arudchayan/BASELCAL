import { expect, it } from 'vitest';
import { taughtCp, thesisChecks, thesisTimeline } from './thesisReadiness';
import { rehydratePlan } from './planStorage';
import example from './examplePlan.json';
import type { Course } from './types';

const course = (id: string, cp: number, module: Course['module'] = 'Mathematical Foundations') =>
  ({ id, cp, module, type: module === 'Admission requirement' ? 'Admission' : 'Foundation' } as Course);

it.each([75, 76, 83, 84])('computes both fixed shortfalls for %i marked taught CP independently of Prep', cp => {
  const taught = course('taught', cp);
  const prep = course('T-PREP', 6, 'Thesis');
  const thesis = course('T-THESIS', 30, 'Thesis');
  const admission = course('AD-fixture', 12, 'Admission requirement');
  const unmarked = course('future', 6);
  const plan = [taught, prep, thesis, admission, unmarked];
  for (const prepMarked of [false, true]) {
    const marks = { taught: true as const, 'T-THESIS': true as const, 'AD-fixture': true as const,
      ...(prepMarked ? { 'T-PREP': true as const } : {}) };
    expect(thesisChecks(plan, marks)).toEqual({ markedTaught: cp, startShort: Math.max(76 - cp, 0),
      presentationShort: Math.max(84 - cp, 0), prep: prepMarked });
  }
  expect(taughtCp(plan)).toBe(cp + 6);
});

it('ignores stale Prep and admission marks, and counts an allocated taught course once', () => {
  const crossListed = { ...course('cross', 8), allocatedModule: 'Electives in Data Science' as const };
  const unmarked = course('unmarked', 4);
  const marks = { cross: true as const, 'T-PREP': true as const, absent: true as const };
  expect(thesisChecks([crossListed, unmarked], marks)).toEqual({ markedTaught: 8, startShort: 68, presentationShort: 76, prep: false });
  expect(taughtCp([crossListed, unmarked])).toBe(12);
  expect(thesisChecks([], marks)).toEqual({ markedTaught: 0, startShort: 76, presentationShort: 84, prep: false });
});

it('separates the current 120 CP example from self-marked progress and does not mutate state', () => {
  const plan = rehydratePlan(example.plan);
  const courses = Object.values(plan).flat();
  const before = JSON.stringify(plan);
  expect(taughtCp(courses)).toBe(84);
  expect(thesisChecks(courses, {})).toEqual({ markedTaught: 0, startShort: 76, presentationShort: 84, prep: false });
  const marks = Object.fromEntries(courses.map(c => [c.id, true as const]));
  expect(thesisChecks(courses, marks)).toEqual({ markedTaught: 84, startShort: 0, presentationShort: 0, prep: true });
  expect(JSON.stringify(plan)).toBe(before);
});

it.each(['s1', 's2', 's3', 's4'] as const)('projects only earlier taught credits for a thesis in %s', term => {
  const plan = rehydratePlan({ s1: ['AD-62060'], s2: [], s3: [], s4: ['T-PREP'], });
  const index = Number(term[1]) - 1;
  for (const courses of Object.values(plan)) courses.push(course('taught', 6));
  plan[term].push(course('T-THESIS', 30, 'Thesis'));
  expect(thesisTimeline(plan)).toEqual({ thesis: index, prep: 3, planned: 24, before: 6 * index });
});

it('does not assume semester 4 or a Prep placement in an incomplete plan', () => {
  expect(thesisTimeline(rehydratePlan({ s1: ['T-THESIS'] }))).toEqual({ thesis: 0, prep: -1, planned: 0, before: 0 });
  expect(thesisTimeline(rehydratePlan({}))).toEqual({ thesis: -1, prep: -1, planned: 0, before: 0 });
});
