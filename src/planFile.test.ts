import { expect, it, vi } from 'vitest';
import { exportPlanPayload, importPlanPayload, rehydratePlan } from './planStorage';
import { reviewPlanFile } from './planFile';
import { getPackRules } from './degrees/registry';

const refs = { s1: ['ML-45401'] };
const plan = rehydratePlan(refs);
const portable = exportPlanPayload(plan, 'data-science');
const current = {
  plan, admissionTarget: 0, startTerm: 'fall-2026' as const,
  completedCount: 0, noteCount: 1, wishlistCount: 0,
  packRules: getPackRules('data-science'),
};

it('preserves compatible backups, including partial legacy maps', () => {
  for (const payload of [refs, { version: 2, plan: refs }, { version: 3, plan: refs }, portable]) {
    expect(importPlanPayload(payload)?.plan).toEqual(plan);
  }
});

it('rejects invalid semester contents before replacing anything', () => {
  for (const invalid of [{}, [], { ...refs, s2: {} }, { s1: [null] }, { s1: [{ id: '' }] },
    { s1: Array(2049).fill('unknown') }]) {
    expect(importPlanPayload(invalid)).toBeNull();
    expect(importPlanPayload({ ...portable, plan: invalid })).toBeNull();
    expect(importPlanPayload({ version: 3, plan: invalid })).toBeNull();
  }
  for (const extra of [{ notes: [] }, { notes: { a: true } }, { shortlist: [5] }, { shortlist: ['T-PREP', 'T-PREP'] }]) {
    expect(importPlanPayload({ version: 2, plan: refs, ...extra })).toBeNull();
  }
});

it('does not read oversized files or accept an all-dropped board', async () => {
  const apply = vi.fn();
  const text = vi.fn();
  const large = { size: 5242881, text } as unknown as File;
  expect((await reviewPlanFile(large, current, apply)).variant).toBe('alert');
  expect(text).not.toHaveBeenCalled();
  const file = new File([JSON.stringify({ s1: ['GONE'] })], 'plan.json');
  const request = await reviewPlanFile(file, current, apply);
  expect(request.variant).toBe('alert');
  request.onConfirm();
  expect(apply).not.toHaveBeenCalled();
});

it('requires confirmation to restore an intentionally empty export', async () => {
  const apply = vi.fn();
  const file = new File([JSON.stringify({ ...portable, plan: { s1: [], s2: [], s3: [], s4: [] } })], 'plan.json');
  const request = await reviewPlanFile(file, current, apply);
  expect(request.message).toContain('clear your board');
  expect(apply).not.toHaveBeenCalled();
  request.onConfirm();
  expect(apply).toHaveBeenCalledOnce();
});
