import { semestersFor, type StartTerm } from './semesterCalendar';
import { loadStartTerm, saveStartTerm } from './planStorage';
import { useCallback, useState, useEffect, useRef } from 'react';
import type { ProgrammeId } from './degrees/types';
import {
  loadPlanForProgrammeDetailed,
  savePlanForProgramme,
  saveJson,
  completionStorageKey,
  loadCompletion,
  plannedCompletion,
  readCompletion,
  withCompletionLock,
  type CompletedCourses,
  allPlannedCourses,
} from './planStorage';
import { defaultTimetableWeek } from './ics';
import { type PlanState, type SemesterId } from './types';
import type { Dispatch,RefObject,SetStateAction } from 'react';
import type { ReportStorage } from './usePlannerStorage';

type PlanSnapshot = { plan: PlanState; completed: CompletedCourses };
type PlanUndo = { plan: PlanState; marks: Record<string, boolean>; startTerm?: StartTerm };
type PlanHistory = { current: PlanSnapshot; undo: PlanUndo[] };

export interface PlanController {
  initialBoot: ReturnType<typeof loadPlanForProgrammeDetailed>;
  plan: PlanState;
  completed: CompletedCourses;
  undoStack: PlanUndo[];
  startTerm: StartTerm;
  semesters: ReturnType<typeof semestersFor>;
  contactWeeks: Record<SemesterId, Date>;
  setContactWeeks: Dispatch<SetStateAction<Record<SemesterId, Date>>>;
  historyRef: RefObject<PlanHistory>;
  programmeRef: RefObject<ProgrammeId>;
  setHistory(next: PlanHistory): void;
  applyStartTerm(term: StartTerm, target?: ProgrammeId, persist?: boolean): void;
  updatePlan(updater: (prev: PlanState) => PlanState, importedMarks?: CompletedCourses, resetUndo?: boolean, importedTerm?: StartTerm): void;
  setCourseCompleted(id: string, complete: boolean): void;
  undo(): void;
}

export function usePlan(programmeId: ProgrammeId, reportStorage: ReportStorage): PlanController {
  const [startTerm, setStartTerm] = useState(() => loadStartTerm(programmeId));
  const startTermRef = useRef(startTerm);
  const semesters = semestersFor(startTerm);
  const [initialBoot] = useState(() => loadPlanForProgrammeDetailed(programmeId));
  const [contactWeeks, setContactWeeks] = useState(() =>
    Object.fromEntries(semesters.map(({ id }) => [id, defaultTimetableWeek(id, undefined, startTerm)])) as Record<SemesterId, Date>,
  );
  const [planHistory, setPlanHistory] = useState<PlanHistory>(() => ({
    current: { plan: initialBoot.plan, completed: loadCompletion(programmeId, initialBoot.plan) },
    undo: [],
  }));
  const historyRef = useRef(planHistory);
  const programmeRef = useRef(programmeId);
  const setHistory = useCallback((next: PlanHistory) => {
    historyRef.current = next;
    setPlanHistory(next);
  }, []);
  const { current: { plan, completed }, undo: undoStack } = planHistory;
  const applyStartTerm = useCallback((term: StartTerm, target = programmeRef.current, persist = true) => {
    startTermRef.current = term;
    setStartTerm(term);
    setContactWeeks(Object.fromEntries(semestersFor(term).map(({ id }) =>
      [id, defaultTimetableWeek(id, undefined, term)])) as Record<SemesterId, Date>);
    if (persist) reportStorage('startTerm', saveStartTerm(target, term));
  }, [reportStorage]);
  useEffect(() => {
    reportStorage('plan', savePlanForProgramme(programmeId, plan));
  }, [plan, programmeId, startTerm, reportStorage]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== completionStorageKey(programmeId) && event.key !== null)) return;
      if (programmeId !== programmeRef.current) return;
      const history = historyRef.current;
      const current = history.current;
      setHistory({ ...history, current: { ...current, completed: loadCompletion(programmeId, current.plan) } });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [programmeId, setHistory]);
  // Completion mutations are intent patches, never stale whole-tab snapshots.
  const editPlan = useCallback((edit: (history: PlanHistory, marks: CompletedCourses) => {
    plan: PlanState; patch: Record<string, boolean>; undo: PlanUndo[]; startTerm?: StartTerm;
  } | undefined) => {
    const target = programmeRef.current;
    withCompletionLock(target, () => {
      if (target !== programmeRef.current) return;
      const history = historyRef.current;
      const stored = readCompletion(target);
      const marks = { ...(stored ?? history.current.completed) };
      const next = edit(history, marks);
      if (!next) return;
      let changed = false;
      for (const [id, checked] of Object.entries(next.patch)) {
        if (Boolean(marks[id]) === checked) continue;
        changed = true;
        if (checked) marks[id] = true;
        else delete marks[id];
      }
      if (changed) reportStorage('completed', saveJson(completionStorageKey(target), marks));
      if (next.startTerm !== undefined) applyStartTerm(next.startTerm, target);
      setHistory({ current: { plan: next.plan, completed: plannedCompletion(marks, next.plan) }, undo: next.undo });
    });
  }, [applyStartTerm, reportStorage, setHistory]);

  const updatePlan = (updater: (prev: PlanState) => PlanState, importedMarks?: CompletedCourses, resetUndo = false, importedTerm?: StartTerm) => {
    editPlan(({ current, undo }, marks) => {
      const next = updater(current.plan);
      if (next === current.plan && !importedMarks) return;
      const plannedIds = new Set(allPlannedCourses(next).map(({ id }) => id));
      const patch: Record<string, boolean> = {};
      const inverse: Record<string, boolean> = {};
      for (const { id } of allPlannedCourses(current.plan)) {
        if (!plannedIds.has(id) && marks[id]) {
          patch[id] = false;
          inverse[id] = true;
        }
      }
      if (importedMarks) {
        const wanted = plannedCompletion(importedMarks, next);
        for (const id of plannedIds) {
          if (Boolean(wanted[id]) === Boolean(marks[id])) continue;
          patch[id] = Boolean(wanted[id]);
          inverse[id] = Boolean(marks[id]);
        }
      }
      const previousTerm = startTermRef.current;
      const termChanged = importedTerm !== undefined && importedTerm !== previousTerm;
      const previous: PlanUndo = {
        plan: current.plan, marks: inverse, ...(termChanged ? { startTerm: previousTerm } : {}),
      };
      return { plan: next, patch, undo: resetUndo ? [] : [...undo.slice(-19), previous],
        startTerm: termChanged ? importedTerm : undefined };
    });
  };

  const setCourseCompleted = (id: string, complete: boolean) => {
    editPlan(({ current, undo }, marks) => {
      if (!allPlannedCourses(current.plan).some((course) => course.id === id)) return;
      const checked = Boolean(marks[id]);
      const nextUndo = checked === complete ? undo : [...undo.slice(-19), { plan: current.plan, marks: { [id]: checked } }];
      return { plan: current.plan, patch: { [id]: complete }, undo: nextUndo };
    });
  };

  const undo = useCallback(() => {
    editPlan(({ undo }) => {
      const last = undo.at(-1);
      return last ? { plan: last.plan, patch: last.marks, undo: undo.slice(0, -1), startTerm: last.startTerm } : undefined;
    });
  }, [editPlan]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      if (e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' || target.isContentEditable)) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo]);

  return {
    initialBoot, plan, completed, undoStack, startTerm, semesters,
    contactWeeks, setContactWeeks, historyRef, programmeRef, setHistory,
    applyStartTerm, updatePlan, setCourseCompleted, undo,
  };
}
