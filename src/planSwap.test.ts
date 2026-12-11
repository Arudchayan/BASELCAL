import { describe, expect, it } from 'vitest';
import { previewSwap, swapCandidate } from './planSwap';
import { courseById, planToRefs, rehydratePlan } from './planStorage';
import type { Course, PlanState } from './types';

const ai = courseById('ML-13548')!;
const ml = courseById('ML-17165')!;
const semester = (s2: Course[]): PlanState => ({ s1: [], s2, s3: [], s4: [] });
const meeting = (id: string, from: string, time: string): Course => ({
  ...ai, id, code: id, title: id, schedule: [{ day: 'Wednesday', time, room: 'Test', from, until: from }],
});

describe('date-aware swap preview', () => {
  it('shows the 14 removed AI practical overlaps and 14 retained lectures', () => {
    const base = semester([ai, ml]);
    const result = previewSwap(base, 's2', ai.id, { practical: '13548-03' })!;
    expect(result.removed).toHaveLength(14);
    expect(result.remaining).toHaveLength(14);
    expect(result.introduced).toHaveLength(0);
    expect(result.removed.every(row => row.timeA === '16:15 - 18:00')).toBe(true);
    expect(result.remaining.every(row => row.timeA === '14:15 - 16:00')).toBe(true);
    expect(result.removed.some(row => row.date === '2027-03-31')).toBe(false);
    expect(result.creditDelta).toBe(0);
    expect(base.s2).toEqual([ai, ml]);
    expect(rehydratePlan(planToRefs(result.plan))).toEqual(result.plan);
    expect(planToRefs(base)).toEqual({ s1: [], s2: [ai.id, ml.id], s3: [], s4: [] });
  });

  it('separates same-pair sessions and classifies introduced dates', () => {
    const a = meeting('A', '2027-02-24', '10:00 - 11:30');
    const b = meeting('B', '2027-02-24', '10:45 - 11:15');
    b.schedule!.push({ ...b.schedule![0], time: '11:20 - 11:40' });
    const c = meeting('C', '2027-03-03', '10:30 - 11:15');
    const d = meeting('D', '2027-03-03', '10:40 - 11:20');
    const unknown: Course = { ...ai, id: 'unpublished', schedule: [] };
    const base = semester([a, b, d, unknown]);
    const out = previewSwap(base, 's2', a.id, { course: { ...c, cp: 6 } })!;
    expect(out.removed.map(x => x.date)).toEqual(['2027-02-24', '2027-02-24']);
    expect(out.introduced.map(x => x.date)).toEqual(['2027-03-03']);
    expect(out.unpublished).toEqual([unknown]);
    expect(out.creditDelta).toBe(-2);
    expect(base.s2[0]).toBe(a);
    expect(swapCandidate(base, 's2', a.id, { course: b })).toBeNull();
  });
});
