import type { Course, ScheduleSession, SemesterId, SessionKind } from './types';

export const AI_PRACTICALS = ['13548-02', '13548-03'] as const;
export type PracticalChoice = typeof AI_PRACTICALS[number];

export const SPRING_SECTION_SOURCES = [
  ['AI lecture', '306384'], ['AI Wednesday practical', '306385'], ['AI Friday practical', '306386'],
  ['ML lecture', '306398'], ['ML practical', '306399'],
].map(([label, id]) => ({ label, href: `https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=${id}` }));

// Spring 2027 dated VV rows with an actual teaching location. Holiday rows excluded.
const wed = '02-24 03-03 03-10 03-17 03-24 04-07 04-14 04-21 04-28 05-05 05-12 05-19 05-26 06-02';
function meetings(day: string, time: string, room: string, dates: string, kind: SessionKind = 'lecture'): ScheduleSession[] {
  return dates.split(' ').map(date => ({ day, time, room, from: `2027-${date}`, until: `2027-${date}`, kind }));
}
const aiLectures = [
  ...meetings('Monday', '16:15 - 18:00', 'Biozentrum, Hörsaal U1.141', '02-22 03-01 03-08 03-15 03-22 04-05 04-12 04-19 04-26 05-03 05-10 05-24 05-31'),
  ...meetings('Wednesday', '14:15 - 16:00', 'Biozentrum, Hörsaal U1.141', wed),
];
const mlSchedule = [
  ...meetings('Tuesday', '10:15 - 12:00', 'Physik, Neuer Hörsaal 1', '02-23 03-02 03-09 03-16 03-23 04-06 04-13 04-20 04-27 05-04 05-11 05-18 05-25 06-01'),
  ...meetings('Wednesday', '14:15 - 16:00', 'Kollegienhaus, Hörsaal 120', wed),
  ...meetings('Wednesday', '16:15 - 18:00', 'Biozentrum, Hörsaal U1.141', wed, 'practical'),
];

export function springPractical(course: Course, sem: SemesterId, value: unknown): Course | null {
  if (sem !== 's2' || course.id !== 'ML-13548' || (value !== '13548-02' && value !== '13548-03')) return null;
  const sessions = value === '13548-02'
    ? meetings('Wednesday', '16:15 - 18:00', 'Biozentrum, Seminarraum U1.193', wed, 'practical')
    : meetings('Friday', '14:15 - 16:00', 'Pharmazentrum, Sitzungszimmer 1067', '02-26 03-05 03-12 03-19 04-09 04-16 04-23 04-30 05-14 05-21 05-28 06-04', 'practical');
  return { ...course, practicalChoice: value, schedule: [...aiLectures, ...sessions] };
}

// The pilot compares two published bundles, rather than treating old catalogue
// times as missing an entire practical. It never changes the saved ML course.
export function compareSpringBundle(course: Course, sem: SemesterId): Course {
  if (sem === 's2' && course.id === 'ML-17165') return { ...course, schedule: mlSchedule };
  return springPractical(course, sem, course.practicalChoice ?? '13548-02') ?? course;
}
