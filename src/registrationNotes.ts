import { semesterPeriod, type StartTerm } from './semesterCalendar.ts';
import type { Course, SemesterId } from './types';

type Section = Pick<Course, 'id' | 'code' | 'url' | 'prerequisites'>;
const currentOffering = Object.freeze({
  section: '45366-01',
  term: 'Spring 2027',
  url: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306356',
  cap: 24,
  allocation: 'first come with preference for master’s students',
  firstMeeting: '2027-02-22T10:15:00+01:00',
  firstMeetingLabel: '22 February 2027 at 10:15 Basel time',
});
const bayesianReasoning = Object.freeze({
  section: '80946-01',
  term: 'Spring 2027',
  url: 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306931',
  cap: 20,
  allocation: 'allocated by registration date, with priority for Mathematics and Computer Science bachelor’s and master’s students',
});
const isMachineIntelligence = (course: Section) => course.id === 'ML-45366' && course.code === '45366';

export function registrationNoteFor(course: Section, semester?: SemesterId, startTerm?: StartTerm) {
  // The board's ordinal is reusable; the published notes are not.
  if (!semester || semesterPeriod(semester, startTerm).term !== 'spring-2027') return undefined;
  if (isMachineIntelligence(course)) return currentOffering;
  if (course.id === 'ML-80946' && course.code === '80946' && course.url === bayesianReasoning.url) return bayesianReasoning;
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
