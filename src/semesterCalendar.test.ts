import { describe, expect, it } from 'vitest';
import { buildIcs } from './ics';
import { getPlacementWarnings } from './offering';
import { importPlanPayload, exportPlanPayload, PLAN_DISCLAIMER } from './planStorage';
import { assessmentsFor } from './assessments';
import { registrationNoteFor } from './registrationNotes';
import { DEFAULT_START_TERM, SEMESTER_DATE_SOURCE, START_TERMS, semesterPeriod, semestersFor } from './semesterCalendar';
import type { Course, PlanState } from './types';

const course = {
  id: 'ML-45366', code: '45366', title: 'Semester fixture', cp: 6, module: 'Machine Learning Foundations',
  when: 'Fall', type: 'Lecture', schedule: [{day: 'Monday', time: '10:00-11:00', room: 'Fixture'}],
} as Course;
const plan: PlanState = {s1: [course], s2: [course], s3: [course], s4: [course]};

describe('start term', () => {
  it('retains existing cohort labels and flips the season by start term', () => {
    expect(semestersFor().map(term => term.title)).toEqual([
      'Sem 1 · Fall 2026', 'Sem 2 · Spring 2027 · provisional', 'Sem 3 · Fall 2027 · provisional', 'Sem 4 · provisional (Inc. Thesis)',
    ]);
    expect(semestersFor('spring-2027').map(term => term.season)).toEqual(['spring', 'fall', 'spring', 'fall']);
    expect(getPlacementWarnings(course, 's1')).toEqual([]);
    expect(getPlacementWarnings(course, 's1', 'spring-2027')).toHaveLength(1);
    expect(getPlacementWarnings(course, 's2', 'spring-2027')).toEqual([]);
    expect(getPlacementWarnings(course, 's3', 'spring-2027')).toHaveLength(1);
  });

  it('uses the official teaching windows and omits unpublished dates', () => {
    expect(semesterPeriod('s1', 'spring-2027')).toMatchObject({ from: '2027-02-22', until: '2027-06-04', officialSource: SEMESTER_DATE_SOURCE, provisional: false });
    expect(semesterPeriod('s2', 'spring-2032')).toMatchObject({ term: 'fall-2032', from: null, until: null, officialSource: null, provisional: true });
    for (const term of START_TERMS) {
      expect(semesterPeriod('s1', term).officialSource).toBe(SEMESTER_DATE_SOURCE);
    }
    const normal = buildIcs(plan, PLAN_DISCLAIMER);
    expect(normal).toContain('DTSTART;TZID=Europe/Zurich:20260914T100000');
    expect(normal).not.toContain('X-BASELCAL-START-TERM');
    const spring = buildIcs(plan, PLAN_DISCLAIMER, { startTerm: 'spring-2027', sems: ['s1'] });
    expect(spring).toContain('DTSTART;TZID=Europe/Zurich:20270222T100000');
    expect(spring).toMatch(/RRULE:.*UNTIL=20270604T/);
    expect(spring).toContain('X-BASELCAL-SCHEDULE:Planning estimate');
    const later = buildIcs(plan, PLAN_DISCLAIMER, { startTerm: 'fall-2028', sems: ['s1'] });
    expect(later).toContain('DTSTART;TZID=Europe/Zurich:20280918T100000');
    const unknown = buildIcs(plan, PLAN_DISCLAIMER, { startTerm: 'spring-2032', sems: ['s2'] });
    expect(unknown).toContain('X-BASELCAL-PROVISIONAL:fall-2032');
    expect(unknown).not.toContain('BEGIN:VEVENT');
  });

  it('keeps official registration and assessments attached to the actual term', () => {
    expect(registrationNoteFor(course, 's1', 'spring-2027')?.url).toContain('306356');
    expect(registrationNoteFor(course, 's2', 'spring-2027')).toBeUndefined();
    expect(assessmentsFor('ML-17165', 's1', 'spring-2027').sourceUrl).toBeTruthy();
    expect(assessmentsFor('ML-17165', 's2', 'spring-2027').sourceUrl).toBeUndefined();
  });

  it('preserves the legacy interchange shape and validates alternate start terms', () => {
    const regular = exportPlanPayload(plan, 'data-science');
    expect(regular.startTerm).toBeUndefined();
    expect(importPlanPayload(regular)?.startTerm ?? DEFAULT_START_TERM).toBe(DEFAULT_START_TERM);
    const spring = exportPlanPayload(plan, 'data-science', 0, undefined, 'spring-2027');
    expect(importPlanPayload(spring)?.startTerm).toBe('spring-2027');
    expect(importPlanPayload({...spring, startTerm: 'bogus'})).toBeNull();
  });
});
