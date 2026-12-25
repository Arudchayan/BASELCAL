import { describe, expect, it } from 'vitest';
import { canReplaceWithUnical, laterUnicalPlacement } from './unicalSelection';
import type { Course, PlanState } from './types';

const course = (id: string, group?: string) => ({ id, projectVariantGroup: group }) as Course;
const a = course('A'), b = course('B'), c = course('C','project'), d = course('D','project');
const plan = { s1: [a], s2: [b], s3: [d], s4: [] } as PlanState;
describe('UniCal replacement eligibility', () => {
  it('allows S1 reimport but protects placements/variants in every later semester', () => {
    expect(laterUnicalPlacement(a, plan)).toBeUndefined();
    expect(laterUnicalPlacement(b, plan)).toBe('s2');
    expect(laterUnicalPlacement(c, plan)).toBe('s3');
    expect(laterUnicalPlacement(d, { ...plan, s3: [], s4: [d] })).toBe('s4');
    expect(canReplaceWithUnical([a], plan)).toBe(true);
    expect(canReplaceWithUnical([b], plan)).toBe(false);
    expect(canReplaceWithUnical([a,c], plan)).toBe(false);
  });
  it('rejects empty, duplicate and conflicting variant confirmations', () => {
    expect(canReplaceWithUnical([], plan)).toBe(false);
    expect(canReplaceWithUnical([a,a], plan)).toBe(false);
    expect(canReplaceWithUnical([c,d], { ...plan, s3: [] })).toBe(false);
  });
  it('revalidates against current plan if a once-eligible course moves before commit', () => {
    expect(canReplaceWithUnical([a], plan)).toBe(true);
    expect(canReplaceWithUnical([a], { ...plan, s1: [], s4: [a] })).toBe(false);
    expect(plan.s1).toEqual([a]);
  });
});
