import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { sessionMeetsInWeek } from './conflicts';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import type { Course, PlanState } from './types';

const dates = '02-25 03-04 03-11 03-18 04-08 04-15 04-22 04-29 05-13 05-20 05-27 06-03'.split(' ').map(date => `2027-${date}`);
const closures = '03-25 04-01 05-06'.split(' ').map(date => `2027-${date}`);

describe('High Performance Computing, Spring 2027', () => {
  it('shows exactly the published meetings in the weekly grid and reviewed calendar', () => {
    const course = COURSES.find(course => course.id === 'S-17164') as Course;
    expect(course.url).toBe('https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306389');
    expect(course.cp).toBe(6);
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const result = previewCalendar(plan, 'VV dates', { sems: ['s2'] });
    expect(result.count).toBe(dates.length * 2);
    expect(result.courses[0].dates).toEqual(dates.flatMap(date => [date, date]));
    expect(result.omitted).toEqual([]);

    const clocks = [...result.ics.matchAll(/^DTSTART;TZID=Europe\/Zurich:(\d{8})T(\d{6})\r?$/gm)];
    expect(new Set(clocks.map(match => match[2]))).toEqual(new Set(["091500","121500"]));
    for (const date of [dates[0], dates.find(date => date > '2027-03-28')!]) {
      const day = date.replaceAll('-', '');
      expect(clocks.filter(match => match[1] === day).map(match => match[2]).sort()).toEqual(["091500","121500"]);
    }
    for (const date of dates) {
      expect(course.schedule!.filter(session => sessionMeetsInWeek(session, mondayOfWeek(parseIsoDate(date)!)))).toHaveLength(2);
    }
    for (const date of closures) {
      expect(course.schedule!.some(session => sessionMeetsInWeek(session, mondayOfWeek(parseIsoDate(date)!)))).toBe(false);
    }
    expect(course.schedule!.every(session => session.room === 'Spiegelgasse 5, Seminarraum 05.002')).toBe(true);
    expect(result.ics).not.toMatch(/202706(17|24|25)T/);
  });
});
