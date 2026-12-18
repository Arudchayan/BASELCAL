import type { ImportReportData } from './ImportReportModal';
import { DEFAULT_START_TERM, semesterPeriod, semestersFor, type StartTerm } from './semesterCalendar';
import { loadStartTerm } from './planStorage';
import { findPrerequisiteHints } from './prerequisites';
import { movePlannedCourse } from './planSwap';
import { useState, useEffect, useMemo, useRef } from 'react';
import type { DropResult } from '@hello-pangea/dnd';
import type { ToastData } from './Toast';
import { COURSES } from './courses';
import { loadSavedTimetable, type SavedTimetable } from './timetableChange';
import { evaluatePack, withAdmissionTarget } from './degrees/ruleEngine';
import { getPackRules } from './degrees/registry';
import type { ProgrammeId } from './degrees/types';
import {
  clampAdmission,
  isOwnerSession,
  readAdmissionTarget,
  writeAdmissionTarget,
  writeUnlockedConfig,
  type StudentConfig,
} from './studentConfig';
import { parseOffering } from './offering';
import { findConflicts } from './conflicts';
import {
  ensurePlanMigrated,
  loadPlanForProgrammeDetailed,
  savePlanForProgramme,
  notesStorageKey,
  shortlistStorageKey,
  loadJson,
  isNotesRecord,
  isStringArray,
  saveJson,
  exportPlanPayload,
  loadCompletion,
  type CompletedCourses,
  importPlanPayload,
  buildPresetPlan,
  buildPlanFromStudentConfig,
  allPlannedCourses,
  courseById,
  PLAN_DISCLAIMER,
  clearOwnerBrowserData,
} from './planStorage';
import { COVERAGE_POLICY, isDisputedModule } from './coveragePolicy';
import { readSharedPlanDetailedFromHash, clearShareHash } from './share';
import { useMotionPrefs } from './useMotionPrefs';
import { downloadIcs } from './ics';
import { courseFullLabel } from './courseLabel';
import {
  EXAMPLE_PLAN_ADMISSION_TARGET,
  EXAMPLE_PLAN_IDS,
  EXAMPLE_PLAN_NAME,
  SEMESTER_IDS,
  withCourseAllocation,
  type Course,
  type CourseModule,
  type PlanState,
  type SemesterId,
} from './types';
import { useProgramme } from './programmeContext';
import { usePlan } from './usePlan';
import { useTheme } from './useTheme';
import { useCatalogFilters } from './useCatalogFilters';
import { usePersonalNotesAndShortlist } from './usePersonalNotesAndShortlist';
import { usePlannerStorage } from './usePlannerStorage';
import type { ConfirmRequest } from './ConfirmDialog';

ensurePlanMigrated();
/**
 * Shared-plan link detected at boot: read once, without side effects. The load
 * confirmation is a custom dialog (confirmRequest state) instead of
 * window.confirm. Confirming applies the plan below; dismissing keeps the URL
 * hash so a reload asks again (same semantics as the old confirm-cancel path).
 */
const pendingSharedBoot: {
  plan: PlanState;
  admissionTarget?: number;
  completed?: CompletedCourses;
  programmeId?: ProgrammeId;
  startTerm?: StartTerm;
  skipped: string[];
} | null = (() => {
  const shared = readSharedPlanDetailedFromHash();
  if (!shared) return null;
  const skipped: string[] = [];
  if (shared.droppedIds.length > 0) {
    skipped.push(
      `${shared.droppedIds.length} unknown reference(s) will be skipped: ${shared.droppedIds.slice(0, 6).join(', ')}${shared.droppedIds.length > 6 ? '…' : ''}`,
    );
  }
  if (shared.duplicateIds.length > 0) {
    skipped.push(`${shared.duplicateIds.length} duplicate placement(s) will be skipped.`);
  }
  return { plan: shared.plan, admissionTarget: shared.admissionTarget, programmeId: shared.programmeId, completed: shared.completed, startTerm: shared.startTerm, skipped };
})();

const daysSince = (iso: string): number | null => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return Number.isNaN(days) ? null : days;
};

