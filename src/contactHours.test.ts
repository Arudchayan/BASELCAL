import { describe, expect, it } from 'vitest';
import { contactDuration, weeklyContactHours } from './contactHours';
import type { Course, ScheduleSession } from './types';

const session = (day: string, time: string, extra: Partial<ScheduleSession> = {}): ScheduleSession =>
  ({ day, time, room: '', ...extra });
const course = (id: string, schedule: ScheduleSession[], scheduleStatus?: Course['scheduleStatus']) =>
  ({ id, title: id, schedule, scheduleStatus }) as Course;

describe('weekly contact hours', () => {
  it('sums exact minutes and overlapping separate courses, but dedupes the same course slot', () => {
    const a = course('A', [session('Monday', '08:15–10:00'), session('Monday', '8:15 - 10:00', { room: 'new room' })]);
    const b = course('B', [session('Tuesday', '10:15–12:00')]);
    expect(weeklyContactHours([a, b])).toMatchObject({ totalMinutes: 210, minutesByDay: [105, 105, 0, 0, 0, 0, 0] });
    expect(contactDuration(210)).toBe('3.5 h');
    expect(weeklyContactHours([a, b, course('C', [session('Monday', '08:15–10:00')])]).totalMinutes).toBe(315);
  });

  it('keeps malformed and non-fixed sessions out, including contracts with stale times', () => {
    const courses = [
      course('missing', [session('Monday', '')]),
      course('invalid', [session('Monday', '12:30-10:00')]),
      ...(['contract', 'thesis', 'unknown'] as const).map(status => course(status, [session('Monday', '08:00-10:00')], status)),
      course('weekend', [session('Sunday', '10:00-10:35')]),
    ];
    const result = weeklyContactHours(courses);
    expect(result.minutesByDay).toEqual([0, 0, 0, 0, 0, 0, 35]);
    expect(result.noFixedSchedule.map(({ id }) => id)).toEqual(['missing', 'invalid', 'contract', 'thesis', 'unknown']);
    expect(contactDuration(35)).toBe('35 min');
  });

  it('uses the actual meeting day and prevents a room change from doubling the load', () => {
    const c = course('A', [
      session('Monday', '14:15-16:00', { from: '2026-09-21', until: '2026-10-19' }),
      session('Monday', '14:15-16:00', { from: '2026-10-19', until: '2026-12-14', room: 'new room' }),
    ]);
    const tue = course('B', [session('Tuesday', '14:15-16:00', { from: '2026-09-22', until: '2026-12-15' })]);
    expect(weeklyContactHours([c, tue], new Date(2026, 8, 14), 's1')).toMatchObject({ totalMinutes: 0, noFixedSchedule: [] });
    expect(weeklyContactHours([c, tue], new Date(2026, 8, 21), 's1').totalMinutes).toBe(210);
    expect(weeklyContactHours([c, tue], new Date(2026, 9, 19), 's1').totalMinutes).toBe(210);
  });
});
