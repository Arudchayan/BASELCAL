import { findConflicts } from './conflicts';
import { parseIsoDate } from './scheduleDates';
import type { StartTerm } from './semesterCalendar';
import type { Course, SemesterId } from './types';

// An undated weekly hint or invalid date is not a confirmed dated clash.
function dated(course: Course): Course {
  return { ...course, schedule: course.scheduleStatus && course.scheduleStatus !== 'scheduled' ? [] :
    course.schedule?.filter(s => parseIsoDate(s.from) && parseIsoDate(s.until)) ?? [] };
}

export function withoutDatedClashes(courses: Course[], planned: Course[], sem: SemesterId, start: StartTerm): Course[] {
  const existing = planned.map(dated);
  return courses.filter(course => {
    const candidate = dated(course);
    return !existing.some(other => findConflicts([candidate, other], sem, undefined, false, start).length);
  });
}
