import { describe, expect, it } from 'vitest';
import { assessmentAgenda, type AgendaCourse } from './assessmentAgendaModel';
import { assessmentsFor } from './assessments';
import { semesterPeriod } from './semesterCalendar';

const slot = (date: string, time: string) => ({ date, time });
const day = '2027-06-23';
const course = (id: string, time: string, certainty: 'confirmed' | 'expected' = 'confirmed', date = day): AgendaCourse => ({
  id, title: id, entries: [{ label: 'Exam', certainty, slots: [slot(date, time)] }],
});

describe('chronological term-scoped assessment agenda', () => {
  it('sorts stable same-day slots and separates confirmed overlaps from merely adjacent and tentative ones', () => {
    const input: AgendaCourse[] = [
      course('C', '12:30–13:30'), course('B', '11:30–12:30'),
      course('A', '10:00–12:00'), course('D', '10:30–11:00', 'expected'),
      { id: 'E', title: 'E', entries: [{ label: 'Presentations', certainty: 'window', slots: [slot('2027-06-24', '09:00–15:00'), slot(day, '09:00–15:00')] }] },
      { id: 'F', title: 'F', entries: [{ label: 'Final exam', certainty: 'unconfirmed', note: 'Expected dates: June 23–25, 2027. Time not published.' }] },
    ];
    const before = JSON.stringify(input);
    const result = assessmentAgenda(input, 'spring-2027');
    expect(result.days.map(d => d.date)).toEqual([day, '2027-06-24']);
    expect(result.days[0].slots.map(s => s.courseId)).toEqual(['E', 'A', 'D', 'B', 'C']);
    expect(result.days[0].confirmed.map(p => [p.first.courseId, p.second.courseId])).toEqual([['A', 'B']]);
    expect(result.confirmedCount).toBe(1);
    expect(result.days[0].possible.map(p => [p.first.courseId, p.second.courseId])).toEqual([
      ['E', 'A'], ['E', 'D'], ['E', 'B'], ['E', 'C'], ['A', 'D'],
    ]);
    expect(result.possibleCount).toBe(5);
    expect(result.days[1].confirmed).toEqual([]);
    expect(result.unconfirmed).toHaveLength(1);
    expect(result.unconfirmed[0].note).toContain('June 23–25');
    expect(JSON.stringify(input)).toBe(before);
  });

  it('never collides an assessment with its own alternative windows or duplicate rows', () => {
    const e: AgendaCourse = { id: 'E', title: 'Same title', entries: [
      { label: 'Choose a presentation slot', certainty: 'window', slots: [slot(day, '09:00–11:00'), slot(day, '09:00–11:00'), slot(day, '10:00–12:00')] },
    ] };
    const other = { ...course('B', '12:00–13:00'), title: 'Same title' };
    const result = assessmentAgenda([e, e, other], 'spring-2027');
    expect(result.days[0].slots).toHaveLength(3);
    expect(result.days[0].confirmed).toEqual([]);
    expect(result.days[0].possible).toEqual([]);
  });

  it('keeps equal starts deterministic and distinguishes different course IDs with equal names', () => {
    const a = { ...course('A', '10:00–11:00'), title: 'Same name' };
    const b = { ...course('B', '10:00–11:00'), title: 'Same name' };
    const result = assessmentAgenda([b, a], 'spring-2027');
    expect(result.days[0].slots.map(s => s.courseId)).toEqual(['A', 'B']);
    expect(result.confirmedCount).toBe(1);
    expect(result.days[0].confirmed[0].first.courseId).not.toBe(result.days[0].confirmed[0].second.courseId);
  });

  it('excludes wrong-term, invalid and reversed dates/times; never parses undated prose', () => {
    const wrong = course('A', '10:00–11:00', 'confirmed', '2026-12-23');
    const malformed = course('B', '10:00–11:00', 'expected', '2027-02-30');
    const reversed = course('C', '14:00–12:00');
    const unknown = course('D', 'published later');
    const mixed: AgendaCourse = { id: 'E', title: 'E', entries: [
      { label: 'Options', certainty: 'window', slots: [slot(day, '10:00–11:00'), slot('2027-08-01', '10:00–11:00')] },
    ] };
    const result = assessmentAgenda([wrong, malformed, reversed, unknown, mixed], 'spring-2027');
    expect(result.days.map(d => d.date)).toEqual([day]);
    expect(result.days[0].slots.map(s => s.courseId)).toEqual(['E']);
    expect(result.unconfirmed.map(c => c.courseId)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(result.confirmedCount).toBe(0);
    expect(assessmentAgenda([course('Z', '10:00–11:00')], 'fall-2026').days).toEqual([]);
  });

  it('uses actual structured June dates, preserves AI expected vs DIS unknown, and follows shifted cohorts', () => {
    const ids = ['S-17164', 'ML-17165', 'ML-13548', 'S-15729', 'AD-10906'];
    const listings = ids.map(id => ({ id, title: id, entries: assessmentsFor(id, 's2').entries }));
    const result = assessmentAgenda(listings, 'spring-2027');
    expect(result.days.map(d => d.date)).toEqual(['2027-04-15', '2027-06-15', '2027-06-17', day, '2027-06-24', '2027-06-25']);
    const ai = result.days.find(d => d.date === day)!;
    expect(ai.slots).toHaveLength(1);
    expect(ai.slots[0]).toMatchObject({ courseId: 'ML-13548', certainty: 'expected', time: '14:00–16:00' });
    expect(result.unconfirmed.find(r => r.courseId === 'S-15729')?.note).toContain('June 23–25');
    expect(result.unconfirmed.find(r => r.courseId === 'AD-10906')?.note).toContain('Time not published');
    expect(result.confirmedCount).toBe(0);
    for (const date of ['2027-06-24', '2027-06-25']) {
      expect(result.days.find(d => d.date === date)?.slots[0]).toMatchObject({ courseId: 'S-17164', certainty: 'window' });
    }
    const shifted = ids.map(id => ({ id, title: id, entries: assessmentsFor(id, 's1', 'spring-2027').entries }));
    expect(assessmentAgenda(shifted, semesterPeriod('s1', 'spring-2027').term)).toEqual(result);
    const later = ids.map(id => ({ id, title: id, entries: assessmentsFor(id, 's2', 'spring-2027').entries }));
    const empty = assessmentAgenda(later, semesterPeriod('s2', 'spring-2027').term);
    expect(empty.days).toEqual([]);
    expect(empty.unconfirmed).toHaveLength(ids.length);
    expect(assessmentAgenda([], 'spring-2027')).toEqual({ days: [], unconfirmed: [], confirmedCount: 0, possibleCount: 0 });
  });
});
