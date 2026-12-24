import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { sessionMeetsInWeek } from './conflicts';
import { previewCalendar } from './ics';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import type { Course, PlanState } from './types';

const dates = '02-22 03-01 03-08 03-15 03-22 04-05 04-12 04-19 04-26 05-03 05-10 05-24 05-31'
  .split(' ').map(day => `2027-${day}`);
// Keep the explicit official rows as the oracle; holiday rows are not meetings.
describe('Machine Intelligence, Spring 2027', () => {
  it('shows the official scheduled dates and omits the two closure weeks', () => {
    const course = COURSES.find(item => item.id === 'ML-45366') as Course;
    expect(course.cp).toBe(6);
    expect(course.url).toContain('id=306356');
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const preview = previewCalendar(plan, 'VV dates', { sems: ['s2'] });
    expect(preview.count).toBe(dates.length);
    expect(preview.courses[0].dates).toEqual(dates);
    expect(preview.omitted).toEqual([]);
    for (const date of dates) {
      const meetings = course.schedule!.filter(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate(date)!)));
      expect(meetings).toHaveLength(1);
      expect(meetings[0]).toMatchObject({ day: 'Monday', time: '10:15 - 12:00', room: 'Spiegelgasse 1, Seminarraum 00.003' });
    }
    for (const date of ['2027-03-29', '2027-05-17']) {
      expect(course.schedule!.some(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate(date)!)))).toBe(false);
    }
    expect(preview.ics).toContain('DTSTART;TZID=Europe/Zurich:20270222T101500');
    expect(preview.ics).toContain('DTSTART;TZID=Europe/Zurich:20270405T101500');
    expect(preview.ics).toContain('DTSTART;TZID=Europe/Zurich:20270524T101500');
  });
});
