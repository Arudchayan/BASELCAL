import { expect, it } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { isStaleWatch } from './coveragePolicy';
import type { Course, PlanState } from './types';

const course = (id: string) => COURSES.find((item) => item.id === id) as Course;
const previewFor = (id: string) => {
  const plan: PlanState = { s1: [], s2: [course(id)], s3: [], s4: [] };
  return previewCalendar(plan, 'Spring 2027 refresh', { sems: ['s2'] });
};
const datesFor = (id: string) => previewFor(id).courses[0].dates;
const expectNoDates = (id: string, closed: string[]) => {
  const dates = datesFor(id);
  for (const date of closed) expect(dates, date).not.toContain(date);
};

it('refreshes the stale Spring 2027 catalogue rows with dated meetings', () => {
  const analysis = course('AD-10489-2');
  expect(analysis).toMatchObject({ cp: 0, lecturer: 'Gianluca Crippa', lang: 'German' });
  expect(analysis.url).toContain('id=306169');
  expect(previewFor('AD-10489-2')).toMatchObject({ count: 24, omitted: [] });
  expectNoDates('AD-10489-2', ['2027-03-25', '2027-03-26', '2027-04-01', '2027-04-02', '2027-05-06', '2027-05-07']);

  const functional = course('M-27334');
  expect(functional).toMatchObject({ lecturer: 'Umberto Pappalettera', cp: 4 });
  expect(functional.url).toContain('id=306102');
  expect(previewFor('M-27334')).toMatchObject({ count: 24, omitted: [] });
  expectNoDates('M-27334', ['2027-03-25', '2027-03-26', '2027-04-01', '2027-04-02', '2027-05-06', '2027-05-07']);

  const functionalPractical = course('M-27335');
  expect(functionalPractical).toMatchObject({ lecturer: 'Umberto Pappalettera', cp: 4 });
  expect(functionalPractical.url).toContain('id=306105');
  expect(functionalPractical.note).toContain('section 03');
  expect(previewFor('M-27335')).toMatchObject({ count: 14, omitted: [] });
  expectNoDates('M-27335', ['2027-03-31']);

  const diffusion = course('ML-77778');
  expect(diffusion).toMatchObject({ cp: 6, lecturer: 'Ivan Dokmanić' });
  expect(diffusion.url).toContain('id=306367');
  expect(diffusion.exam).toContain('2026 exam');
  expect(previewFor('ML-77778')).toMatchObject({ count: 26, omitted: [] });
  expect(diffusion.schedule!.filter((slot) => slot.day === 'Thursday').every((slot) => slot.room === 'Spiegelgasse 5, Seminarraum 05.001')).toBe(true);
  expectNoDates('ML-77778', ['2027-03-25', '2027-03-30', '2027-04-01', '2027-05-06']);

  const insurance = course('E-58492');
  expect(insurance).toMatchObject({ cp: 4, lang: 'German' });
  expect(insurance.url).toContain('id=305291');
  expect(insurance.schedule!.every((slot) => slot.time === '11:15 - 13:00')).toBe(true);
  expect(previewFor('E-58492')).toMatchObject({ count: 12, omitted: [] });
  expectNoDates('E-58492', ['2027-03-26', '2027-04-02', '2027-05-07']);

  const adverse = course('E-28935');
  expect(adverse).toMatchObject({ cp: 1, lang: 'German' });
  expect(adverse.url).toContain('id=306067');
  expect(previewFor('E-28935')).toMatchObject({ count: 6, omitted: [] });
  expect(datesFor('E-28935').at(-1)).toBe('2027-04-16');
});

it('adds the new Spring 2027 module-tree courses with their published slots', () => {
  const complexGeometry = course('M-81076');
  expect(complexGeometry).toMatchObject({
    title: 'Complex Geometry', cp: 6, module: 'Mathematical Foundations', lang: 'English', lecturer: 'Antoine Pinardin',
  });
  expect(complexGeometry.url).toContain('id=306983');
  expect(complexGeometry.schedule).toHaveLength(5);
  expect(previewFor('M-81076')).toMatchObject({ count: 26, omitted: [] });
  expectNoDates('M-81076', ['2027-03-29', '2027-03-30', '2027-05-17']);

  const llms = course('ML-80986');
  expect(llms).toMatchObject({
    title: 'Building Large Language Models', cp: 6, module: 'Machine Learning Foundations',
    eligibleModules: ['Machine Learning Foundations', 'Electives in Data Science'], lang: 'German',
  });
  expect(llms.url).toContain('id=306885');
  expect(llms.schedule).toHaveLength(8);
  expect(previewFor('ML-80986')).toMatchObject({ count: 37, omitted: [] });
  expectNoDates('ML-80986', ['2027-03-26', '2027-03-29', '2027-03-31', '2027-04-02', '2027-05-07', '2027-05-17']);

  const numberTheory = course('E-80945');
  expect(numberTheory).toMatchObject({
    title: 'Introduction to Number Theory', cp: 6, module: 'Electives in Data Science', lecturer: 'Hang Fu',
  });
  expect(numberTheory.url).toContain('id=306915');
  expect(numberTheory.schedule).toHaveLength(6);
  expect(previewFor('E-80945')).toMatchObject({ count: 26, omitted: [] });
  expectNoDates('E-80945', ['2027-03-29', '2027-05-17']);

  const bayesian = course('ML-80946');
  expect(bayesian).toMatchObject({
    title: 'Bayesian Reasoning', cp: 3, module: 'Machine Learning Foundations',
    eligibleModules: ['Machine Learning Foundations', 'Electives in Data Science'], lecturer: 'Marcus J. Grote',
  });
  expect(bayesian.url).toContain('id=306931');
  expect(bayesian.note).toContain('20');
  expect(previewFor('ML-80946')).toMatchObject({ count: 14, omitted: [] });
  expectNoDates('ML-80946', ['2027-03-31']);
});

it('keeps courses without a Spring 2027 listing in the catalogue and flags them stale', () => {
  expect(course('M-77777')).toMatchObject({ title: 'Randomized Algorithms', cp: 6, when: 'Irregular' });
  expect(course('E-13369')).toMatchObject({ title: 'Predictive Analytics', cp: 6 });
  expect(isStaleWatch('M-77777')).toBe(true);
  expect(isStaleWatch('E-13369')).toBe(true);
  expect(isStaleWatch('E-58492')).toBe(false);
});
