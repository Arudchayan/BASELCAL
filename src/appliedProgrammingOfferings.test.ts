import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { previewCalendar } from './ics';
import { sessionMeetsInWeek } from './conflicts';
import { parseIsoDate } from './scheduleDates';
import { mapEventIdsToCourses } from './unical';
import type { Course, PlanState } from './types';

const course = (COURSES as readonly Course[]).find(item => item.id === 'E-64323')!;
const springDates = '02-22 03-01 03-08 03-15 03-22 04-05 04-12 04-19 04-26 05-03 05-10 05-24 05-31'.split(' ').map(d => '2027-' + d);
const fallDates = '09-21 09-28 10-05 10-12 10-19 10-26 11-02 11-09 11-16 11-23 11-30 12-07 12-14'.split(' ').map(d => '2026-' + d);
const fallRoom = 'Kollegienhaus, Seminarraum 103';
const fallLaterRoom = 'Rosshofgasse (Schnitz), Seminarraum S 01';
const springRoom = 'Rosshofgasse (Schnitz), Sitzungszimmer S 183';

describe('published Applied Programming Projects offerings', () => {
  it('resolves both official UniCal IDs to one 3 CP course', () => {
    for (const ids of [['00303302'], ['307587'], ['00303302', '307587']]) {
      const result = mapEventIdsToCourses(ids);
      expect(result.unknownIds).toEqual([]);
      expect(result.ambiguous).toEqual([]);
      expect(result.matched.map(({ id, cp }) => [id, cp])).toEqual([['E-64323', 3]]);
    }
    expect(course.url).toContain('id=307587');
    expect(course.lang).toBe('German');
    expect(course.note).toContain('English in Fall 2026');
  });

  it('keeps the distinct published weeks, rooms and local times', () => {
    for (const [semester, dates] of [['s1', fallDates], ['s2', springDates]] as const) {
      const plan: PlanState = { s1: [], s2: [], s3: [], s4: [], [semester]: [course] };
      const result = previewCalendar(plan, 'Published VV dates', { sems: [semester] });
      expect(result.omitted.map(slot => slot.reason)).toEqual(Array(semester === 's1' ? 3 : 2).fill('Outside the selected semester'));
      expect(result.courses[0].dates).toEqual(dates);
      expect(result.ics).toMatch(/DTSTART;TZID=Europe\/Zurich:\d{8}T141500/);
      expect(result.ics).toMatch(/DTEND;TZID=Europe\/Zurich:\d{8}T160000/);
      dates.forEach((date, index) => {
        const rows = course.schedule!.filter(row => sessionMeetsInWeek(row, parseIsoDate(date)!, semester));
        expect(rows.map(row => row.room), date).toEqual([semester === 's2' ? springRoom : index < 4 ? fallRoom : fallLaterRoom]);
      });
      if (semester === 's1') {
        expect(result.ics).not.toContain('S 183');
        expect(result.ics).toContain('UNTIL=20261214T225900Z');
      } else {
        expect(result.ics).not.toContain('Seminarraum 103');
        expect(result.ics).not.toContain('Seminarraum S 01');
        expect(result.ics).toContain('UNTIL=20270322T225900Z');
        expect(result.ics).toContain('UNTIL=20270531T215900Z');
      }
    }

    for (const holiday of ['2027-03-29', '2027-05-17']) {
      expect(course.schedule!.some(row => sessionMeetsInWeek(row, parseIsoDate(holiday)!, 's2')), holiday).toBe(false);
    }
  });
});
