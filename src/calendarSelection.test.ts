import { describe, expect, it } from 'vitest';
import { calendarSelection } from './calendarSelection';
import type { Course, PlanState } from './types';

const a = {
  id: 'a', code: 'A', title: 'Selected lecture', cp: 3, module: 'Electives in Data Science',
  schedule: [{ day: 'Friday', time: '10:15 - 12:00', from: '2026-11-20', until: '2026-12-04', room: 'Room A' }],
} as Course;
const b = {
  ...a, id: 'b', code: 'B', title: 'Tentative lecture',
  schedule: [{ day: 'Wednesday', time: '15:15 - 17:00', from: '2027-02-24', until: '2027-06-02', room: 'Room B' }],
} as Course;
const undated = { ...a, id: 'unknown', code: 'Unknown', schedule: [{ day: 'Friday', time: '08:15 - 10:00' }] } as Course;
const plan = (): PlanState => ({ s1: [a, undated], s2: [b], s3: [], s4: [] });

describe('calendar export selection', () => {
  it('defaults to the exact original preview, lists only exportable courses, and preserves omissions', () => {
    const model = calendarSelection(plan(), 'fixture', {});
    expect(model.choices.map(course => course.id)).toEqual(['s1-a', 's2-b']);
    expect(model.initial.count).toBe(16);
    expect(model.initial.omitted[0].reason).toBe('Meeting date range is not confirmed');
    expect(model.review(model.all).preview.ics).toBe(model.initial.ics);
  });

  it('exports only chosen course meetings, retaining original exclusions and exact dates', () => {
    const original = plan();
    const before = JSON.stringify(original);
    const model = calendarSelection(original, 'fixture', {});
    const one = model.review(new Set(['s1-a']));
    expect(one.preview.count).toBe(2);
    expect(one.preview.courses[0].dates).toEqual(['2026-11-20', '2026-12-04']);
    expect(one.preview.breaks).toEqual(['2026-11-27 · Dies Academicus']);
    expect(one.preview.ics).toContain('SUMMARY:A — Selected lecture');
    expect(one.preview.ics).not.toContain('Tentative lecture');
    expect(one.options.courseIds).toEqual(['a']);
    expect(JSON.stringify(original)).toBe(before);
    expect(model.review(model.all).preview.ics).toBe(model.initial.ics);
  });

  it('zero and unknown selection produce no VEVENT or broadened export', () => {
    const model = calendarSelection(plan(), 'fixture', {});
    for (const keys of [[], ['unknown'], ['s2-a']]) {
      const preview = model.review(new Set(keys)).preview;
      expect(preview.count).toBe(0);
      expect(preview.ics).not.toContain('BEGIN:VEVENT');
      expect(preview.courses).toEqual([]);
    }
  });

  it('keeps original semester/single-course scope and snapshots mutable input', () => {
    const original = structuredClone(plan());
    const model = calendarSelection(original, 'fixture', { sems: ['s1'], courseIds: ['a'] });
    original.s1[0].schedule![0].time = '12:00 - 14:00';
    original.s2.push(original.s1[0]);
    expect(model.choices.map(course => course.id)).toEqual(['s1-a']);
    expect(model.review(new Set(['s1-a', 's2-b'])).preview.ics).toBe(model.initial.ics);
    expect(model.review(model.all).preview.ics).toContain('DTSTART;TZID=Europe/Zurich:20261120T101500');
    expect(model.review(model.all).preview.ics).not.toContain('DTSTART;TZID=Europe/Zurich:20261120T120000');
  });

  it('same ID in distinct semester allocations does not cross-select', () => {
    const snapshot: PlanState = { s1: [a], s2: [{ ...b, id: a.id }], s3: [], s4: [] };
    const model = calendarSelection(snapshot, 'fixture', {});
    const chosen = model.review(new Set(['s2-a']));
    expect(chosen.preview.courses.map(course => course.id)).toEqual(['s2-a']);
    expect(chosen.preview.count).toBe(14);
    expect(chosen.preview.ics).toContain('Tentative lecture');
    expect(chosen.preview.ics).not.toContain('Selected lecture');
  });
});
