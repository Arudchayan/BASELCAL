import calendar from '../degrees/semesters.json' with { type: 'json' };
import type { SemesterId } from './types';

export type Season = 'fall' | 'spring';
export type StartTerm = keyof typeof calendar.periods;
export const DEFAULT_START_TERM: StartTerm = 'fall-2026';
export const START_TERMS = Object.keys(calendar.periods) as StartTerm[];
export const SEMESTER_DATE_SOURCE = calendar.officialSource;
const slots: SemesterId[] = ['s1', 's2', 's3', 's4'];

export function isStartTerm(value: unknown): value is StartTerm {
  return typeof value === 'string' && Object.hasOwn(calendar.periods, value);
}

function termLabel(term: string) {
  const [season, year] = term.split('-');
  return `${season === 'spring' ? 'Spring' : 'Fall'} ${year}`;
}
export { termLabel as startTermLabel };

export function semesterPeriod(sem: SemesterId, start: StartTerm = DEFAULT_START_TERM) {
  const [initialSeason, year] = start.split('-');
  const index = slots.indexOf(sem);
  const ordinal = (initialSeason === 'fall' ? 1 : 0) + index;
  const season: Season = ordinal % 2 === 0 ? 'spring' : 'fall';
  const term = `${season}-${Number(year) + Math.floor(ordinal / 2)}`;
  const dates = isStartTerm(term) ? calendar.periods[term] : null;
  return {
    id: sem, season, term, title: `Sem ${index + 1} · ${termLabel(term)}${dates ? '' : ' · provisional'}`,
    from: dates?.[0] ?? null, until: dates?.[1] ?? null,
    officialSource: dates ? SEMESTER_DATE_SOURCE : null, provisional: dates === null,
  };
}

// Preserve the existing cohort labels: Semester 2 uses the published Spring 2027 VV;
// "provisional" here refers to later bundled course plans, not whether the university published lecture dates.
const defaultLabels = ['Sem 1 · Fall 2026', 'Sem 2 · Spring 2027',
  'Sem 3 · Fall 2027 · provisional', 'Sem 4 · provisional (Inc. Thesis)'];

export function semestersFor(start: StartTerm = DEFAULT_START_TERM) {
  return slots.map((sem, i) => {
    const period = semesterPeriod(sem, start);
    return { ...period, title: start === DEFAULT_START_TERM ? defaultLabels[i] : period.title };
  });
}
