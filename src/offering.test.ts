import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { getPlacementWarnings, parseOffering } from './offering';
import type { OfferingMeta } from './offering';
import type { Course } from './types';

const catalogueOfferings = {
  'Every fall sem.': ['fall', false, false],
  'Every spring sem.': ['spring', false, false],
  'Every 2nd fall sem.': ['fall', true, false],
  'Every 2nd spring sem': ['spring', true, false],
  'Annual course, starts in fall semester': ['both', false, true],
  'Learning contract': ['contract', false, false],
  Irregular: ['irregular', false, false],
  // These are plan-relative milestones, not calendar offerings.
  'Usually after third-semester lectures': ['unknown', false, false],
  'Usually final semester': ['unknown', false, false],
} satisfies Record<string, [OfferingMeta['season'], boolean, boolean]>;

describe('course offering classification', () => {
  it('accounts for every distinct catalogue label without inventing seasons', () => {
    expect([...new Set(COURSES.map((course) => course.when))].sort())
      .toEqual(Object.keys(catalogueOfferings).sort());
  });

  it.each(Object.entries(catalogueOfferings))('classifies %s', (raw, [season, biennial, annual]) => {
    expect(parseOffering(raw)).toEqual({ season, biennial, annual, raw });
  });

  it('places Analysis I in fall and Analysis II in spring', () => {
    const first = (COURSES as Course[]).find((course) => course.title === 'Analysis I');
    const second = (COURSES as Course[]).find((course) => course.title === 'Analysis II');
    if (!first || !second) throw new Error('Expected both Analysis offerings in the catalogue');
    expect(getPlacementWarnings(first, 's1')).toEqual([]);
    expect(getPlacementWarnings(first, 's2')).toEqual([
      { level: 'error', message: 'Analysis I half belongs in a Fall semester.' },
    ]);
    expect(getPlacementWarnings(second, 's2')).toEqual([]);
    expect(getPlacementWarnings(second, 's3')).toEqual([
      { level: 'error', message: 'Analysis II half belongs in a Spring semester.' },
    ]);
  });
});
