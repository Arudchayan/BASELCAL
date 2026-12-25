import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { courseSearchText, matchesSearch, normalizeSearch } from './search';

const catalogue = COURSES.map(course => ({ id: course.id, text: courseSearchText(course) }));
const results = (query: string) => {
  const terms = normalizeSearch(query).split(' ');
  return catalogue.filter(course => matchesSearch(course.text, terms)).map(course => course.id);
};

describe('multi-term catalogue search', () => {
  it.each([
    'Crippa 10489', '10489 Crippa', 'Gianluca Crippa',
    'Hörsaal 10489', '  Gianluca   Crippa  ', '10489\tCrippa\nHörsaal',
    'HORSaal 10489', 'Ho\u0308rsaal 10489',
  ])('matches terms across catalogue fields: %s', query => {
    expect(results(query)).toContain('AD-10489-1');
  });

  it('returns the same order for terms reversed or padded', () => {
    const ids = results('Crippa 10489');
    expect(ids).not.toHaveLength(0);
    expect(results('10489 Crippa')).toEqual(ids);
    expect(results('  Crippa   10489\t')).toEqual(ids);
    expect(ids).toEqual(COURSES.filter(course => ids.includes(course.id)).map(course => course.id));
  });

  it('makes blank and whitespace-only queries equivalent', () => {
    const all = COURSES.map(course => course.id);
    expect(results('')).toEqual(all);
    expect(results(' \t\n ')).toEqual(all);
  });

  it('requires every term, preserving single-term, legacy phrases and unknown queries', () => {
    expect(results('10489')).toContain('AD-10489-1');
    expect(results('Analysis I')).toContain('AD-10489-1');
    expect(results('alte universitat, horsaal')).toContain('AD-10489-1');
    expect(results('10489 zzz-no-such-course')).toEqual([]);
    expect(matchesSearch(undefined, [''])).toBe(false);
  });
});
