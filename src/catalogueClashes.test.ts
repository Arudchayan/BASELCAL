import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { withoutDatedClashes } from './catalogueClashes';
import type { Course, ScheduleSession } from './types';

const lookup = (id: string) => COURSES.find(c => c.id === id)! as Course;
const planned=lookup('E-58920'), candidate=lookup('E-74535');
const slot = (time: string, from?:string, until?:string): ScheduleSession =>
  ({day:'Tuesday',time,room:'Synthetic',from,until});
const withSlot = (course: Course, id:string, schedule:ScheduleSession[]):Course =>
  ({...course,id,schedule,scheduleStatus:'scheduled'});
const ids = (xs:Course[])=>xs.map(c=>c.id);

describe('catalogue dated clash filter',()=>{
  it('screens actual overlapping dated Spring offerings, not wrong-year schedules',()=>{
    expect(withoutDatedClashes([candidate],[planned],'s2','fall-2026')).toEqual([]);
    expect(withoutDatedClashes([candidate],[planned],'s1','spring-2027')).toEqual([]);
    expect(withoutDatedClashes([candidate],[planned],'s4','fall-2026')).toEqual([candidate]);
  });
  it('does not hide undated, half-dated, malformed, reversed, unknown or missing schedules',()=>{
    const fixture=[
      withSlot(candidate,'undated',[slot('14:15 - 16:00')]),
      withSlot(candidate,'half',[slot('14:15 - 16:00','2027-03-02')]),
      withSlot(candidate,'malformed',[slot('14:15 - 16:00','2027-02-30','2027-03-09')]),
      withSlot(candidate,'reversed',[slot('14:15 - 16:00','2027-03-09','2027-03-02')]),
      {...candidate,id:'unknown',scheduleStatus:'unknown' as const},
      {...candidate,id:'absent',schedule:undefined},
    ];
    expect(withoutDatedClashes(fixture,[planned],'s2','fall-2026')).toEqual(fixture);
    expect(withoutDatedClashes([candidate],[fixture[0]],'s2','fall-2026')).toEqual([candidate]);
  });
  it('keeps adjacent, disjoint dates, Easter break, and unrelated existing clashes',()=>{
    const existing=withSlot(planned,'existing',[slot('10:00 - 12:00','2027-03-02','2027-03-16')]);
    const colliding=withSlot(candidate,'colliding',[slot('11:00 - 12:30','2027-03-02','2027-03-16')]);
    const adjacent=withSlot(candidate,'adjacent',[slot('12:00 - 13:00','2027-03-02','2027-03-16')]);
    const later=withSlot(candidate,'later',[slot('11:00 - 12:30','2027-04-06','2027-04-06')]);
    const breakOnly=withSlot(candidate,'break',[slot('11:00 - 12:30','2027-03-30','2027-03-30')]);
    const breakPlan=withSlot(planned,'break-plan',[slot('10:00 - 12:00','2027-03-02','2027-04-13')]);
    expect(ids(withoutDatedClashes([colliding,adjacent,later],[existing],'s2','fall-2026'))).toEqual(['adjacent','later']);
    expect(withoutDatedClashes([breakOnly],[breakPlan],'s2','fall-2026')).toEqual([breakOnly]);
    // Existing board collisions are not a reason to exclude an unrelated candidate.
    expect(withoutDatedClashes([later],[existing,colliding],'s2','fall-2026')).toEqual([later]);
  });
  it('is a stable, read-only filter',()=>{
    const unknown={...candidate,id:'unknown',schedule:undefined};
    const list=[unknown,candidate];const plan=[planned];
    const before=JSON.stringify({list,plan});
    expect(withoutDatedClashes(list,plan,'s2','fall-2026')).toEqual([unknown]);
    expect(JSON.stringify({list,plan})).toBe(before);
  });
});
