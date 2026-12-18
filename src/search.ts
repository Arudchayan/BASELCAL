import type { Course } from './types';

export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

type SearchableCourse = Pick<Course, 'title' | 'code' | 'note' | 'lecturer' | 'description' | 'syllabus' | 'schedule'>;

export function courseSearchText(course: SearchableCourse): string {
  return normalizeSearch([
    course.title,
    course.code,
    course.note,
    course.lecturer,
    course.description,
    ...(course.syllabus ?? []),
    ...(course.schedule ?? []).map(session => session.room),
  ].filter(Boolean).join(' '));
}
