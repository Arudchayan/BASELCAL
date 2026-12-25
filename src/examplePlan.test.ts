import { afterEach, expect, it, vi } from 'vitest';
import { COURSES } from './courses';
import example from './examplePlan.json';
import { previewCalendar } from './ics';
import { applyResolvedSchedules } from './unicalApply';
import { buildShareUrl } from './share';
import { movePlannedCourse } from './planSwap';
import {
  exportPlanPayload, importPlanPayload, loadPlanForProgramme, planStorageKey,
  rehydratePlan, savePlanForProgramme, saveStartTerm,
} from './planStorage';

afterEach(() => vi.unstubAllGlobals());

it('keeps the cohort example complete and exports only dated meetings from published terms', () => {
  const plan = rehydratePlan(example.plan);
  expect(Object.values(plan).map(courses => courses.reduce((sum, c) => sum + c.cp, 0))).toEqual([31, 24, 31, 34]);
  expect(Object.values(plan).flat().map(c => c.id)).toEqual(expect.arrayContaining(['M-66096', 'ML-17165', 'S-45402']));
  const preview = previewCalendar(plan, 'fixture', {});
  expect(preview.courses.find(c => c.id === 's2-ML-17165')?.dates).toHaveLength(42);
  expect(preview.courses.find(c => c.id === 's2-S-15728')?.dates).toContain('2027-02-22');
  expect(preview.courses.find(c => c.id === 's2-S-15728')?.dates).not.toContain('2027-03-29');
  expect(preview.courses.find(c => c.id === 's1-S-15731')?.dates).not.toContain('2027-01-08');
  for (const sem of ['s3', 's4'] as const) expect(previewCalendar(plan, 'fixture', { sems: [sem] }).count).toBe(0);
});

it('persists only local, same-section and same-term UniCal dates without changing portable refs', () => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  });
  vi.stubGlobal('window', { location: { origin: 'https://example.invalid', pathname: '/', search: '' } });
  const plan = rehydratePlan({ s1: ['E-10684'] });
  const source = applyResolvedSchedules(plan.s1, [{ vvId: '302021', schedule: [{
    day: 'Friday', time: '10:15 - 12:00', room: 'Fixture room', from: '2026-12-04', until: '2026-12-11',
  }] }])[0];
  const imported = { ...plan, s1: [{ ...source, importedTimetable: { section: '302021', term: 'fall-2026' as const } }] };
  const expected = exportPlanPayload(plan, 'data-science', 0);
  expect(exportPlanPayload(imported, 'data-science', 0).plan).toEqual(expected.plan);
  expect(savePlanForProgramme('data-science', imported)).toBe(true);
  const restored = loadPlanForProgramme('data-science');
  expect(previewCalendar(restored, 'fixture', {}).courses[0]?.dates).toEqual(['2026-12-04', '2026-12-11']);
  expect(exportPlanPayload(restored, 'data-science', 0).plan).toEqual(expected.plan);
  expect(buildShareUrl(restored, 'data-science', 0)).toBe(buildShareUrl(plan, 'data-science', 0));
  expect(importPlanPayload(exportPlanPayload(restored, 'data-science', 0))?.plan.s1[0].importedTimetable).toBeUndefined();
  const moved = movePlannedCourse(restored, 's1', 0, 's2');
  expect(moved.s2[0].importedTimetable).toBeUndefined();
  const key = planStorageKey('data-science');
  const saved = entries.get(key)!;
  const wrong = JSON.parse(saved);
  wrong.s1[0].unical.section = '999999';
  entries.set(key, JSON.stringify(wrong));
  expect(loadPlanForProgramme('data-science').s1[0].schedule).toEqual(COURSES.find(c => c.id === 'E-10684')?.schedule);
  const malformed = JSON.parse(saved);
  malformed.s1[0].unical.rows[0].from = '2026-12-40';
  entries.set(key, JSON.stringify(malformed));
  expect(loadPlanForProgramme('data-science').s1[0].importedTimetable).toBeUndefined();
  entries.set(key, saved);
  saveStartTerm('data-science', 'spring-2027');
  expect(loadPlanForProgramme('data-science').s1[0].importedTimetable).toBeUndefined();
});
