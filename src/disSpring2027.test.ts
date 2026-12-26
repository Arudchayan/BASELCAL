import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { assessmentsFor } from './assessments';
import { previewCalendar } from './ics';
import { sessionMeetsInWeek } from './conflicts';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import type { Course, PlanState } from './types';

const dates = '02-24 03-03 03-10 03-17 03-24 04-07 04-14 04-21 04-28 05-05 05-12 05-19 05-26 06-02'.split(' ').map(date => `2027-${date}`);
const closures = '03-31'.split(' ').map(date => `2027-${date}`);

describe('Distributed Information Systems, Spring 2027', () => {
  it('shows exactly the published meetings in the weekly grid and reviewed calendar', () => {
    const course = COURSES.find(course => course.id === 'S-15729') as Course;
    expect(course.url).toBe('https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306382');
    expect(course.cp).toBe(6);
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const result = previewCalendar(plan, 'VV dates', { sems: ['s2'] });
    expect(result.count).toBe(dates.length * 2);
    expect(result.courses[0].dates).toEqual(dates.flatMap(date => [date, date]));
    expect(result.omitted).toEqual([]);

    const clocks = [...result.ics.matchAll(/^DTSTART;TZID=Europe\/Zurich:(\d{8})T(\d{6})\r?$/gm)];
    expect(new Set(clocks.map(match => match[2]))).toEqual(new Set(["101500","121500"]));
    for (const date of [dates[0], dates.find(date => date > '2027-03-28')!]) {
      const day = date.replaceAll('-', '');
      expect(clocks.filter(match => match[1] === day).map(match => match[2]).sort()).toEqual(["101500","121500"]);
    }
    for (const date of dates) {
      expect(course.schedule!.filter(session => sessionMeetsInWeek(session, mondayOfWeek(parseIsoDate(date)!)))).toHaveLength(2);
    }
    for (const date of closures) {
      expect(course.schedule!.some(session => sessionMeetsInWeek(session, mondayOfWeek(parseIsoDate(date)!)))).toBe(false);
    }
    expect(course.schedule!.filter(session => session.time === '10:15 - 12:00').every(session => session.room === '')).toBe(true);
    expect(course.schedule!.filter(session => session.time === '12:15 - 14:00').every(session => session.room === 'Spiegelgasse 5, Seminarraum 05.002')).toBe(true);
    expect(assessmentsFor(course.id, 's2')).toEqual({
      sourceUrl: course.url,
      entries: [{ label: 'Final exam', certainty: 'window', slots: ['23','24','25'].map(day => ({ date: `2027-06-${day}`, time: null })), note: 'Expected exam dates; time and room are not published.' }],
    });
    expect(result.ics).not.toMatch(/202706(23|24|25)T/);
  });
});
