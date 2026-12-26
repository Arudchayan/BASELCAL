import { describe, expect, it } from 'vitest';
import { semesterWeekOverview } from './semesterWeekOverview';
import { COURSES } from './courses';
import type { Course, ScheduleSession } from './types';

const session = (day:string,time:string,extra:Partial<ScheduleSession>={}):ScheduleSession => ({day,time,room:'',...extra});
const course = (id:string,schedule:ScheduleSession[],status?:Course['scheduleStatus']) =>
  ({id,title:id,schedule,scheduleStatus:status}) as Course;
const fixture = (COURSES as Course[]).filter(c=>['E-58920','E-74535'].includes(c.id));

describe('semester teaching-week overview',()=>{
  it('shows 15 published Spring weeks and the 17-hour early block, with seven clash weeks',()=>{
    const r=semesterWeekOverview(fixture,'s2','fall-2026')!;
    expect(r.rows).toHaveLength(16);
    expect(r.rows[0]).toMatchObject({date:'2027-02-01',minutes:1020,clashes:0,outsideTeaching:true,estimated:false});
    expect(r.rows[1]).toMatchObject({date:'2027-02-22',minutes:150,clashes:0,outsideTeaching:false});
    expect(r.rows.filter(row=>row.clashes).map(row=>row.date)).toEqual([
      '2027-03-01','2027-03-08','2027-03-22','2027-04-05','2027-04-19','2027-05-03','2027-05-17']);
    expect(r).toMatchObject({clashWeeks:7,firstClash:'2027-03-01',peakMinutes:1020});
    expect(r.rows.find(row=>row.date==='2027-03-29')).toMatchObject({minutes:0,clashes:0});
    expect(r.rows.at(-1)?.date).toBe('2027-05-31');
  });
  it('extends only exact valid academic-term meetings, and counts extra-week clashes',()=>{
    const early={from:'2027-02-01',until:'2027-02-01'};
    const late={from:'2027-07-05',until:'2027-07-05'};
    const courses=[course('A',[session('Monday','10:00-11:00',early),session('Monday','10:00-11:00',early),
      session('Monday','10:00-11:00',late),
      session('Monday','09:00-10:00',{from:'2027-02-08',until:'2027-02-15'}),
      session('Monday','09:00-10:00',{from:'2026-11-02',until:'2026-11-02'}),
      session('Tuesday','10:00-11:00',{from:'2027-02-15',until:'2027-02-15'}),
      session('Monday','invalid',{from:'2027-02-15',until:'2027-02-15'})]),
      course('B',[session('Monday','10:30-11:30',early)]),
      course('undated',[session('Monday','12:00-13:00')])];
    const snapshot=JSON.stringify(courses);
    const r=semesterWeekOverview(courses,'s2','fall-2026')!;
    const extras=r.rows.filter(row=>row.outsideTeaching);
    expect(extras.map(row=>row.date)).toEqual(['2027-02-01','2027-07-05']);
    expect(extras[0]).toMatchObject({minutes:120,clashes:1,estimated:false});
    expect(extras[1]).toMatchObject({minutes:60,clashes:0,estimated:false});
    expect(r.firstClash).toBe('2027-02-01');
    expect(JSON.stringify(courses)).toBe(snapshot);
  });
  it('uses the selected start term and returns no invented weeks for unpublished periods',()=>{
    expect(semesterWeekOverview(fixture,'s1','spring-2027')?.rows).toEqual(semesterWeekOverview(fixture,'s2','fall-2026')?.rows);
    const fall=semesterWeekOverview([],'s1','fall-2026')!;
    expect(fall.rows[0].date).toBe('2026-09-14');
    expect(fall.rows.at(-1)?.date).toBe('2026-12-14');
    expect(semesterWeekOverview(fixture,'s2','spring-2032')).toBeNull();
  });
  it('deduplicates duplicate room blocks, counts weekends and separate overlapping courses',()=>{
    const range={from:'2027-02-22',until:'2027-03-07'};
    const courses=[course('A',[session('Monday','10:15-12:00',range),session('Monday','10:15-12:00',{...range,room:'new room'}),session('Sunday','12:00-13:00',range)]),
      course('B',[session('Monday','11:00-12:00',range)])];
    const snapshot=JSON.stringify(courses);
    const r=semesterWeekOverview(courses,'s2','fall-2026')!;
    expect(r.rows[0]).toMatchObject({minutes:225,clashes:1,estimated:false});
    expect(r.rows[1]).toMatchObject({minutes:225,clashes:1});
    expect(r.rows[2]).toMatchObject({minutes:0,clashes:0});
    expect(JSON.stringify(courses)).toBe(snapshot);
  });
  it('labels undated projected weeks as estimated and incomplete schedules honestly',()=>{
    const courses=[course('estimated',[session('Monday','10:00-11:00')]),
      course('bad',[session('Wednesday','bad')]),course('contract',[],'contract'),
      course('elsewhere',[session('Monday','10:00-11:00',{from:'2026-09-14',until:'2026-12-14'})]),
      course('partial',[session('Tuesday','10:00-11:00'),session('Unknown','10:00-11:00')])];
    const r=semesterWeekOverview(courses,'s2','fall-2026')!;
    expect(r.estimated).toBe(true);
    expect(r.rows[0]).toMatchObject({minutes:120,estimated:true});
    expect(r.rows.find(row=>row.date==='2027-03-29')).toMatchObject({minutes:0,clashes:0,estimated:false});
    expect(r.incomplete.map(c=>c.id).sort()).toEqual(['bad','contract','elsewhere','partial']);
  });
  it('does not imply missing/empty courses have scheduled contact',()=>{
    const r=semesterWeekOverview([],'s2','fall-2026')!;
    expect(r).toMatchObject({clashWeeks:0,peakMinutes:0,estimated:false,incomplete:[]});
    expect(r.rows.every(row=>row.minutes===0&&row.clashes===0)).toBe(true);
    expect(semesterWeekOverview([course('unknown',[],'unknown')],'s2','fall-2026')!.incomplete.map(c=>c.id)).toEqual(['unknown']);
  });
});
