import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { courseSearchText, normalizeSearch } from './search';

const courses = COURSES.filter(course => course.id === 'AD-10489-1' || course.id === 'AD-10489-2');
const results = (query: string) =>
  courses.filter(course => courseSearchText(course).includes(normalizeSearch(query))).map(course => course.id);

describe('catalogue search text', () => {
  it.each([
    ['GIANLUCA CRIPPA', 'AD-10489-1'],
    ['topologische grundbegriffe', 'AD-10489-2'],
    ['use proof techniques', 'AD-10489-1'],
    ['alte universitat, horsaal', 'AD-10489-1'],
  ])('finds %s in course details', (query, id) => {
    expect(results(query)).toContain(id);
  });

  it('matches accent variants and Unicode composition equally', () => {
    const plain = results('horsaal');
    expect(plain.length).toBeGreaterThan(0);
    expect(results('Hörsaal')).toEqual(plain);
    expect(results('Hörsaal'.normalize('NFD'))).toEqual(plain);
  });

  it.each(['Analysis I', '10489', 'credited here'])('preserves a legacy match for %s', query => {
    expect(results(query)).toContain('AD-10489-1');
  });

  it('keeps empty searches in catalogue order and unknown text unmatched', () => {
    expect(results('')).toEqual(courses.map(course => course.id));
    expect(results('zzz-no-such-course')).toEqual([]);
  });
});
