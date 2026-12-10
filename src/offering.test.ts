import { expect, it } from 'vitest';
import { COURSES } from './courses';
import { getPlacementWarnings, parseOffering, type OfferingMeta } from './offering';
import type { Course } from './types';

const seasonal = {
  'Annual course, starts in fall semester': { season: 'both', biennial: false, annual: true },
  'Every 2nd fall sem.': { season: 'fall', biennial: true, annual: false },
  'Every 2nd spring sem': { season: 'spring', biennial: true, annual: false },
  'Every fall sem.': { season: 'fall', biennial: false, annual: false },
  'Every spring sem.': { season: 'spring', biennial: false, annual: false },
  Irregular: { season: 'irregular', biennial: false, annual: false },
  'Learning contract': { season: 'contract', biennial: false, annual: false },
} satisfies Record<string, Omit<OfferingMeta, 'raw'>>;

// These catalog values express progress-relative thesis milestones, not fixed
// lecture seasons. Assert that the parser does not invent a term for them.
const milestone = new Map([
  ['T-PREP', 'Usually after third-semester lectures'],
  ['T-THESIS', 'Usually final semester'],
]);

it('explicitly accounts for every distinct catalog offering without assigning thesis milestones a season', () => {
  const courses = COURSES;
  const actual = new Set(courses.map(({ when }) => when));
  expect([...actual].sort()).toEqual([...Object.keys(seasonal), ...milestone.values()].sort());
  for (const [when, value] of Object.entries(seasonal)) {
    expect(parseOffering(when), when).toEqual({ raw: when, ...value });
  }
  for (const [id, when] of milestone) {
    expect(courses.filter((course) => course.when === when).map((course) => course.id)).toEqual([id]);
    expect(parseOffering(when)).toEqual({ raw: when, season: 'unknown', biennial: false, annual: false });
  }
});

it('respects the two annual Analysis halves across both seasons', () => {
  const courses = COURSES as readonly Course[]; // Same typed catalog boundary as the planner.
  const [first, second] = ['AD-10489-1', 'AD-10489-2'].map((id) => courses.find((course) => course.id === id)!);
  expect(getPlacementWarnings(first, 's1')).toEqual([]);
  expect(getPlacementWarnings(first, 's2')).toEqual([{ level: 'error', message: 'Analysis I half belongs in a Fall semester.' }]);
  expect(getPlacementWarnings(second, 's3')).toEqual([{ level: 'error', message: 'Analysis II half belongs in a Spring semester.' }]);
  expect(getPlacementWarnings(second, 's4')).toEqual([]);
});
