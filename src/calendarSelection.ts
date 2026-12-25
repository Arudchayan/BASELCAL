import { previewCalendar, type BuildIcsOptions } from './ics';
import { SEMESTER_IDS, type PlanState } from './types';

/** A reviewed export is a snapshot, not a live plan mutation. The selection
 * uses semester + course id so an allocation cannot silently select another
 * occurrence of the same id. The stock calendar serializer stays unchanged. */
export function calendarSelection(plan: PlanState, disclaimer: string, scope: BuildIcsOptions) {
  const snapshot = structuredClone(plan);
  const options: BuildIcsOptions = {
    ...scope,
    ...(scope.sems ? { sems: [...scope.sems] } : {}),
    ...(scope.courseIds ? { courseIds: [...scope.courseIds] } : {}),
  };
  const initial = previewCalendar(snapshot, disclaimer, options);
  const choices = initial.courses;
  const all = new Set(choices.map(course => course.id));

  return {
    initial,
    choices,
    all,
    review(selected: ReadonlySet<string>) {
      // Unknown values cannot broaden a download, and selecting every visible
      // exportable course preserves the exact initial reviewed bytes.
      if ([...all].every(key => selected.has(key))) return { preview: initial, options };
      const filtered = {} as PlanState;
      const includedIds = new Set<string>();
      for (const sem of SEMESTER_IDS) {
        filtered[sem] = snapshot[sem].filter(course => {
          const key = `${sem}-${course.id}`;
          if (!all.has(key) || !selected.has(key)) return false;
          includedIds.add(course.id);
          return true;
        });
      }
      // An empty filtered plan yields no events even though the legacy
      // serializer interprets an empty courseIds option as no filter.
      const preview = previewCalendar(filtered, disclaimer, options);
      return { preview, options: { ...options, courseIds: [...includedIds] } };
    },
  };
}
