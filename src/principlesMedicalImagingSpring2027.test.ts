import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { assessmentsFor } from './assessments';
import { sessionMeetsInWeek } from './conflicts';
import { previewCalendar } from './ics';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import type { Course, PlanState } from './types';

const dates = '02-24 03-03 03-10 03-17 03-24 04-07 04-14 04-21 04-28 05-05 05-12 05-19 05-26 06-02'
  .split(' ').map(day => `2027-${day}`);

describe('Principles of Medical Imaging, Spring 2027', () => {
  it('exports the 14 published lecture dates and keeps the exam unconfirmed', () => {
    const course = COURSES.find(item => item.id === 'E-28420') as Course;
    const url = 'https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306697';
    expect(course.cp).toBe(3);
    expect(course.url).toBe(url);
    expect(course.exam).toContain('Course registration also registers you for the exam.');
    expect(course.exam).toContain('One retake; the better result counts.');
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const preview = previewCalendar(plan, 'VV dates', { sems: ['s2'] });
    expect(preview.count).toBe(dates.length);
    expect(preview.courses[0].dates).toEqual(dates);
    expect(preview.omitted).toEqual([]);
    for (const date of dates) {
      const slots = course.schedule!.filter(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate(date)!)));
      expect(slots).toHaveLength(1);
      expect(slots[0]).toMatchObject({ day: 'Wednesday', time: '10:15 - 12:00', room: 'Hegenheimermattweg 167B, Lecture Hall 02. 097' });
    }
    expect(course.schedule!.some(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate('2027-03-31')!)))).toBe(false);
    expect(assessmentsFor(course.id, 's2')).toEqual({
      sourceUrl: url, entries: [{ label: 'Multiple-choice exam', certainty: 'unconfirmed', note: 'Date, time, and room are not published. Course registration also registers you for the exam. One retake; the better result counts.' }],
    });
    expect(assessmentsFor(course.id, 's1').sourceUrl).toBeUndefined();
    expect(preview.ics).not.toContain('Multiple-choice exam');
  });
});
