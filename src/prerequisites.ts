import { COURSES } from './courses.ts';
import type { PlacementWarning } from './offering';
import type { Course, PlanState } from './types';

type Entry = Pick<Course, 'id' | 'code' | 'title' | 'prerequisites'>;
const terms = ['s1', 's2', 's3', 's4'] as const;
const compact = (value: string) => value.normalize('NFKC').replace(/\s+/g, ' ').trim();
const normalize = (value: string) => compact(value).toLowerCase();
const word = /[\p{L}\p{N}_]/u;

// Title casing alone also matches subject names in a list of assumed skills.
function hasCourseContext(text: string, start: number, end: number) {
  const before = text.slice(0, start);
  const after = text.slice(end);
  // VV can put a semester note between the course title and the requirement.
  const explicitOfferingPrerequisite = /(?:^|[.!?]\s+)$/.test(before) &&
    /^\s*\(\s*offered in (?:the )?(?:fall|spring|autumn) semester\s*\)\s+is a prerequisite\b/iu.test(after);
  return explicitOfferingPrerequisite || (!before.trim() && /^[.!]?\s*$/.test(after)) ||
    /(?:\bcourses?|\blectures?|\bmodules?|\bseminars?|\bvorlesung|\blehrveranstaltung)\s+(?:["“„«]\s*)?$/iu.test(before) ||
    /["“„«]\s*$/u.test(before) && /^\s*["”»]/u.test(after) ||
    /^\s*\(\s*\d+\s*(?:CP|ECTS)\b[^)]*\b(?:lecture|course|module|vorlesung)\b/iu.test(after);
}

/** Match named catalogue entries, not paraphrases, and prefer the longest literal at an overlap. */
export function createPrerequisiteMatcher(catalogue: readonly Entry[]) {
  const keys = new Map<string, Entry[]>();
  for (const course of catalogue) {
    for (const key of new Set([normalize(course.code), normalize(course.title)])) {
      if (key.length < 3) continue;
      keys.set(key, [...(keys.get(key) ?? []), course]);
    }
  }
  const entries = [...keys].sort(([a], [b]) => b.length - a.length);
  return (course: Entry): Entry[] => {
    const original = compact(course.prerequisites ?? '').replace(/https?:\/\/\S+/giu, ' ');
    const text = original.toLowerCase();
    const used: Array<[number, number]> = [];
    const matched = new Map<string, Entry>();
    for (const [key, candidates] of entries) {
      for (let i = text.indexOf(key); i !== -1; i = text.indexOf(key, i + key.length)) {
        const end = i + key.length;
        if (word.test(text[i - 1] ?? '') || word.test(text[end] ?? '') ||
            used.some(([left, right]) => left < end && i < right)) continue;
        used.push([i, end]);
        if (candidates.length !== 1 || candidates[0].id === course.id) continue;
        const [candidate] = candidates;
        if (normalize(candidate.code) !== key &&
            (original.slice(i, end) !== compact(candidate.title) || !hasCourseContext(original, i, end))) continue;
        matched.set(candidate.id, candidate);
      }
    }
    return [...matched.values()];
  };
}

const catalogueMatcher = createPrerequisiteMatcher(COURSES);
export type PrerequisiteHint = PlacementWarning & { level: 'info'; referenceId: string; quote: string };
export function findPrerequisiteHints(plan: PlanState, catalogue: readonly Entry[] = COURSES) {
  const byId = new Map(catalogue.map(course => [course.id, course]));
  const match = catalogue === COURSES ? catalogueMatcher : createPrerequisiteMatcher(catalogue);
  const placement = new Map<string, number>();
  terms.forEach((term, index) => plan[term].forEach(course => {
    if (!placement.has(course.id)) placement.set(course.id, index);
  }));
  const hints = new Map<string, PrerequisiteHint[]>();
  for (const [id, index] of placement) {
    const course = byId.get(id);
    if (!course?.prerequisites) continue;
    const found = match(course).flatMap(reference => {
      const target = placement.get(reference.id);
      if (target !== undefined && target < index) return [];
      const order = target === undefined ? 'is not in this plan' : `is planned in Sem ${target + 1}`;
      return [{ level: 'info' as const, referenceId: reference.id, message: `VV names ${reference.title}; it ${order}.`, quote: course.prerequisites! }];
    });
    if (found.length) hints.set(id, found);
  }
  return hints;
}
