import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';

describe('catalogue content', () => {
  it('keeps generic syllabus templates out of course search and details', () => {
    for (const course of COURSES) {
      expect(course.syllabus?.join(' ') ?? '', course.id).not.toMatch(
        /fundamental concepts of the field|mitigate overfitting|master fundamental mathematical theorems|conduct independent literature review|design and evaluate scalable architectures|use proof techniques|deepen lecture topics|complete understanding of the topics/i,
      );
    }
  });

  it('uses course-specific topics when the directory lists them', () => {
    const syllabus = (id: string) => COURSES.find(course => course.id === id)?.syllabus?.join(' ');
    expect(syllabus('AD-10906')).toMatch(/graph algorithms/i);
    expect(syllabus('M-19300')).toMatch(/Markov processes/i);
    expect(syllabus('M-78105')).toMatch(/nonlinear dynamics/i);
    expect(syllabus('E-25637')).toMatch(/Monte Carlo simulations/i);
    expect(syllabus('E-49935')).toMatch(/ANOVA/i);
  });

  it.each(['ML', 'S', 'E'])('defers both %s project variants to the learning contract', prefix => {
    const variants = COURSES.filter(course => course.id.startsWith(prefix + '-PROJ'));
    expect(variants.map(course => course.cp).sort((a, b) => a - b)).toEqual([6, 12]);
    for (const course of variants) {
      expect(course.description).toMatch(/learning contract/i);
      expect(course.prerequisites).toBe('Requires a learning contract and consent of the supervisor.');
      expect(course.exam).toMatch(/agreed in the learning contract/i);
      expect(course.lecturer).toBe('Assigned supervisor');
      expect(course.syllabus).toBeUndefined();
    }
  });

  it('leaves missing prerequisites unknown instead of assuming a background', () => {
    for (const course of COURSES) {
      expect(course.prerequisites ?? '', course.id).not.toContain('general bachelor-level background is assumed');
    }
    for (const id of ['AD-62060', 'M-19300', 'M-79161', 'E-11680', 'E-25637']) {
      const course = COURSES.find(entry => entry.id === id);
      expect(course, id).toBeDefined();
      expect(course?.prerequisites, id).toBeUndefined();
    }
  });
});
