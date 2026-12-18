import { afterEach, expect, it, vi } from 'vitest';
import {
  clearOwnerBrowserData, completionStorageKey, exportPlanPayload,
  importPlanPayload, loadCompletion, rehydratePlan, saveJson,
} from './planStorage';
import { evaluatePack } from './degrees/ruleEngine';
import { getPackRules } from './degrees/registry';

afterEach(() => vi.unstubAllGlobals());

const plan = rehydratePlan({ s1: [{ id: 'ML-45401', allocatedModule: 'Electives in Data Science' }, 'M-12246'] });

it('stores per programme, validates marks on read, and wipes them on sign out', () => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  });
  vi.stubGlobal('sessionStorage', { removeItem: vi.fn() });
  saveJson(completionStorageKey('data-science'), { 'ML-45401': true, 'M-12246': 1, unplanned: true });
  saveJson(completionStorageKey('mathematics'), { 'M-12246': true });
  expect(loadCompletion('data-science', plan)).toEqual({ 'ML-45401': true });
  expect(loadCompletion('mathematics', plan)).toEqual({ 'M-12246': true });
  expect(loadCompletion('computer-science', plan)).toEqual({});
  clearOwnerBrowserData();
  expect(entries.size).toBe(0);
});

it('uses current allocations for earned credits and never accepts unplanned marks', () => {
  const payload = exportPlanPayload(plan, 'data-science', 0);
  expect(payload).not.toHaveProperty('completed');
  const result = importPlanPayload({ ...payload, completed: JSON.parse('{"ML-45401":true,"unplanned":true,"__proto__":true}') });
  expect(result?.completed).toEqual({ 'ML-45401': true });
  const rules = getPackRules('data-science');
  const earned = evaluatePack(result!.plan.s1.filter(({ id }) => result?.completed?.[id]), rules, 0);
  const planned = evaluatePack(plan.s1, rules, 0);
  expect(earned.stats.electives).toBeGreaterThan(0);
  expect(earned.stats.ml).toBe(0);
  expect(earned.stats.mscTotal).toBeLessThan(planned.stats.mscTotal);
});
