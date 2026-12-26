import { semesterPeriod, type StartTerm } from './semesterCalendar';
import { parseIsoDate } from './scheduleDates';
import { parseClockRange } from './time';
import type { SemesterId } from './types';

type AssessmentSlot = { date: string; time: string | null; room?: string };
type Assessment = { label: string; note?: string } & (
  | { certainty: 'confirmed' | 'expected'; slots: readonly [AssessmentSlot] }
  | { certainty: 'window'; slots: readonly AssessmentSlot[] }
  | { certainty: 'unconfirmed'; note: string }
);
type AssessmentListing = {
  sourceUrl?: string;
  registrationUrl?: string;
  entries: readonly Assessment[];
};

export const ASSESSMENT_CERTAINTY = {
  confirmed: 'Confirmed date',
  expected: 'Expected date',
  window: 'Possible windows',
  unconfirmed: 'Unconfirmed',
} as const satisfies Record<Assessment['certainty'], string>;

const unconfirmed: Assessment = {
  label: 'Assessment dates',
  certainty: 'unconfirmed',
  note: 'No dates verified for this semester.',
};

const vvUrl = (offering: number) =>
  `https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=${offering}`;

// Verified against the term-specific VV listings on 2026-12-11. Keep this
// separate from recurring teaching sessions and free-text catalogue exam notes.
const spring2027: Record<string, AssessmentListing> = {
  'AD-10906': {
    sourceUrl: vvUrl(306363),
    registrationUrl: 'https://philnat.unibas.ch/de/examen/',
    entries: [{ label: 'Written exam', certainty: 'confirmed', slots: [{ date: '2027-06-09', time: null, room: 'Biozentrum U1.101 and U1.131' }], note: 'Register for the exam separately in University of Basel Services.' }],
  },
  'S-17164': {
    sourceUrl: vvUrl(306389),
    entries: [
      { label: 'Exam admission test', certainty: 'confirmed', slots: [{ date: '2027-04-15', time: '10:15–12:00' }] },
      { label: 'Written exam', certainty: 'confirmed', slots: [{ date: '2027-06-17', time: '10:00–12:00' }] },
      {
        label: 'Project presentations',
        certainty: 'window',
        slots: [
          { date: '2027-06-24', time: '09:00–15:00' },
          { date: '2027-06-25', time: '09:00–15:00' },
        ],
      },
    ],
  },
  'ML-13548': {
    sourceUrl: vvUrl(306384),
    entries: [{ label: 'Written exam', certainty: 'expected', slots: [{ date: '2027-06-23', time: '14:00–16:00' }] }],
  },
  'ML-77778': {
    sourceUrl: vvUrl(306367),
    entries: [{ label: 'Written exam', certainty: 'unconfirmed', note: 'Spring 2027 date, time and room unconfirmed (VV cites 2026). Course registration also registers the exam; no separate retake.' }],
  },
  'ML-80986': {
    sourceUrl: vvUrl(306885) + '#perf',
    entries: [{ label: 'Continuous assessment', certainty: 'unconfirmed', note: 'Register by enrolling in the course; no repeat exam. Tasks and dates are not published.' }],
  },
  'ML-78174': {
    sourceUrl: vvUrl(306380),
    entries: [{ ...unconfirmed, label: 'Written exam', note: 'The current listing still refers to the 2026 exam. Spring 2027 date, time, and room are not confirmed.' }],
  },
  'ML-17165': {
    sourceUrl: vvUrl(306398),
    entries: [
      { label: 'Written exam', certainty: 'expected', slots: [{ date: '2027-06-15', time: '14:00–16:00', room: 'Biozentrum, M.E. Müller Saal U1.111' }] },
    ],
  },
  'S-15729': {
    sourceUrl: vvUrl(306382),
    entries: [{
      label: 'Final exam',
      certainty: 'window',
      slots: ['2027-06-23', '2027-06-24', '2027-06-25'].map(date => ({ date, time: null })),
      note: 'Expected exam dates; time and room are not published.',
    }],
  },
  'E-44811': {
    sourceUrl: vvUrl(297651),
    entries: [{ label: 'Written exam', certainty: 'unconfirmed', note: 'Final teaching week; exact date, time, and room are not published.' }],
  },
  'E-28420': {
    sourceUrl: vvUrl(306697),
    entries: [{ label: 'Multiple-choice exam', certainty: 'unconfirmed', note: 'Date, time, and room are not published. Course registration also registers you for the exam. One retake; the better result counts.' }],
  },
  'E-74535': {
    sourceUrl: vvUrl(305442),
    entries: [{ label: 'Written exam', certainty: 'unconfirmed', note: 'Date, time, and room are not published.' }],
  },
  'S-67924': {
    sourceUrl: vvUrl(306387),
    entries: [{ ...unconfirmed, note: 'The current listing still refers to last year’s assessments.' }],
  },
};

export function assessmentsFor(courseId: string, semester: SemesterId, startTerm?: StartTerm): AssessmentListing {
  // S2 is Spring 2027 in this cohort. June assessments can be valid after
  // lectures end. The academic semester itself runs through July 31.
  const listing = semesterPeriod(semester, startTerm).term === 'spring-2027' && Object.hasOwn(spring2027, courseId) ? spring2027[courseId] : undefined;
  if (!listing) return { entries: [unconfirmed] };

  return {
    sourceUrl: listing.sourceUrl,
    ...(listing.registrationUrl ? { registrationUrl: listing.registrationUrl } : {}),
    entries: listing.entries.map((entry) => {
      if (entry.certainty === 'unconfirmed') return entry;
      const datesVerified = entry.slots.length > 0 && entry.slots.every(({ date, time }) =>
        date >= '2027-02-01' && date <= '2027-07-31' && parseIsoDate(date) !== null && (time === null || parseClockRange(time) !== null),
      );
      return datesVerified ? entry : { ...unconfirmed, label: entry.label };
    }),
  };
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export function formatAssessmentDate(date: string): string {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}