export function usePlannerController() {
  const { programmeId, setProgrammeId, manifest, enabledProgrammes } = useProgramme();
  const motionPrefs = useMotionPrefs();
  const { storageOk, reportStorage } = usePlannerStorage();
  const { theme, setTheme } = useTheme(reportStorage);
  const {
    initialBoot, plan, completed, undoStack, startTerm, semesters, contactWeeks,
    setContactWeeks, historyRef, programmeRef, setHistory, applyStartTerm, updatePlan,
    setCourseCompleted, undo,
  } = usePlan(programmeId, reportStorage);
  const {
    personalNotes, setPersonalNotes, shortlist, setShortlist, toggleShortlist, updateNote,
  } = usePersonalNotesAndShortlist(programmeId, reportStorage);
  const {
    search, setSearch, moduleFilter, setModuleFilter, priorityFilter, setPriorityFilter,
    semesterFilter, setSemesterFilter, showShortlistOnly, setShowShortlistOnly,
    plannedCourseIds, plannedProjectGroups, catalogCourses, hasActiveFilters, clearCatalogFilters,
  } = useCatalogFilters(plan, shortlist, startTerm);
  const [viewMode, setViewMode] = useState<'board' | 'timetable'>('board');
  const [activeSem, setActiveSem] = useState<SemesterId>('s1');

  const [showExplorer, setShowExplorer] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showUnicalImport, setShowUnicalImport] = useState(false);
  const [importReport, setImportReport] =
    useState<ImportReportData | null>(null);
  const [activeCourseDetails, setActiveCourseDetails] = useState<Course | null>(null);
  const [savedTimetableState, setSavedTimetableState] = useState<{ programmeId: ProgrammeId; saved: SavedTimetable | null }>();
  const savedTimetable = savedTimetableState?.programmeId === programmeId
    ? savedTimetableState.saved : loadSavedTimetable(programmeId);
  const setSavedTimetable = (saved: SavedTimetable) => setSavedTimetableState({ programmeId, saved });
  const plannedDetailSemester = activeCourseDetails
    ? SEMESTER_IDS.find(sem => plan[sem].some(({ id }) => id === activeCourseDetails.id))
    : undefined;
  const prerequisiteHints = useMemo(() => findPrerequisiteHints(plan), [plan]);
  const [dismissedPrerequisites, setDismissedPrerequisites] = useState<Record<string, true>>({});
  const hintKey = (id: string) => `${programmeId}:${id}`;
  const visibleHints = (id: string) => dismissedPrerequisites[hintKey(id)] ? undefined : prerequisiteHints.get(id);
  const dismissHints = (id: string) => setDismissedPrerequisites(current => ({ ...current, [hintKey(id)]: true }));

  const [startupDrops] = useState<string[]>(() => initialBoot.droppedIds);
  const [startupDupes] = useState<string[]>(() => initialBoot.duplicateIds);
  const [sharedLoaded, setSharedLoaded] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastTimer = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Touch-first board (mobile): catalog starts collapsed so the plan is visible
  // first; semesters start open only when they already hold courses.
  const [catalogOpen, setCatalogOpen] = useState<boolean>(
    () => typeof window === 'undefined' || window.innerWidth > 720,
  );
  const [openSemesters, setOpenSemesters] = useState<Record<SemesterId, boolean>>(() => {
    const narrow = typeof window !== 'undefined' && window.innerWidth <= 720;
    const initial = initialBoot.plan;
    const next = {} as Record<SemesterId, boolean>;
    for (const id of SEMESTER_IDS) next[id] = !narrow || (initial[id]?.length ?? 0) > 0;
    return next;
  });

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [compareNotice, setCompareNotice] = useState('');
  const wishlistCourses = shortlist.map(courseById).filter((course): course is Course => Boolean(course));
  const compareCourses = wishlistCourses.filter(({ id }) => compareIds.includes(id));

  const [showLogin, setShowLogin] = useState(false);
  const [ownerSession, setOwnerSession] = useState(() => isOwnerSession());
  const [admissionTarget, setAdmissionTarget] = useState(() => readAdmissionTarget());
  const packRules = useMemo(() => getPackRules(programmeId), [programmeId]);
  const degreeRules = useMemo(
    () => withAdmissionTarget(packRules, admissionTarget),
    [packRules, admissionTarget],
  );
  const enabledProgrammeIds = useMemo(
    () => new Set(enabledProgrammes.map((programme) => programme.id)),
    [enabledProgrammes],
  );

  const applySharedPlan = () => {
    if (!pendingSharedBoot) return;
    if (typeof pendingSharedBoot.admissionTarget === 'number') {
      const next = clampAdmission(pendingSharedBoot.admissionTarget);
      setAdmissionTarget(next);
      writeAdmissionTarget(next);
    }
    const sharedPlan = pendingSharedBoot.plan;
    replaceImportedPlan(sharedPlan, pendingSharedBoot.completed, pendingSharedBoot.programmeId, pendingSharedBoot.startTerm);
    openSemestersWithCourses(sharedPlan);
    setSharedLoaded(true);
    clearShareHash();
  };

  const openSemestersWithCourses = (nextPlan: PlanState) => {
    setOpenSemesters((prev) => {
      const next = { ...prev };
      for (const id of SEMESTER_IDS) {
        if ((nextPlan[id]?.length ?? 0) > 0) next[id] = true;
      }
      return next;
    });
  };

  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(() => {
    if (!pendingSharedBoot) return null;
    const skippedNote = pendingSharedBoot.skipped.length > 0
      ? `\n\n${pendingSharedBoot.skipped.join('\n')}`
      : '';
    return {
      title: 'Load the shared plan from this link?',
      message: 'It replaces the plan saved in this browser.' + skippedNote,
      confirmLabel: 'Load shared plan',
      cancelLabel: 'Keep my plan',
      variant: 'confirm',
      onConfirm: applySharedPlan,
    };
  });


  const showToast = (message: string, action?: ToastData['action']) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ message, action });
    toastTimer.current = window.setTimeout(() => setToast(null), action ? 6000 : 2400);
  };

  const changeProgramme = (nextProgrammeId: ProgrammeId) => {
    if (nextProgrammeId === programmeRef.current || !enabledProgrammeIds.has(nextProgrammeId)) return;

    reportStorage('plan', savePlanForProgramme(programmeId, historyRef.current.current.plan));
    reportStorage('notes', saveJson(notesStorageKey(programmeId), personalNotes));
    reportStorage('shortlist', saveJson(shortlistStorageKey(programmeId), shortlist));

    programmeRef.current = nextProgrammeId;
    setProgrammeId(nextProgrammeId);
    applyStartTerm(loadStartTerm(nextProgrammeId), nextProgrammeId, false);
    const nextBoot = loadPlanForProgrammeDetailed(nextProgrammeId);
    setHistory({ current: { plan: nextBoot.plan, completed: loadCompletion(nextProgrammeId, nextBoot.plan) }, undo: [] });
    setPersonalNotes(loadJson(notesStorageKey(nextProgrammeId), {}, isNotesRecord));
    setShortlist(loadJson(shortlistStorageKey(nextProgrammeId), [], isStringArray));
    setCompareIds([]);
    setCompareNotice('');
    setShowCompare(false);
  };

  const replaceImportedPlan = (next: PlanState, marks?: CompletedCourses, target?: ProgrammeId, term = DEFAULT_START_TERM) => {
    const switchProgramme = Boolean(target && target !== programmeRef.current);
    if (switchProgramme && target) changeProgramme(target);
    updatePlan(() => next, marks ?? {}, switchProgramme, term);
  };

  const preferredSemesterFor = (course: Course): SemesterId => {
    const meta = parseOffering(course.when);
    if (meta.season === 'spring' || course.id.endsWith('-2')) return semesters.find(s => s.season === 'spring')!.id;
    if (meta.season === 'fall') return semesters.find(s => s.season === 'fall')!.id;
    if (course.module === 'Thesis' && course.title.toLowerCase().includes('thesis') && !course.title.toLowerCase().includes('prep')) {
      return 's4';
    }
    return 's1';
  };

  const semShortLabel = (sem: SemesterId): string =>
    semesters.find((s) => s.id === sem)?.title.split('·')[0].trim() ?? sem;

  const duplicateReason = (course: Course): 'duplicate' | 'variant' | null => {
    if (plannedCourseIds.has(course.id)) return 'duplicate';
    if (course.projectVariantGroup && plannedProjectGroups.has(course.projectVariantGroup)) return 'variant';
    return null;
  };

  const duplicateToast = (course: Course, reason: 'duplicate' | 'variant'): string =>
    reason === 'duplicate'
      ? `Already in plan: ${courseFullLabel(course)}`
      : `Variant already planned: ${courseFullLabel(course)} — pick one 6/12 CP variant`;

  const quickAddCourse = (course: Course) => {
    const reason = duplicateReason(course);
    if (reason) {
      showToast(duplicateToast(course, reason));
      return;
    }
    const sem = semesterFilter || preferredSemesterFor(course);
    updatePlan((prev) => ({
      ...prev,
      [sem]: [...prev[sem], course],
    }));
    showToast(`Added ${courseFullLabel(course)} → ${semShortLabel(sem)}`, { label: 'Undo', onClick: undo });
  };

  const addToPlanSemester = (course: Course, sem: SemesterId) => {
    const reason = duplicateReason(course);
    if (reason) {
      showToast(duplicateToast(course, reason));
      return;
    }
    updatePlan((prev) => ({
      ...prev,
      [sem]: [...prev[sem], course],
    }));
    showToast(`Added ${courseFullLabel(course)} → ${semShortLabel(sem)}`, { label: 'Undo', onClick: undo });
  };

  const allocateCourse = (sem: SemesterId, index: number, module: CourseModule) => {
    updatePlan((prev) => ({
      ...prev,
      [sem]: prev[sem].map((course, i) => i === index ? withCourseAllocation(course, module) : course),
    }));
  };

  const onDragEnd = (result: DropResult) => {
    const { source, destination, draggableId } = result;
    if (!destination) return;

    if (source.droppableId === destination.droppableId) {
      if (source.droppableId === 'catalog') return;
      const sem = source.droppableId as SemesterId;
      updatePlan((prev) => {
        const newSemItems = Array.from(prev[sem]);
        const [reorderedItem] = newSemItems.splice(source.index, 1);
        newSemItems.splice(destination.index, 0, reorderedItem);
        return { ...prev, [sem]: newSemItems };
      });
      return;
    }

    if (source.droppableId === 'catalog') {
      const courseId = draggableId;
      const course = COURSES.find((c) => c.id === courseId) as Course | undefined;
      if (!course) return;
      const reason = duplicateReason(course);
      if (reason) {
        showToast(duplicateToast(course, reason));
        return;
      }
      const destSem = destination.droppableId as SemesterId;
      updatePlan((prev) => {
        const newDestItems = Array.from(prev[destSem]);
        newDestItems.splice(destination.index, 0, course);
        return { ...prev, [destSem]: newDestItems };
      });
      return;
    }

    if (destination.droppableId === 'catalog') {
      const sourceSem = source.droppableId as SemesterId;
      const removedCourse = plan[sourceSem]?.[source.index];
      updatePlan((prev) => {
        const newSourceItems = Array.from(prev[sourceSem]);
        newSourceItems.splice(source.index, 1);
        return { ...prev, [sourceSem]: newSourceItems };
      });
      if (removedCourse) showToast(`Removed ${courseFullLabel(removedCourse)}`, { label: 'Undo', onClick: undo });
      return;
    }

    const sourceSem = source.droppableId as SemesterId;
    const destSem = destination.droppableId as SemesterId;
    const movedCourse = plan[sourceSem]?.[source.index];
    if (movedCourse && plan[destSem]?.some((c) => c.id === movedCourse.id)) {
      showToast(`Already in plan: ${courseFullLabel(movedCourse)}`);
      return;
    }
    updatePlan(prev => movePlannedCourse(prev, sourceSem, source.index, destSem, destination.index));
    if (movedCourse && sourceSem !== destSem) {
      showToast(`Moved ${courseFullLabel(movedCourse)} → ${semShortLabel(destSem)}`, { label: 'Undo', onClick: undo });
    }
  };

  const removeCourse = (semId: SemesterId, index: number) => {
    const removed = plan[semId]?.[index];
    updatePlan((prev) => {
      const newItems = Array.from(prev[semId]);
      newItems.splice(index, 1);
      return { ...prev, [semId]: newItems };
    });
    if (removed) showToast(`Removed ${courseFullLabel(removed)}`, { label: 'Undo', onClick: undo });
  };

  const moveCourseToSemester = (sourceSem: SemesterId, index: number, destSem: SemesterId) => {
    if (sourceSem === destSem) return;
    const movedCourse = plan[sourceSem]?.[index];
    if (!movedCourse) return;
    if (plan[destSem]?.some((c) => c.id === movedCourse.id)) {
      showToast(`Already in plan: ${courseFullLabel(movedCourse)}`);
      return;
    }
    updatePlan(prev => movePlannedCourse(prev, sourceSem, index, destSem));
    showToast(`Moved ${courseFullLabel(movedCourse)} → ${semShortLabel(destSem)}`, { label: 'Undo', onClick: undo });
  };

  const loadPreset = () => {
    const admissionLine = EXAMPLE_PLAN_ADMISSION_TARGET > 0
      ? `• It also demonstrates a typical ${EXAMPLE_PLAN_ADMISSION_TARGET} CP admission (Auflagen) package\n` +
        `• Loading it sets your admission target to ${EXAMPLE_PLAN_ADMISSION_TARGET} CP — change that later to match your letter\n`
      : '• Master’s courses only — no admission (Auflagen) package. Set your own target from your letter.\n';
    setConfirmRequest({
      title: `Load ${EXAMPLE_PLAN_NAME}?`,
      message:
        'This replaces your current board.\n\n' +
        'This is a sample outline, not an official University of Basel recommendation.\n' +
        `• It is built to meet the official ${manifest.totalCp} CP MSc rules\n` +
        admissionLine +
        '• Spring 2027 and later offerings are provisional and need a live VV check',
      confirmLabel: 'Load example outline',
      variant: 'confirm',
      onConfirm: () => {
        setAdmissionTarget(EXAMPLE_PLAN_ADMISSION_TARGET);
        writeAdmissionTarget(EXAMPLE_PLAN_ADMISSION_TARGET);
        const preset = buildPresetPlan(EXAMPLE_PLAN_IDS);
        updatePlan(() => preset, {});
        openSemestersWithCourses(preset);
      },
    });
  };

  const applyOwnerConfig = (raw: unknown) => {
    const overlay = raw && typeof raw === 'object' ? raw as StudentConfig : {};
    writeUnlockedConfig(overlay);
    setOwnerSession(true);
    if (typeof overlay.admissionTarget === 'number') {
      const next = clampAdmission(overlay.admissionTarget);
      setAdmissionTarget(next);
      writeAdmissionTarget(next);
    }
    const next = buildPlanFromStudentConfig(overlay);
    updatePlan(() => next.plan, undefined, true);
    setShowLogin(false);
    showToast(overlay.seedPlan ? 'Owner overlay unlocked' : 'Signed in');
  };

  const logoutOwner = () => {
    clearOwnerBrowserData();
    window.location.reload();
  };

  const handleExport = (includeCompletion: boolean) => {
    const payload = exportPlanPayload(plan, programmeId, admissionTarget, includeCompletion ? completed : undefined, startTerm);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `baselcal-${programmeId}-plan-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Plan JSON downloaded — v1 blob (no notes, accounts, or server copy)');
  };

  const openShare = () => {
    if (allPlannedCourses(plan).length === 0) {
      showToast('Nothing to share — add courses or load the example outline');
      return;
    }
    setShowShare(true);
  };

  const handleUnicalImport = (result: import('./UnicalImportModal').UnicalImportResult) => {
    setConfirmRequest({
      title: `Replace Sem 1 with ${result.courses.length} UniCal course(s)?`,
      message: 'Sem 2–4 stay unchanged.',
      confirmLabel: 'Replace Sem 1',
      variant: 'confirm',
      onConfirm: () => {
        updatePlan((prev) => ({ ...prev, s1: result.courses }));
        setOpenSemesters((prev) => ({ ...prev, s1: true }));
        setShowUnicalImport(false);
        setActiveSem('s1');
        setViewMode('timetable');
        const bits = [`Sem 1 filled with ${result.courses.length} UniCal course(s)`];
        if (result.unknownIds.length) bits.push(`${result.unknownIds.length} unknown id(s)`);
        if (result.ambiguousIds.length) bits.push(`${result.ambiguousIds.length} ambiguous`);
        const catalogOnly = result.courses.length - result.enrichedCount;
        if (result.enrichedCount === 0) bits.push('date ranges from catalog');
        else if (catalogOnly > 0) bits.push(`${catalogOnly} with catalog times`);
        showToast(bits.join(' · '));
      },
    });
  };

  const handleShareJsonFallback = (includeCompletion: boolean) => {
    handleExport(includeCompletion);
    setShowShare(false);
  };

  const handleIcs = () => {
    const hasSlots = SEMESTER_IDS.some((sem) =>
      plan[sem].some((course) => (course.schedule?.length ?? 0) > 0),
    );
    if (!hasSlots) {
      showToast('No weekly slots to export — add scheduled courses or load the example outline');
      return;
    }
    downloadIcs(plan, PLAN_DISCLAIMER, programmeId, { startTerm });
    showToast(semesters.some(s => s.provisional) ? 'Calendar downloaded — unpublished terms omitted' : 'Calendar file downloaded — weekly slots included');
  };

  const handleExportSemester = () => {
    if (semesterPeriod(activeSem, startTerm).provisional) return;
    const hasSlots = plan[activeSem].some((course) => (course.schedule?.length ?? 0) > 0);
    if (!hasSlots) {
      showToast('No weekly slots to export — add scheduled courses or load the example outline');
      return;
    }
    downloadIcs(plan, PLAN_DISCLAIMER, programmeId, { sems: [activeSem], startTerm });
    showToast(`Semester calendar downloaded — ${semShortLabel(activeSem)} weekly slots included`);
  };

  const handleExportCourse = (courseId: string) => {
    if (semesterPeriod(activeSem, startTerm).provisional) return;
    const course = plan[activeSem].find((c) => c.id === courseId);
    if (!course || !(course.schedule?.length ?? 0)) {
      showToast('No weekly slots to export for this course');
      return;
    }
    downloadIcs(plan, PLAN_DISCLAIMER, programmeId, { sems: [activeSem], courseIds: [courseId], startTerm });
    showToast(`Calendar downloaded — ${courseFullLabel(course)}`);
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const imported = importPlanPayload(data);
      if (!imported) {
        setConfirmRequest({
          title: 'Import plan',
          message: 'Unrecognized plan file format.',
          confirmLabel: 'OK',
          variant: 'alert',
          onConfirm: () => undefined,
        });
        return;
      }
      setConfirmRequest({
        title: 'Import this plan file?',
        message: 'It replaces your current board.',
        confirmLabel: 'Import plan',
        variant: 'confirm',
        onConfirm: () => {
          const nextAdmission =
            typeof imported.admissionTarget === 'number'
              ? clampAdmission(imported.admissionTarget)
              : admissionTarget;
          if (nextAdmission !== admissionTarget) {
            setAdmissionTarget(nextAdmission);
            reportStorage('admission', writeAdmissionTarget(nextAdmission));
          }
          replaceImportedPlan(imported.plan, imported.completed, imported.programmeId, imported.startTerm);
          openSemestersWithCourses(imported.plan);
          if (imported.notes && typeof imported.notes === 'object') setPersonalNotes(imported.notes);
          if (imported.shortlist) setShortlist(imported.shortlist);
          const courses = allPlannedCourses(imported.plan);
          const ev = evaluatePack(courses, packRules, nextAdmission);
          const conflictCount = SEMESTER_IDS.reduce((n, sem) => n + findConflicts(imported.plan[sem], sem, undefined, false, imported.startTerm).length, 0);
          const disputedCount = courses.filter((c) => isDisputedModule(c.id)).length;
          const missingSched = courses.filter(
            (c) =>
              c.type !== 'Admission' &&
              c.module !== 'Thesis' &&
              !(c.when || '').toLowerCase().includes('learning contract') &&
              (!c.schedule || c.schedule.length === 0),
          ).length;
          const caveats: string[] = [];
          if (conflictCount > 0) caveats.push(`${conflictCount} timetable conflict(s)`);
          if (disputedCount > 0) caveats.push(`${disputedCount} disputed module(s)`);
          if (missingSched > 0) caveats.push(`${missingSched} schedule-unknown`);
          const status = ev.isComplete
            ? caveats.length
              ? `Buckets OK — but check: ${caveats.join('; ')}.`
              : 'All buckets OK and no conflict/dispute/schedule caveats flagged.'
            : ev.issues.slice(0, 3).join('; ');
          const kept = SEMESTER_IDS.map((sem) => ({
            semTitle: semestersFor(imported.startTerm).find((s) => s.id === sem)?.title ?? sem,
            courses: imported.plan[sem],
          })).filter((section) => section.courses.length > 0);
          setImportReport({
            kept,
            droppedIds: imported.droppedIds,
            duplicateIds: imported.duplicateIds,
            summary: `MSc ${ev.stats.mscTotal}/${ev.rules.mscTotal.target}, grand ${ev.stats.grandTotal}/${ev.rules.grandTotal.target}.`,
            status,
            caveats,
          });
        },
      });
    } catch {
      setConfirmRequest({
        title: 'Import plan',
        message: 'Failed to import plan JSON.',
        confirmLabel: 'OK',
        variant: 'alert',
        onConfirm: () => undefined,
      });
    }
  };

  const verifiedDays = daysSince(COVERAGE_POLICY.lastVerified.date);
  // Reactive narrow-viewport flag, live-synced with CSS `@media (max-width: 720px)`.
  // On narrow screens the plan column renders first and catalog/semesters become
  // collapsible; on desktop every disclosure is forced open. Reactive (not a
  // per-render snapshot) so widening past 720px re-opens them instead of leaving
  // them collapsed under desktop-inert CSS.
  const [narrowViewport, setNarrowViewport] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 720,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 720px)');
    const syncFromMq = (event: MediaQueryListEvent) => setNarrowViewport(event.matches);
    const syncFromResize = () => setNarrowViewport(window.innerWidth <= 720);
    setNarrowViewport(mq.matches);
    mq.addEventListener('change', syncFromMq);
    window.addEventListener('resize', syncFromResize);
    return () => {
      mq.removeEventListener('change', syncFromMq);
      window.removeEventListener('resize', syncFromResize);
    };
  }, []);

  return {
    startTerm, startupDrops, startupDupes, storageOk, sharedLoaded, viewMode, motionPrefs, onDragEnd,
    plan, activeSem, setActiveSem, handleExportSemester, handleExportCourse, setShowUnicalImport,
    setActiveCourseDetails, shortlist, updatePlan, showToast, undo, admissionTarget, degreeRules,
    savedTimetable, programmeId, setSavedTimetable, showCompare, compareCourses, setShowCompare,
    semesterFilter, addToPlanSemester, duplicateReason, activeCourseDetails, plannedDetailSemester,
    visibleHints, dismissHints, completed, plannedCourseIds, setCourseCompleted, showLogin, setShowLogin,
    applyOwnerConfig, showExplorer, toggleShortlist, setShowExplorer, plannedProjectGroups, showShare,
    setShowShare, handleShareJsonFallback, importReport, setImportReport, showUnicalImport,
    handleUnicalImport, confirmRequest, setConfirmRequest, toast, setToast, manifest, enabledProgrammeIds,
    changeProgramme, setViewMode, loadPreset, ownerSession, logoutOwner, undoStack, handleExport,
    fileInputRef, handleImportFile, openShare, handleIcs, theme, setTheme, applyStartTerm,
    setAdmissionTarget, reportStorage, verifiedDays, semesters, contactWeeks, setContactWeeks,
    narrowViewport, openSemesters, setOpenSemesters, removeCourse, personalNotes, updateNote,
    allocateCourse, moveCourseToSemester, catalogOpen, setCatalogOpen, catalogCourses, search, setSearch,
    moduleFilter, setModuleFilter, priorityFilter, setPriorityFilter, setSemesterFilter,
    showShortlistOnly, setShowShortlistOnly, wishlistCourses, compareIds, setCompareNotice, setCompareIds,
    compareNotice, quickAddCourse, semShortLabel, preferredSemesterFor, hasActiveFilters,
    clearCatalogFilters,
  };
}

export type PlannerController = ReturnType<typeof usePlannerController>;
