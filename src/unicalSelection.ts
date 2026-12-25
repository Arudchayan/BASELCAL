import type { Course, PlanState, SemesterId } from './types';

const conflictsWith = (a: Course, b: Course) =>
  a.id === b.id || Boolean(a.projectVariantGroup && a.projectVariantGroup === b.projectVariantGroup);

/** Replacing S1 cannot relocate a course or mutually exclusive variant from a later semester. */
export function laterUnicalPlacement(course: Course, plan: PlanState): SemesterId | undefined {
  return (['s2', 's3', 's4'] as const).find(sem => plan[sem].some(other => conflictsWith(course, other)));
}

/** Use at the final atomic plan update, not only while displaying the preview. */
export function canReplaceWithUnical(courses: Course[], plan: PlanState): boolean {
  return courses.length > 0 && courses.every((course, index) =>
    !laterUnicalPlacement(course, plan) && !courses.slice(0, index).some(other => conflictsWith(course, other)));
}
