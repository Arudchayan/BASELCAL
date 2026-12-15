import type { StartTerm } from './semesterCalendar';
import { campusPlaceForRoom, type CampusPlace } from './campusLocations';
import { collectDaySessions, WEEKDAYS, WEEKEND_DAYS, type TimedSession } from './conflicts';
import type { Course, SemesterId } from './types';

export const TRANSFER_WALKING_KMH = 4;
const radians = (angle: number) => angle * Math.PI / 180;

function estimatedWalk(a: CampusPlace, b: CampusPlace): number {
  const h = Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, h))) * 60 / TRANSFER_WALKING_KMH;
}

export type TightTransfer = {
  day: string;
  from: TimedSession;
  to: TimedSession;
  gapMinutes: number;
  walkingMinutes: number;
};

const sessionKey = (session: TimedSession) => JSON.stringify([
  session.course.id, session.day, session.start, session.end, (session.room ?? '').trim(),
]);
export const sameTransferSession = (a: TimedSession, b: TimedSession) => sessionKey(a) === sessionKey(b);

/** Consecutive, unambiguous same-day sessions only. Actual overlap is handled by the clash detector. */
export function findTightTransfers(courses: Course[], weekMonday: Date, semester: SemesterId, startTerm?: StartTerm): TightTransfer[] {
  const warnings: TightTransfer[] = [];
  for (const day of [...WEEKDAYS, ...WEEKEND_DAYS]) {
    const sessions = [...new Map(
      collectDaySessions(courses, day, weekMonday, semester, startTerm).map(session => [sessionKey(session), session]),
    ).values()].sort((a, b) => a.start - b.start || a.end - b.end);

    for (let i = 1; i < sessions.length; i++) {
      const from = sessions[i - 1];
      const to = sessions[i];
      if (to.start < from.end) continue;
      // Do not invent a transfer out of or into parallel sessions.
      if (sessions.some((other, j) => j !== i - 1 && j !== i &&
        ((other.start < from.end && other.end > from.start) ||
         (other.start < to.end && other.end > to.start)))) continue;
      const a = campusPlaceForRoom(from.room ?? '');
      const b = campusPlaceForRoom(to.room ?? '');
      if (!a || !b || a.id === b.id) continue;
      const gapMinutes = Math.round((to.start - from.end) * 60);
      const estimate = estimatedWalk(a, b);
      if (gapMinutes < estimate) warnings.push({ day, from, to, gapMinutes, walkingMinutes: Math.ceil(estimate) });
    }
  }
  return warnings;
}
