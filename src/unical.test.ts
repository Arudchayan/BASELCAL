import { describe, expect, it } from 'vitest';
import { mapEventIdsToCourses, type UnicalResolvedEvent } from './unical';
import { applyResolvedSchedules, countUnicalEnrichment, enrichmentSummary, selectUnicalCourses } from './unicalApply';

const dated = (vvId: string): UnicalResolvedEvent => ({
  vvId,
  schedule: [{ day: 'Thursday', time: '08:15 - 10:00', room: '', from: '2026-09-17', until: '2026-12-17' }],
});
const empty = (vvId: string): UnicalResolvedEvent => ({ vvId, schedule: [] });

describe('countUnicalEnrichment', () => {
  const { matched } = mapEventIdsToCourses(['00302796', '00302775']);

  it('counts only matched courses that received a usable schedule', () => {
    expect(matched).toHaveLength(2);
    expect(countUnicalEnrichment(matched, [dated('302796'), empty('302775')])).toEqual({ updated: 1, catalogOnly: 1 });
    expect(countUnicalEnrichment(matched, [dated('302796'), dated('302775')])).toEqual({ updated: 2, catalogOnly: 0 });
    expect(countUnicalEnrichment(matched, [])).toEqual({ updated: 0, catalogOnly: 2 });
  });

  it('ignores usable schedules for ids that are not matched courses', () => {
    expect(countUnicalEnrichment(matched, [empty('302796'), empty('302775'), dated('999999')])).toEqual({ updated: 0, catalogOnly: 2 });
  });

  it('matches ids with or without leading zeros', () => {
    expect(countUnicalEnrichment(matched, [dated('00302796')])).toEqual({ updated: 1, catalogOnly: 1 });
  });
});

describe('enrichmentSummary', () => {
  it.each([
    [0, 0, ''],
    [0, 2, ' · using catalog times (live date enrich unavailable)'],
    [1, 1, ' · 1 course updated from UniCal'],
    [9, 9, ' · 9 courses updated from UniCal'],
    [1, 2, ' · 1 course updated from UniCal; 1 uses catalog times'],
    [2, 5, ' · 2 courses updated from UniCal; 3 use catalog times'],
  ])('%i of %i', (updated, total, text) => {
    expect(enrichmentSummary(updated, total)).toBe(text);
  });
});

describe('selectUnicalCourses', () => {
  const { matched, unknownIds } = mapEventIdsToCourses(['00302796', '9999999', '00302775']);
  const events = [dated('302796'), empty('302775'), dated('9999999')];
  const courses = applyResolvedSchedules(matched, events);

  it('keeps only selected matched courses and their own enrichment', () => {
    expect(unknownIds).toEqual(['9999999']);
    expect(selectUnicalCourses(courses, new Set([courses[1].id, '9999999']), events))
      .toEqual({ courses: [courses[1]], enrichedCount: 0 });
    expect(selectUnicalCourses(courses, new Set([courses[0].id]), events))
      .toEqual({ courses: [courses[0]], enrichedCount: 1 });
  });

  it('retains original match order regardless of selection order; zero is empty', () => {
    expect(selectUnicalCourses(courses, new Set([courses[1].id, courses[0].id]), events))
      .toEqual({ courses, enrichedCount: 1 });
    expect(selectUnicalCourses(courses, new Set(), events)).toEqual({ courses: [], enrichedCount: 0 });
    expect(courses).toHaveLength(2);
  });
});
