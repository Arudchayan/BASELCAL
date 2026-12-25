import { findConflicts, MEETING_DAYS, parseTimeRange, type ConflictPair } from './conflicts';
import { getPlacementWarnings } from './offering';
import { parseIsoDate, sessionExportRange } from './scheduleDates';
import type { StartTerm } from './semesterCalendar';
import type { Course, SemesterId } from './types';

export interface CourseCombination {
  a: Course;
  b: Course;
  exclusive: boolean;
  overlaps: ConflictPair[];
  incomplete: Course[];
  estimated: Course[];
}

/** This is a preview of listed meetings, not confirmation of enrolment or availability.
 * Only use the board's imported timetable when checking that exact planned semester. */
export function compareCourseCombinations(
  candidates: Course[], planned: Course[], semester: SemesterId, startTerm: StartTerm,
): CourseCombination[] {
  const courses = [...new Map(candidates.map(course => [course.id, planned.find(p => p.id === course.id) ?? course])).values()];
  const schedules = courses.map(course => {
    const rows = course.schedule ?? [];
    const valid = rows.filter(row => MEETING_DAYS.includes(row.day) && parseTimeRange(row.time) &&
      (!row.from || parseIsoDate(row.from)) && (!row.until || parseIsoDate(row.until)));
    const applicable = getPlacementWarnings(course, semester, startTerm).some(w => w.level === 'error')
      ? [] : valid.filter(row => sessionExportRange(row, semester, startTerm));
    return {
      course: { ...course, schedule: applicable },
      incomplete: !applicable.length || valid.length !== rows.length || course.scheduleStatus === 'unknown',
      estimated: applicable.some(row => !row.from || !row.until),
    };
  });
  const pairs: CourseCombination[] = [];
  for (let i = 0; i < courses.length; i++) {
    for (let j = i + 1; j < courses.length; j++) {
      const a = courses[i], b = courses[j];
      const left = schedules[i], right = schedules[j];
      const exclusive = !!a.projectVariantGroup && a.projectVariantGroup === b.projectVariantGroup;
      const overlaps = exclusive ? [] : findConflicts([left.course, right.course], semester, undefined, true, startTerm);
      // Repeated equivalent catalogue rows should not create duplicate preview entries.
      const unique = [...new Map(overlaps.map(row => [
        JSON.stringify([row.day, row.timeA, row.timeB, row.dateWindow, row.courseA.id]), row,
      ])).values()];
      pairs.push({
        a, b, exclusive, overlaps: unique,
        incomplete: [left, right].filter(row => row.incomplete).map(row => row.course),
        estimated: [left, right].filter(row => row.estimated).map(row => row.course),
      });
    }
  }
  return pairs;
}
