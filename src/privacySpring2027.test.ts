import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { sessionMeetsInWeek } from './conflicts';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import { assessmentsFor } from './assessments';
import type { Course, PlanState } from './types';

const lecture = '02-22 03-01 03-08 03-15 03-22 04-05 04-12 04-19 04-26 05-03 05-10 05-24 05-31'.split(' ');
const practical = '02-26 03-05 03-12 03-19 04-09 04-16 04-23 04-30 05-14 05-21 05-28 06-04'.split(' ');
const closures = ['03-26', '03-29', '04-02', '05-07', '05-17'];

describe('Privacy-Preserving Methods, Spring 2027', () => {
  it('keeps one 6 CP course and exports exactly the dated lecture and practical', () => {
    const course = (COURSES as readonly Course[]).find(item => item.id === 'S-67924')!;
    expect(course.cp).toBe(6);
    expect(course.url).toBe('https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306387');
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const result = previewCalendar(plan, 'VV dates', { sems: ['s2'] });
    expect(result.omitted).toEqual([]);
    expect(result.courses[0].dates).toEqual([...lecture, ...practical].sort().map(day => '2027-' + day));
    const clocks = new Map<string, string>();
    for (const event of result.ics.split('BEGIN:VEVENT').slice(1)) {
      const [, first, startTime] = event.match(/^DTSTART;TZID=Europe\/Zurich:(\d{8})T(\d{6})\r?$/m)!;
      const until = event.match(/^RRULE:FREQ=WEEKLY;BYDAY=[A-Z]{2};UNTIL=(\d{8})T/m)?.[1] ?? first;
      const excluded = new Set((event.match(/^EXDATE;TZID=Europe\/Zurich:(.+)\r?$/m)?.[1] ?? '')
        .split(',').map(value => value.slice(0, 8)));
      const day = new Date(first.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') + 'T00:00:00Z');
      for (let key = first; key <= until; key = day.toISOString().slice(0, 10).replaceAll('-', '')) {
        if (!excluded.has(key)) {
          expect(clocks.has(key)).toBe(false);
          clocks.set(key, startTime);
        }
        day.setUTCDate(day.getUTCDate() + 7);
      }
    }
    expect(clocks.size).toBe(25);
    for (const [dates, time] of [[lecture, '161500'], [practical, '121500']] as const) {
      for (const day of dates) expect(clocks.get('2027' + day.replace('-', ''))).toBe(time);
    }
    for (const day of closures) expect(clocks.has('2027' + day.replace('-', ''))).toBe(false);
    for (const [dates, weekday] of [[lecture, 'Monday'], [practical, 'Friday']] as const) {
      const sessions = course.schedule!.filter(row => row.day === weekday);
      const weeks = [...new Set([...lecture, ...practical, ...closures].map(day => mondayOfWeek(parseIsoDate('2027-' + day)!).getTime()))];
      const expected = new Set(dates.map(day => mondayOfWeek(parseIsoDate('2027-' + day)!).getTime()));
      for (const week of weeks) {
        expect(sessions.some(row => sessionMeetsInWeek(row, new Date(week), 's2'))).toBe(expected.has(week));
      }
    }
    expect(course.schedule!.every(row => row.room === 'Spiegelgasse 1, Seminarraum 00.003')).toBe(true);
  });

  it('does not present stale 2026 assessment dates or rooms as current', () => {
    const course = (COURSES as readonly Course[]).find(item => item.id === 'S-67924')!;
    expect(course.exam).toMatch(/Spring 2027 dates and rooms .* unconfirmed/);
    expect(course.exam).not.toMatch(/July 9|June 19|Biozentrum/);
    const result = assessmentsFor(course.id, 's2');
    expect(result.sourceUrl).toBe(course.url);
    expect(result.entries.map(entry => [entry.certainty, 'slots' in entry ? entry.slots : []])).toEqual([['unconfirmed', []]]);
  });
});
