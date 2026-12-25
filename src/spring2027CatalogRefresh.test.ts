import { expect, it } from 'vitest';
import { COURSES } from './courses';
import { collectDaySessions, findConflicts } from './conflicts';
import { academicPrerequisitesFor, registrationNoteFor } from './registrationNotes';
import { previewCalendar } from './ics';
import { parseIsoDate } from './scheduleDates';
import { sessionKindLabel } from './sessionKind';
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
  expect(complexGeometry.exam).toBe('Continuous assessment; course registration also registers the assessment. No separate repeat examination.');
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
  expect(numberTheory.note).toContain('group 03 will not run');
  expect(numberTheory.exam).toContain('No separate repeat examination');
  const meetingLabels = (iso: string) =>
    collectDaySessions([numberTheory], 'Monday', parseIsoDate(iso)!, 's2')
      .map(({ time, kind }) => [time, sessionKindLabel(kind)]);
  for (const iso of ['2027-02-22', '2027-04-05', '2027-05-31']) {
    expect(meetingLabels(iso)).toEqual([['14:15 - 16:00', 'LEC'], ['16:15 - 18:00', 'PRAC']]);
  }
  for (const iso of ['2027-03-29', '2027-05-17']) expect(meetingLabels(iso)).toEqual([]);
  expect(previewFor('E-80945')).toMatchObject({ count: 26, omitted: [] });
  expectNoDates('E-80945', ['2027-03-29', '2027-05-17']);

  const bayesian = course('ML-80946');
  expect(bayesian).toMatchObject({
    title: 'Bayesian Reasoning', cp: 3, module: 'Machine Learning Foundations',
    eligibleModules: ['Machine Learning Foundations', 'Electives in Data Science'], lecturer: 'Marcus J. Grote',
  });
  expect(bayesian.url).toContain('id=306931');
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

it('shows Bayesian seat allocation only for the official Spring 2027 offering', () => {
  const bayesian = course('ML-80946');
  const note = registrationNoteFor(bayesian, 's2');
  expect(note).toMatchObject({ section: '80946-01', cap: 20, url: bayesian.url });
  expect(note?.allocation).toMatch(/registration date.*Mathematics and Computer Science.*bachelor’s and master’s students/);
  expect(note).not.toHaveProperty('firstMeeting');
  expect(registrationNoteFor(bayesian, 's1', 'spring-2027')).toEqual(note);
  expect(registrationNoteFor(bayesian, 's4')).toBeUndefined();
  expect(registrationNoteFor(bayesian)).toBeUndefined();
  expect(registrationNoteFor({ ...bayesian, url: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306356' }, 's2')).toBeUndefined();
  expect(registrationNoteFor({ ...bayesian, code: '80947' }, 's2')).toBeUndefined();
  expect(registrationNoteFor(course('ML-45366'), 's2')).toMatchObject({ cap: 24, firstMeeting: '2027-02-22T10:15:00+01:00' });
  expect(academicPrerequisitesFor(bayesian)).toBe(bayesian.prerequisites);
});

it.each(['ML-17165', 'ML-13548'])('finds all 14 scheduled Wednesday clashes with %s and none during Easter closure', id => {
  const planned = [course('ML-80946'), course(id)];
  const counts = Array.from({ length: 15 }, (_, week) =>
    findConflicts(planned, 's2', new Date(2027, 1, 22 + week * 7)).filter(pair => pair.day === 'Wednesday'));
  expect(counts.map(pairs => pairs.length)).toEqual(Array.from({ length: 15 }, (_, week) => week === 5 ? 0 : 1));
  expect(counts.flat()).toEqual(Array.from({ length: 14 }, () =>
    expect.objectContaining({ timeA: '14:15 - 16:00', timeB: '14:15 - 16:00' })));
});

it('shows the official 53822-01 learning objectives without adding exam events', () => {
  const medical = course('E-53822');
  expect(medical).toMatchObject({ cp: 3, exam: 'record of achievement — written exam' });
  expect(medical.url).toContain('id=307169');
  const objectives = medical.syllabus!.join(' ');
  for (const topic of ['medical image analysis', 'numerical optimization', 'MLPs and CNNs',
    'classification, regression, segmentation and anomaly detection', 'generative models']) {
    expect(objectives).toContain(topic);
  }
  expect(objectives).not.toMatch(/theorems|mathematical proofs/i);
  expect(previewFor('E-53822')).toMatchObject({ count: 14, omitted: [] });
  expect(datesFor('E-53822')).toEqual([
    '2027-02-24', '2027-03-03', '2027-03-10', '2027-03-17',
    '2027-03-24', '2027-04-07', '2027-04-14', '2027-04-21',
    '2027-04-28', '2027-05-05', '2027-05-12', '2027-05-19',
    '2027-05-26', '2027-06-02',
  ]);
});
