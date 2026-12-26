import type { ConfirmRequest } from './ConfirmDialog';
import { ImportDetails, type ImportReportData } from './ImportReportModal';
import { findConflicts } from './conflicts';
import { isDisputedModule } from './coveragePolicy';
import { evaluatePack, type PackRules } from './degrees/ruleEngine';
import { allPlannedCourses, importPlanPayload, type PlanImportResult } from './planStorage';
import { DEFAULT_START_TERM, semestersFor, startTermLabel, type StartTerm } from './semesterCalendar';
import { SEMESTER_IDS, type PlanState } from './types';

interface CurrentBoard {
  plan: PlanState;
  admissionTarget: number;
  startTerm: StartTerm;
  completedCount: number;
  noteCount: number;
  wishlistCount: number;
  packRules: PackRules;
}

function reject(reason: string): ConfirmRequest {
  return {
    title: 'Import plan',
    message: reason + ' Your saved plan is unchanged.',
    confirmLabel: 'OK',
    variant: 'alert',
    onConfirm: () => undefined,
  };
}

export async function reviewPlanFile(
  file: File,
  current: CurrentBoard,
  apply: (imported: PlanImportResult, report: ImportReportData) => void,
): Promise<ConfirmRequest> {
  if (file.size > 5 * 1024 * 1024) return reject('Choose a plan JSON file of 5 MiB or less.');
  let imported: PlanImportResult | null;
  try {
    imported = importPlanPayload(JSON.parse(await file.text()));
  } catch {
    return reject('Could not read this file as JSON.');
  }
  if (!imported) return reject('Invalid plan data. Choose a BaselCal JSON export.');
  const { plan, droppedIds, duplicateIds, notes, shortlist, completed } = imported;
  const courses = allPlannedCourses(plan);
  if (!courses.length && droppedIds.length) return reject('No course references could be restored.');

  const term = imported.startTerm ?? DEFAULT_START_TERM;
  const admission = imported.admissionTarget ?? current.admissionTarget;
  const ev = evaluatePack(courses, current.packRules, admission);
  const conflicts = SEMESTER_IDS.reduce((n, sem) =>
    n + findConflicts(plan[sem], sem, undefined, false, term).length, 0);
  const disputes = courses.filter(c => isDisputedModule(c.id)).length;
  const unknown = courses.filter(c => c.type !== 'Admission' && c.module !== 'Thesis' &&
    !c.when?.toLowerCase().includes('learning contract') && !c.schedule?.length).length;
  const caveats: string[] = [];
  if (conflicts) caveats.push(`${conflicts} timetable conflict(s)`);
  if (disputes) caveats.push(`${disputes} disputed module(s)`);
  if (unknown) caveats.push(`${unknown} without a schedule`);

  const report: ImportReportData = {
    kept: semestersFor(term).filter(s => plan[s.id].length).map(s => ({ semTitle: s.title, courses: plan[s.id] })),
    droppedIds, duplicateIds, caveats,
    summary: `MSc ${ev.stats.mscTotal}/${ev.rules.mscTotal.target}, grand ${ev.stats.grandTotal}/${ev.rules.grandTotal.target}.`,
    status: ev.isComplete ? 'Credit targets met.' : ev.issues.slice(0, 3).join('; '),
  };
  const nextIds = new Set(courses.map(c => c.id));
  const removed = allPlannedCourses(current.plan).filter(c => !nextIds.has(c.id));
  const count = (n: number) => n === 1 ? '1 course' : n + ' courses';
  const change = (before: string | number, after: string | number) => before === after ? after : `${before} → ${after}`;
  const message = [
    courses.length
      ? `Replace your board with ${count(courses.length)} (${ev.stats.mscTotal} MSc CP).`
      : 'This empty plan will clear your board.',
    `${change(startTermLabel(current.startTerm), startTermLabel(term))} · Admission ${change(current.admissionTarget, admission)} CP · Completed ${change(current.completedCount, Object.keys(completed ?? {}).length)}`,
    (droppedIds.length || duplicateIds.length) && `Skipped from file · Invalid ${droppedIds.length} · Duplicates ${duplicateIds.length}`,
    notes && `Replace all notes (${current.noteCount} → ${Object.keys(notes).length}).`,
    shortlist && `Replace wishlist (${current.wishlistCount} → ${shortlist.length}).`,
    (notes || shortlist || admission !== current.admissionTarget) && 'Undo cannot restore notes, wishlist or admission changes.',
  ].filter(Boolean).join('\n');

  return {
    title: 'Import this plan file?',
    message,
    preview: <ImportDetails report={report} removed={removed} />,
    confirmLabel: 'Import plan',
    variant: 'confirm',
    onConfirm: () => apply(imported, report),
  };
}
