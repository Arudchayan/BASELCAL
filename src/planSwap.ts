import { DEFAULT_START_TERM, semesterPeriod, type StartTerm } from './semesterCalendar';
import { courseById } from './planStorage';
import { findConflicts, MEETING_DAYS, parseTimeRange } from './conflicts';
import { addDays, mondayOfWeek, semesterRange, toIsoDate } from './scheduleDates';
import type { Course, PlanState, SemesterId } from './types';
import { compareSpringBundle, springPractical, type PracticalChoice } from './sectionChoices';

export type SwapChoice = { course: Course } | { practical: PracticalChoice };
export type DatedClash = { date: string; a: Course; b: Course; timeA: string; timeB: string };

function clashes(courses: Course[], sem: SemesterId, startTerm: StartTerm) {
  const period = semesterRange(sem, startTerm);
  const map = new Map<string, DatedClash>();
  if (!period) return map;
  const { start, until } = period;
  for (let week = mondayOfWeek(start); week <= until; week = addDays(week, 7)) {
    for (const { courseA, courseB, day, timeA, timeB } of findConflicts(courses, sem, week, true, startTerm)) {
      if (courseA.id === courseB.id) continue;
      const offset = MEETING_DAYS.indexOf(day);
      if (offset < 0) continue;
      const date = toIsoDate(addDays(week, offset));
      const ordered = courseA.id < courseB.id;
      const clocks = (time: string) => { const t = parseTimeRange(time); return [t?.start, t?.end]; };
      const key = JSON.stringify([date, ...(ordered
        ? [courseA.id, clocks(timeA), courseB.id, clocks(timeB)]
        : [courseB.id, clocks(timeB), courseA.id, clocks(timeA)])]);
      map.set(key, { date, a: courseA, b: courseB, timeA, timeB });
    }
  }
  return map;
}

export function swapCandidate(plan: PlanState, sem: SemesterId, id: string, choice: SwapChoice, startTerm: StartTerm = DEFAULT_START_TERM) {
  const courses = plan[sem];
  const current = courses.find(course => course.id === id);
  if (!current) return null;
  const candidate = 'course' in choice ? choice.course : (startTerm === DEFAULT_START_TERM ? springPractical(current, sem, choice.practical) : null);
  if (!candidate) return null;
  if ('course' in choice && (id === candidate.id || Object.values(plan).flat().some(course =>
    course.id !== id && (course.id === candidate.id ||
      (candidate.projectVariantGroup && course.projectVariantGroup === candidate.projectVariantGroup))))) return null;
  if ('practical' in choice && current.practicalChoice === choice.practical) return null;
  return { current, candidate };
}

export function previewSwap(plan: PlanState, sem: SemesterId, id: string, choice: SwapChoice, startTerm: StartTerm = DEFAULT_START_TERM) {
  if (semesterPeriod(sem, startTerm).provisional) return null;
  const swap = swapCandidate(plan, sem, id, choice, startTerm);
  if (!swap) return null;
  const { current, candidate } = swap;
  const courses = plan[sem];
  const nextCourses = courses.map(course => course.id === id ? candidate : course);
  const toCompare = (list: Course[]) => 'practical' in choice ? list.map(course => compareSpringBundle(course, sem)) : list;
  const before = clashes(toCompare(courses), sem, startTerm);
  const compared = toCompare(nextCourses);
  const after = clashes(compared, sem, startTerm);
  const missing = compared.filter(course => course.scheduleStatus !== 'contract' && course.scheduleStatus !== 'thesis' &&
    (!course.schedule?.length || course.schedule.some(session => !parseTimeRange(session.time))));
  return {
    plan: { ...plan, [sem]: nextCourses },
    creditDelta: candidate.cp - current.cp,
    removed: [...before].filter(([key]) => !after.has(key)).map(([, value]) => value),
    introduced: [...after].filter(([key]) => !before.has(key)).map(([, value]) => value),
    remaining: [...after].filter(([key]) => before.has(key)).map(([, value]) => value),
    unpublished: missing,
    alternativeUnpublished: missing.some(course => course.id === candidate.id),
  };
}

export function rankSwaps<T extends { key: string; choice: SwapChoice }>(
  plan: PlanState, sem: SemesterId, id: string, options: T[], startTerm: StartTerm = DEFAULT_START_TERM,
) {
  return options.flatMap(option => {
    const preview = previewSwap(plan, sem, id, option.choice, startTerm);
    return preview ? [{ ...option, preview, reduction: preview.removed.length - preview.introduced.length }] : [];
  }).sort((a, b) => Number(a.preview.alternativeUnpublished) - Number(b.preview.alternativeUnpublished) ||
    b.reduction - a.reduction || (a.key < b.key ? -1 : Number(a.key > b.key)));
}

// Move controls share the same normalization, so saved and in-memory plans match.
export function movePlannedCourse(plan: PlanState, source: SemesterId, index: number,
  destination: SemesterId, destinationIndex = plan[destination].length): PlanState {
  const course = plan[source][index];
  if (source === destination || !course || plan[destination].some(item => item.id === course.id)) return plan;
  let moved = course;
  if (course.importedTimetable) {
    const { importedTimetable: _evidence, ...rest } = course;
    moved = { ...rest, schedule: courseById(course.id)?.schedule ?? [] };
  }
  if (course.practicalChoice && destination !== 's2') {
    const { practicalChoice: _termChoice, ...rest } = course;
    moved = { ...rest, schedule: courseById(course.id)?.schedule ?? [] };
  }
  const next = plan[destination].slice();
  next.splice(destinationIndex, 0, moved);
  return { ...plan, [source]: plan[source].filter((_, i) => i !== index), [destination]: next };
}
