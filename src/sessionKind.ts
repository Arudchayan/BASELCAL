import type { SessionKind } from './types';

export const SESSION_KIND_LABELS: Record<SessionKind, string> = {
  lecture: 'LEC',
  'main-lecture': 'MAIN LEC',
  practical: 'PRAC',
  seminar: 'SEM',
  'lecture-practical': 'LEC+PRAC',
  colloquium: 'COLLOQ',
  internship: 'INTERN',
  'lecture-internship': 'LEC+INTERN',
};

export function sessionKindLabel(kind: SessionKind | string | undefined): string | undefined {
  return kind && Object.hasOwn(SESSION_KIND_LABELS, kind) ? SESSION_KIND_LABELS[kind as SessionKind] : undefined;
}
