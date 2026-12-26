import { creditModule, SEMESTER_IDS, type Course, type PlanState } from './types';
import type { CompletedCourses } from './planStorage';

export function taughtCp(courses: Course[]) {
  return courses.filter(c => c.type !== 'Admission' && creditModule(c) !== 'Thesis' && creditModule(c) !== 'Admission requirement')
    .reduce((sum, c) => sum + c.cp, 0);
}

export function thesisChecks(courses: Course[], completed: CompletedCourses) {
  const marked = courses.filter(c => completed[c.id] === true);
  const markedTaught = taughtCp(marked);
  return { markedTaught, startShort: Math.max(76 - markedTaught, 0),
    presentationShort: Math.max(84 - markedTaught, 0), prep: marked.some(c => c.id === 'T-PREP') };
}

// Basel MSc Data Science study plan (HS 2026), pp. 2–3. Semester order
// describes a projection only. Within-term completion dates are unknown.
export function thesisTimeline(plan: PlanState) {
  const terms = SEMESTER_IDS.map(id => plan[id]);
  const thesis = terms.findIndex(term => term.some(c => c.id === 'T-THESIS'));
  const prep = terms.findIndex(term => term.some(c => c.id === 'T-PREP'));
  const planned = taughtCp(terms.flat());
  const before = thesis === -1 ? 0 : taughtCp(terms.slice(0, thesis).flat());
  return { thesis, prep, planned, before };
}
