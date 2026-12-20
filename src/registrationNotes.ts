import { semesterPeriod, type StartTerm } from './semesterCalendar.ts';
import type { Course, SemesterId } from './types';

type Section = Pick<Course, 'id' | 'code' | 'url' | 'prerequisites'>;
const currentOffering = Object.freeze({
  section: '45366-01',
  term: 'Spring 2027',
  url: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306356',
  cap: 24,
  firstMeeting: '2027-02-22T10:15:00+01:00',
  firstMeetingLabel: '22 February 2027 at 10:15 Basel time',
});
const isMachineIntelligence = (course: Section) => course.id === 'ML-45366' && course.code === '45366';

export function registrationNoteFor(course: Section, semester?: SemesterId, startTerm?: StartTerm) {
  if (!semester || !isMachineIntelligence(course)) return undefined;
  // The board's ordinal is reusable; the published note is not.
  return semesterPeriod(semester, startTerm).term === 'spring-2027' ? currentOffering : undefined;
}

export function academicPrerequisitesFor(course: Section) {
  const original = course.prerequisites;
  // The archived VV paragraph joins academic qualifications and registration.
  // Display only the academic part; current registration depends on the term.
  return isMachineIntelligence(course)
    ? original?.split(/(?<=\.)\s*The number of participants is limited\b/i, 1)[0].trim()
    : original;
}

export function registrationListingTerm(course: Pick<Section, 'id' | 'url'>) {
  if (course.id !== 'ML-45366') return undefined;
  if (course.url === currentOffering.url) return currentOffering.term;
  if (/[?&]id=297695(?:[&#]|$)/.test(course.url ?? '')) return 'archived Spring 2026';
}
