import { describe, expect, it } from 'vitest';
import { sessionMeetsInWeek } from './conflicts';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { mondayOfWeek, parseIsoDate } from './scheduleDates';
import { mapEventIdsToCourses } from './unical';
import type { Course, PlanState } from './types';

const course = (COURSES as readonly Course[]).find(row => row.id === 'AD-11039')!;
const dates = '02-23 03-02 03-09 03-16 03-23 04-06 04-13 04-20 04-27 05-04 05-11 05-18 05-25 06-01'
  .split(' ').map(date => '2027-' + date);
const room = 'Spiegelgasse 5, Seminarraum 05.002';
const movedRoom = 'Spiegelgasse 1, Seminarraum 00.003';

describe('Analysis II practical, Spring 2027', () => {
  it('keeps the selected group as one 2 CP course, without adding the lecture or alternative groups', () => {
    const result = mapEventIdsToCourses(['298443', '306110']);
    expect(result.unknownIds).toEqual([]);
    expect(result.ambiguous).toEqual([]);
    expect(result.matched.map(({ id, cp }) => [id, cp])).toEqual([['AD-11039', 2]]);
    expect(course.url).toContain('id=306110');
    expect(course.lecturer).toBe('Gianluca Crippa');
    expect(course.exam).toContain('only after passing');
    expect(course.exam).toContain('optional');
  });

  it('exports all and only the 14 published group 02 meetings, including the one-off room change', () => {
    const plan: PlanState = { s1: [], s2: [course], s3: [], s4: [] };
    const result = previewCalendar(plan, 'Group 02', { sems: ['s2'] });
    expect(result.omitted).toEqual([]);
    expect(result.courses[0].dates).toEqual(dates);
    expect(result.ics).toContain('DTSTART;TZID=Europe/Zurich:20270427T121500');
    expect(result.ics).toContain('DTEND;TZID=Europe/Zurich:20270427T140000');
    expect(result.ics).toContain('LOCATION:Spiegelgasse 1');
    for (const date of dates) {
      const slots = course.schedule!.filter(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate(date)!), 's2'));
      expect(slots.map(slot => [slot.room, slot.time]), date).toEqual([
        [date === '2027-04-27' ? movedRoom : room, '12:15 - 14:00'],
      ]);
    }
    expect(course.schedule!.some(slot => sessionMeetsInWeek(slot, mondayOfWeek(parseIsoDate('2027-03-30')!), 's2'))).toBe(false);
  });
});
