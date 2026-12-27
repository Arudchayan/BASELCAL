import { creditModule, type Course } from './types';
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
