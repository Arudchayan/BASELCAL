import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { assessmentsFor } from './assessments';
import { sessionMeetsInWeek } from './conflicts';
import { previewCalendar } from './ics';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import type { Course, PlanState } from './types';

const dates = '02-23 03-02 03-09 03-16 03-23 04-06 04-13 04-20 04-27 05-04 05-11 05-18 05-25 06-01'
  .split(' ').map(day => `2027-${day}`);

describe('Finance and Insurance Mathematics, Spring 2027', () => {
  it('exports the 14 published lecture dates and keeps the exam unconfirmed', () => {
    const course = COURSES.find(item => item.id === 'E-44811') as Course;
    const url = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=297651';
    expect(course.cp).toBe(4);
    expect(course.url).toBe(url);
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const preview = previewCalendar(plan, 'VV dates', { sems: ['s2'] });
    expect(preview.count).toBe(dates.length);
    expect(preview.courses[0].dates).toEqual(dates);
    expect(preview.omitted).toEqual([]);
    for (const date of dates) {
      const slots = course.schedule!.filter(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate(date)!)));
      expect(slots).toHaveLength(1);
      expect(slots[0]).toMatchObject({ day: 'Tuesday', time: '09:15 - 12:00', room: 'Kollegienhaus, Hörsaal 114' });
    }
    expect(course.schedule!.some(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate('2027-03-30')!)))).toBe(false);
    expect(assessmentsFor(course.id, 's2')).toEqual({
      sourceUrl: url, entries: [{ label: 'Written exam', certainty: 'unconfirmed', note: 'Final teaching week; exact date, time, and room are not published.' }],
    });
    expect(assessmentsFor(course.id, 's1').sourceUrl).toBeUndefined();
    expect(preview.ics).not.toContain('Written exam');
  });
});
