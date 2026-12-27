import { describe, expect, it } from 'vitest';
import { studyWindows, studyWindowClock } from './studyWindows';
import type { Course, ScheduleSession } from './types';
import { parseIsoDate } from './scheduleDates';

const session = (day: string, time: string, from = '2027-02-22', until = '2027-06-06'): ScheduleSession =>
  ({ day, time, room: '', from, until });
const course = (id: string, schedule: ScheduleSession[]): Course => ({ id, title: id, schedule }) as Course;
const gaps = (courses: Course[], week = '2027-02-22') =>
  studyWindows(courses, parseIsoDate(week)!, 's2', 'fall-2026');

describe('between-class study windows', () => {
  it('merges nested, duplicate, overlapping and adjacent blocks without fake gaps', () => {
    const sources = [
      course('a', [session('Monday', '10:15-12:00'), session('Monday', '08:15-10:00'),
        session('Monday', '08:15-10:00'), session('Monday', '16:45-17:00')]),
      course('b', [session('Monday', '09:00-10:15'), session('Monday', '11:00-11:30'),
        session('Monday', '12:30-13:45'), session('Monday', '13:45-14:15')]),
    ];
    const original = JSON.stringify(sources);
    expect(gaps(sources)).toEqual([
      { day: 'Monday', date: '2027-02-22', start: 720, end: 750 },
      { day: 'Monday', date: '2027-02-22', start: 855, end: 1005 },
    ]);
    expect(JSON.stringify(sources)).toBe(original);
  });

  it('ignores gaps under 30 minutes, invalid times, single sessions and empty days', () => {
    const sources = [course('a', [session('Tuesday', '9:00–10:01'), session('Tuesday', '10:30-11:45'),
      session('Tuesday', 'bad'), session('Wednesday', '13:00-14:00')]), course('unscheduled', [])];
    expect(gaps(sources)).toEqual([]);
    expect(gaps([])).toEqual([]);
  });

  it('uses the selected dated week and excludes the published Easter break', () => {
    const sources = [course('a', [session('Wednesday', '09:00-10:15'), session('Wednesday', '11:00-12:00'),
      session('Wednesday', '10:00-11:15', '2027-03-03', '2027-03-03')])];
    expect(gaps(sources)).toEqual([{day:'Wednesday',date:'2027-02-24',start:615,end:660}]);
    expect(gaps(sources, '2027-03-01')).toEqual([]);
    expect(gaps(sources, '2027-03-29')).toEqual([]);
    expect(gaps(sources, '2027-08-02')).toEqual([]);
  });

  it('handles dated out-of-teaching-window weekend meetings without crossing days', () => {
    const sources = [course('a', [
      session('Saturday','07:15-08:00','2027-06-12','2027-06-12'),
      session('Saturday','19:00-20:00','2027-06-12','2027-06-12'),
      session('Sunday','07:00-08:00','2027-06-13','2027-06-13'),
    ])];
    expect(gaps(sources, '2027-06-07')).toEqual([{day:'Saturday',date:'2027-06-12',start:480,end:1140}]);
    expect(studyWindowClock(435)).toBe('07:15');
    expect(studyWindowClock(1140)).toBe('19:00');
  });

  it('uses the alternative semester mapping and never invents provisional schedules', () => {
    const sources = [course('a', [session('Monday','09:00-10:00'), session('Monday','11:00-12:00')])];
    const week = parseIsoDate('2027-02-22')!;
    expect(studyWindows(sources, week, 's1', 'spring-2027')).toEqual(gaps(sources));
    expect(studyWindows(sources, week, 's1', 'fall-2026')).toEqual([]);
    expect(studyWindows(sources, week, 's2', 'spring-2032')).toEqual([]);
  });
});
