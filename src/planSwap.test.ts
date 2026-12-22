import { describe, expect, it } from 'vitest';
import { movePlannedCourse, previewSwap, rankSwaps, swapCandidate } from './planSwap';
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

  it('ranks the Friday practical by net impact and leaves the active plan unchanged', () => {
    const base = semester([ai, ml, courseById('ML-80986')!]);
    const saved = planToRefs(base);
    const options = [
      { key: 'Wednesday', choice: { practical: '13548-02' } },
      { key: 'Friday', choice: { practical: '13548-03' } },
    ] as const;
    const ranked = rankSwaps(base, 's2', ai.id, [...options]);
    expect(ranked.map(x => [x.key, x.reduction])).toEqual([['Friday', 3], ['Wednesday', 0]]);
    const { removed, introduced, remaining } = ranked[0].preview;
    expect([removed.length, introduced.length, remaining.length]).toEqual([14, 11, 14]);
    expect(removed[0].date).toBe('2027-02-24');
    expect(introduced[0].date).toBe('2027-02-26');
    expect(remaining.every(row => row.timeA === '14:15 - 16:00')).toBe(true);
    expect(planToRefs(base)).toEqual(saved);
    expect(base.s2[1]).toBe(ml);
  });

  it('counts identical Saturday and Sunday imports as two dated clashes', () => {
    const weekend = (id: string, time: string): Course => ({
      ...ai, id, code: id, title: id, schedule: [
        { day: 'Saturday', time, room: 'Test', from: '2027-03-06', until: '2027-03-06' },
        { day: 'Sunday', time, room: 'Test', from: '2027-03-07', until: '2027-03-07' },
      ],
    });
    const active = weekend('active', '10:00 - 12:00');
    const peer = weekend('peer', '10:00 - 11:00');
    const ranked = rankSwaps(semester([active, peer]), 's2', active.id, [
      { key: 'clear', choice: { course: weekend('clear', '12:00 - 13:00') } },
    ]);
    expect(ranked[0].preview.removed.map(x => x.date)).toEqual(['2027-03-06', '2027-03-07']);
    expect(ranked[0].reduction).toBe(2);
  });

  it('subtracts introduced clashes and breaks ties by stable option key', () => {
    const date = '2027-02-24';
    const active = meeting('active', date, '10:00 - 12:00');
    const peer = meeting('peer', date, '10:00 - 11:00');
    const base = semester([active, peer]);
    const candidate = (key: string, slot: string) => ({ key, choice: { course: meeting(key, date, slot) } });
    const options = [candidate('z', '13:00 - 14:00'), candidate('b', '10:15 - 10:45'), candidate('a', '14:00 - 15:00')];
    for (const order of [options, [...options].reverse()]) {
      expect(rankSwaps(base, 's2', active.id, order).map(x => [x.key, x.reduction])).toEqual([['a', 1], ['z', 1], ['b', 0]]);
    }
  });

  it('does not rank unavailable alternatives ahead of a dated one', () => {
    const active = meeting('active', '2027-02-24', '10:00 - 12:00');
    const peer = meeting('peer', '2027-02-24', '10:00 - 11:00');
    const unknown: Course = { ...active, id: 'unknown', schedule: [] };
    const known = meeting('known', '2027-02-24', '10:15 - 10:45');
    const options = [{ key: 'unknown', choice: { course: unknown } }, { key: 'known', choice: { course: known } }];
    const ranked = rankSwaps(semester([active, peer]), 's2', active.id, options);
    expect(ranked.map(x => [x.key, x.reduction, x.preview.alternativeUnpublished]))
      .toEqual([['known', 0, false], ['unknown', 1, true]]);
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

it('cross-semester moves clear the term override without losing credit allocation or the Undo snapshot', () => {
  const allocated = { ...ai, allocatedModule: 'Machine Learning Foundations' as const };
  const before = previewSwap(semester([allocated, ml]), 's2', ai.id, { practical: '13548-03' })!.plan;
  const snapshot = structuredClone(before);
  for (const index of [undefined, 0]) {
    const moved = movePlannedCourse(before, 's2', 0, 's3', index);
    expect(moved.s3).toEqual([allocated]);
    expect(planToRefs(moved).s3).toEqual([{ id: ai.id, allocatedModule: allocated.allocatedModule, practicalChoice: undefined }]);
    expect(rehydratePlan(planToRefs(moved))).toEqual(moved);
    expect(before).toEqual(snapshot);
    expect(before.s2[0].practicalChoice).toBe('13548-03');
  }
});
