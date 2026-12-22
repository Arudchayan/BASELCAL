import { expect, it } from 'vitest';
import { COURSES } from './courses';

it('shows the published Spring 2027 Machine Learning objectives', () => {
  const lecture = COURSES.find(({ id }) => id === 'ML-17165');
  expect(lecture).toMatchObject({ cp: 8, lecturer: 'Volker Roth' });
  expect(lecture?.url).toBe('https://vorlesungsverzeichnis.unibas.ch/en/course-directory?id=306398');
  expect(lecture?.syllabus).toEqual([
    "Explain the theoretical foundations of machine learning.",
    "Apply linear models, Gaussian processes, statistical learning methods, mixture models and clustering.",
    "Apply deep learning and traditional and large language models.",
    "Use Python and PyTorch to implement machine learning methods.",
  ]);
  expect(lecture?.exam).toContain('Submit more than 70%');
});
