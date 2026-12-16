import { OptionalPanel } from './OptionalPanel';
import { DEFAULT_START_TERM, START_TERMS, isStartTerm, semesterPeriod, semestersFor, startTermLabel, SEMESTER_DATE_SOURCE, type StartTerm } from './semesterCalendar';
import { StartTermContext } from './startTermContext';
import { loadStartTerm, saveStartTerm } from './planStorage';
import { findPrerequisiteHints } from './prerequisites';
import { movePlannedCourse, previewSwap } from './planSwap';
import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { DragDropContext, Droppable, type DropResult } from '@hello-pangea/dnd';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Search,
  Star,
} from 'lucide-react';
import { TopNav } from './TopNav';
import { Toast, type ToastData } from './Toast';
import { COURSES } from './courses';
import { CourseCard } from './CourseCard';
import { CourseDetailsModal } from './CourseDetailsModal';
import './course-compare.css';
import { TimetableChanges } from './TimetableChanges';
import { registrationNoteFor } from './registrationNotes';
import { loadSavedTimetable, type SavedTimetable } from './timetableChange';
import { ProgressPanel } from './ProgressPanel';
import { QuickTips } from './QuickTips';
import { evaluatePack, withAdmissionTarget } from './degrees/ruleEngine';
import { getPackRules, listProgrammes } from './degrees/registry';
import type { ProgrammeId } from './degrees/types';
import {
  ADMISSION_TARGET_MAX,
  clampAdmission,
  isOwnerSession,
  readAdmissionTarget,
  writeAdmissionTarget,
  writeUnlockedConfig,
  type StudentConfig,
} from './studentConfig';
import { LoginModal } from './LoginModal';
import { matchesSemesterFilter, parseOffering } from './offering';
import { findConflicts, formatConflictWindow } from './conflicts';
import { courseSearchText, normalizeSearch } from './search';
import {
  STORAGE_KEYS,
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
  completionStorageKey,
  loadCompletion,
  plannedCompletion,
  readCompletion,
  withCompletionLock,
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
import { useFocusTrap } from './useFocusTrap';
import { defaultTimetableWeek, downloadIcs } from './ics';
import { weeklyContactHours } from './contactHours';
import { ContactHours } from './WeeklyContactSummary';
import { courseFullLabel } from './courseLabel';
import {
  EXAMPLE_PLAN_ADMISSION_TARGET,
  EXAMPLE_PLAN_IDS,
  EXAMPLE_PLAN_NAME,
  SEMESTER_IDS,
  SEM_LOAD_MAX,
  eligibleModulesFor,
  withCourseAllocation,
  type Course,
  type CourseModule,
  type PlanState,
  type SemesterId,
} from './types';
import { useProgramme } from './programmeContext';
import './index.css';

const CATALOGUE_SEARCH_TEXT = new Map(COURSES.map(course => [course.id, courseSearchText(course)]));

const OfflineStatus = lazy(() => import('./OfflineStatus'));
const CourseExplorer = lazy(() =>
  import('./CourseExplorer').then((m) => ({ default: m.CourseExplorer })),
);
const CourseCompare = lazy(() => import('./CourseCompare').then((m) => ({ default: m.CourseCompare })));
const Timetable = lazy(() => import('./Timetable').then((m) => ({ default: m.Timetable })));
const ShareModal = lazy(() => import('./ShareModal'));
const ImportReportModal = lazy(() => import('./ImportReportModal').then((m) => ({ default: m.ImportReportModal })));
const UnicalImportModal = lazy(() =>
  import('./UnicalImportModal').then((m) => ({ default: m.UnicalImportModal })),
);

ensurePlanMigrated();
const PROGRAMMES = listProgrammes();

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

type ConfirmRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant: 'confirm' | 'alert';
  onConfirm: () => void;
};

/**
 * Minimal confirm/alert dialog reusing the ShareModal chrome
 * (modal-backdrop + glass-panel share-card) with focus trap + Escape.
 */
function ConfirmDialog({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useFocusTrap(dialogRef, { onEscape: onClose, initialFocusRef: confirmRef });
  const confirm = () => {
    request.onConfirm();
    onClose();
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="glass-panel share-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h2 id="confirm-dialog-title" style={{ margin: 0, fontSize: 18 }}>
            {request.title}
          </h2>
        </div>
        <p className="micro" style={{ margin: 0, whiteSpace: 'pre-line' }}>
          {request.message}
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          {request.variant === 'confirm' && (
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              {request.cancelLabel ?? 'Cancel'}
            </button>
          )}
          <button ref={confirmRef} type="button" className="btn btn--primary" onClick={confirm}>
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

const daysSince = (iso: string): number | null => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return Number.isNaN(days) ? null : days;
};

function App() {
  const { programmeId, setProgrammeId, manifest, enabledProgrammes } = useProgramme();
  const motionPrefs = useMotionPrefs();
  const [startTerm, setStartTerm] = useState(() => loadStartTerm(programmeId));
  const startTermRef = useRef(startTerm);
  const semesters = semestersFor(startTerm);
  const [initialBoot] = useState(() => loadPlanForProgrammeDetailed(programmeId));
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    loadJson<'dark' | 'light'>(STORAGE_KEYS.theme, 'light'),
  );
  const [viewMode, setViewMode] = useState<'board' | 'timetable'>('board');
  const [activeSem, setActiveSem] = useState<SemesterId>('s1');
  const [contactWeeks, setContactWeeks] = useState(() =>
    Object.fromEntries(semesters.map(({ id }) => [id, defaultTimetableWeek(id, undefined, startTerm)])) as Record<SemesterId, Date>,
  );

  const [showExplorer, setShowExplorer] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showUnicalImport, setShowUnicalImport] = useState(false);
  const [importReport, setImportReport] =
    useState<import('./ImportReportModal').ImportReportData | null>(null);
  const [activeCourseDetails, setActiveCourseDetails] = useState<Course | null>(null);
  const [savedTimetableState, setSavedTimetableState] = useState<{ programmeId: ProgrammeId; saved: SavedTimetable | null }>();
  const savedTimetable = savedTimetableState?.programmeId === programmeId
    ? savedTimetableState.saved : loadSavedTimetable(programmeId);
  const setSavedTimetable = (saved: SavedTimetable) => setSavedTimetableState({ programmeId, saved });
  type PlanSnapshot = { plan: PlanState; completed: CompletedCourses };
  type PlanUndo = { plan: PlanState; marks: Record<string, boolean>; startTerm?: StartTerm };
  type PlanHistory = { current: PlanSnapshot; undo: PlanUndo[] };
  const [planHistory, setPlanHistory] = useState<PlanHistory>(() => ({
    current: { plan: initialBoot.plan, completed: loadCompletion(programmeId, initialBoot.plan) },
    undo: [],
  }));
  const historyRef = useRef(planHistory);
  const programmeRef = useRef(programmeId);
  const setHistory = (next: PlanHistory) => {
    historyRef.current = next;
    setPlanHistory(next);
  };
  const { current: { plan, completed }, undo: undoStack } = planHistory;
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
  const [storageOk, setStorageOk] = useState(true);
  const storageFlags = useRef({ plan: true, theme: true, notes: true, shortlist: true, admission: true, completed: true, startTerm: true });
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

  const [personalNotes, setPersonalNotes] = useState<Record<string, string>>(() =>
    loadJson(notesStorageKey(programmeId), {}, isNotesRecord),
  );
  const [shortlist, setShortlist] = useState<string[]>(() =>
    loadJson(shortlistStorageKey(programmeId), [], isStringArray),
  );
  const [search, setSearch] = useState('');
  const [searchKey, setSearchKey] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState<SemesterId | ''>('');
  const [showShortlistOnly, setShowShortlistOnly] = useState(false);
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

  const reportStorage = (key: keyof typeof storageFlags.current, ok: boolean) => {
    storageFlags.current[key] = ok;
    const allOk = Object.values(storageFlags.current).every(Boolean);
    setStorageOk(allOk);
  };

  const applyStartTerm = (term: StartTerm, target = programmeRef.current, persist = true) => {
    startTermRef.current = term;
    setStartTerm(term);
    setContactWeeks(Object.fromEntries(semestersFor(term).map(({ id }) =>
      [id, defaultTimetableWeek(id, undefined, term)])) as Record<SemesterId, Date>);
    if (persist) reportStorage('startTerm', saveStartTerm(target, term));
  };

  const showToast = (message: string, action?: ToastData['action']) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ message, action });
    toastTimer.current = window.setTimeout(() => setToast(null), action ? 6000 : 2400);
  };

  useEffect(() => {
    document.body.classList.toggle('dark', theme === 'dark');
    document.body.classList.toggle('light', theme === 'light');
    reportStorage('theme', saveJson(STORAGE_KEYS.theme, theme));
  }, [theme]);

  useEffect(() => {
    reportStorage('plan', savePlanForProgramme(programmeId, plan));
  }, [plan, programmeId]);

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
  }, [programmeId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      reportStorage('notes', saveJson(notesStorageKey(programmeId), personalNotes));
    }, 300);
    return () => window.clearTimeout(t);
  }, [personalNotes, programmeId]);

  useEffect(() => {
    reportStorage('shortlist', saveJson(shortlistStorageKey(programmeId), shortlist));
  }, [shortlist, programmeId]);

  useEffect(() => {
    const t = window.setTimeout(() => setSearchKey(normalizeSearch(search)), 150);
    return () => window.clearTimeout(t);
  }, [search]);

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

  // Completion mutations are intent patches, never stale whole-tab snapshots.
  const editPlan = (edit: (history: PlanHistory, marks: CompletedCourses) => {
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
  };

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

  const replaceImportedPlan = (next: PlanState, marks?: CompletedCourses, target?: ProgrammeId, term = DEFAULT_START_TERM) => {
    const switchProgramme = Boolean(target && target !== programmeRef.current);
    if (switchProgramme && target) changeProgramme(target);
    updatePlan(() => next, marks ?? {}, switchProgramme, term);
  };

  const setCourseCompleted = (id: string, complete: boolean) => {
    editPlan(({ current, undo }, marks) => {
      if (!allPlannedCourses(current.plan).some((course) => course.id === id)) return;
      const checked = Boolean(marks[id]);
      const nextUndo = checked === complete ? undo : [...undo.slice(-19), { plan: current.plan, marks: { [id]: checked } }];
      return { plan: current.plan, patch: { [id]: complete }, undo: nextUndo };
    });
  };

  const undo = () => {
    editPlan(({ undo }) => {
      const last = undo.at(-1);
      return last ? { plan: last.plan, patch: last.marks, undo: undo.slice(0, -1), startTerm: last.startTerm } : undefined;
    });
  };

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
  }, []);

  const toggleShortlist = (id: string) => {
    setShortlist((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const selected = (COURSES as Course[]).find((course) => course.id === id);
      if (!selected?.projectVariantGroup) return [...prev, id];
      return [
        ...prev.filter((existingId) => {
          const existing = (COURSES as Course[]).find((course) => course.id === existingId);
          return existing?.projectVariantGroup !== selected.projectVariantGroup;
        }),
        id,
      ];
    });
  };

  const updateNote = (id: string, text: string) => {
    setPersonalNotes((prev) => ({ ...prev, [id]: text }));
  };

  const plannedCourseIds = useMemo(() => new Set(allPlannedCourses(plan).map((c) => c.id)), [plan]);
  const plannedProjectGroups = useMemo(
    () => new Set(allPlannedCourses(plan).flatMap((c) => c.projectVariantGroup ? [c.projectVariantGroup] : [])),
    [plan],
  );

  const catalogCourses = useMemo(() => {
    return (COURSES as Course[]).filter((c) => {
      const matchSearch = CATALOGUE_SEARCH_TEXT.get(c.id)?.includes(searchKey);
      const matchModule = moduleFilter ? eligibleModulesFor(c).includes(moduleFilter as CourseModule) : true;
      const matchPriority = priorityFilter ? c.priority === priorityFilter : true;
      const matchShortlist = showShortlistOnly ? shortlist.includes(c.id) : true;
      const matchSemester = matchesSemesterFilter(c, semesterFilter, startTerm);
      const notPlanned = !plannedCourseIds.has(c.id) &&
        (!c.projectVariantGroup || !plannedProjectGroups.has(c.projectVariantGroup));
      return matchSearch && matchModule && matchPriority && matchShortlist && matchSemester && notPlanned;
    });
  }, [searchKey, moduleFilter, priorityFilter, semesterFilter, plannedCourseIds, plannedProjectGroups, showShortlistOnly, shortlist, startTerm]);

  const hasActiveFilters = search !== '' || moduleFilter !== '' || priorityFilter !== '' ||
    semesterFilter !== '' || showShortlistOnly;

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

  const clearCatalogFilters = () => {
    setSearch('');
    setSearchKey('');
    setModuleFilter('');
    setPriorityFilter('');
    setSemesterFilter('');
    setShowShortlistOnly(false);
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
        if (!result.datesEnriched) bits.push('date ranges from catalog');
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

  return (
    <StartTermContext.Provider value={startTerm}>
    <div className="app-shell" style={{ padding: '20px 32px 48px', maxWidth: '1600px', margin: '0 auto', position: 'relative' }}>
      <Suspense fallback={null}><OfflineStatus /></Suspense>
      {(startupDrops.length > 0 || startupDupes.length > 0 || !storageOk || sharedLoaded) && (
        <div
          role="status"
          style={{
            marginBottom: 12,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'var(--warn-bg)',
            border: '1px solid var(--warn)',
            color: 'var(--warn)',
            fontSize: 12.5,
            lineHeight: 1.5,
          }}
        >
          {sharedLoaded && (
            <p style={{ margin: '0 0 6px' }}>
              Loaded a shared plan from this link. It is now the saved plan in this browser.
            </p>
          )}
          {!storageOk && (
            <p style={{ margin: '0 0 6px' }}>
              Browser storage is unavailable (private mode or quota). Changes may not persist after reload.
            </p>
          )}
          {startupDrops.length > 0 && (
            <p style={{ margin: '0 0 6px' }}>
              Dropped {startupDrops.length} unknown course ID(s) from saved plan:{' '}
              {startupDrops.slice(0, 8).join(', ')}
              {startupDrops.length > 8 ? '…' : ''}.
            </p>
          )}
          {startupDupes.length > 0 && (
            <p style={{ margin: 0 }}>
              Skipped {startupDupes.length} duplicate cross-semester placement(s):{' '}
              {startupDupes.slice(0, 8).join(', ')}
              {startupDupes.length > 8 ? '…' : ''}.
            </p>
          )}
        </div>
      )}

      <TopNav
        manifest={manifest}
        programmes={PROGRAMMES}
        programmeId={programmeId}
        enabledProgrammeIds={enabledProgrammeIds}
        onProgrammeChange={changeProgramme}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onOpenExplorer={() => setShowExplorer(true)}
        onLoadPreset={loadPreset}
        ownerSession={ownerSession}
        onLogoutOwner={logoutOwner}
        onShowLogin={() => setShowLogin(true)}
        undoCount={undoStack.length}
        onUndo={undo}
        onExport={handleExport}
        fileInputRef={fileInputRef}
        onImportFile={(f) => void handleImportFile(f)}
        onImportUnical={() => startTerm === DEFAULT_START_TERM ? setShowUnicalImport(true) : showToast('UniCal import is only available for the Fall 2026 start.')}
        onShare={openShare}
        onIcs={handleIcs}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      />

      <div className="subbar" style={{ marginTop: 8 }}>
        <span role="note">{PLAN_DISCLAIMER}</span>
        <label className="admission-control">
          <span>Start term</span>
          <select aria-label="Start term" value={startTerm} onChange={event => {
            const term = event.target.value;
            if (isStartTerm(term)) applyStartTerm(term);
          }}>
            {START_TERMS.map(term => <option key={term} value={term}>{startTermLabel(term)}</option>)}
          </select>
        </label>
        <label className="admission-control" title="From your Zulassungsbescheid. Integer 0–30 CP; 0 means none. Values above 30 are excluded.">
          <span>Auflagen</span>
          <input
            type="number"
            min={0}
            max={ADMISSION_TARGET_MAX}
            step={1}
            value={admissionTarget}
            aria-label="Admission conditions in CP"
            onChange={(e) => {
              const next = clampAdmission(Number(e.target.value) || 0);
              setAdmissionTarget(next);
              reportStorage('admission', writeAdmissionTarget(next));
            }}
          />
          <span>CP</span>
        </label>
        <span
          title={COVERAGE_POLICY.lastVerified.moduleManifestComplete
            ? `Fall 2026 VV module tree verified: ${COVERAGE_POLICY.lastVerified.fall2026UniqueCourses ?? 0} unique courses across ${COVERAGE_POLICY.lastVerified.fall2026ModuleEntries ?? 0} module entries`
            : 'VV module manifest is incomplete; verify module membership before enrolling'}
          style={{ cursor: 'help', whiteSpace: 'nowrap' }}
        >
          Catalog reviewed {COVERAGE_POLICY.lastVerified.date}
          {verifiedDays !== null ? ` (${verifiedDays}d ago)` : ''} ·{' '}
          {COVERAGE_POLICY.staleWatchIds.length} stale/irregular offerings flagged
          {!COVERAGE_POLICY.lastVerified.moduleManifestComplete
            ? ` · VV manifest incomplete — ${COVERAGE_POLICY.lastVerified.catalogCoursesWithVvDetail} pages verified`
            : ''}
        </span>
      </div>

      {startTerm !== DEFAULT_START_TERM && (
        <p role="note">Course meeting times are planning estimates, not confirmed for your selected term.{' '}
          <a href={SEMESTER_DATE_SOURCE} target="_blank" rel="noreferrer">Official teaching periods</a>.
          {semesters.some(s => s.provisional) && ' Provisional terms have no published dates and are omitted from calendar exports.'}
        </p>
      )}

      <AnimatePresence mode="wait">
        {viewMode === 'board' ? (
          <motion.div key="board" initial={{ opacity: 0, y: motionPrefs.y(8) }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: motionPrefs.y(-8) }} transition={motionPrefs.slide}>
            <DragDropContext onDragEnd={onDragEnd}>
              <div className="board-layout" style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 24, marginTop: 20 }}>
                <div className="plan-column" style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 }}>
                  <ProgressPanel plan={plan} courses={allPlannedCourses(plan)} admissionTarget={admissionTarget} completed={completed} contactWeeks={contactWeeks}
                    onContactWeekChange={(sem, date) => setContactWeeks(weeks => ({ ...weeks, [sem]: date }))} />

                  <motion.div
                    initial={{ y: motionPrefs.y(16), opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={motionPrefs.reduceMotion ? motionPrefs.fade : { delay: 0.15, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className="semester-grid"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, flex: 1 }}
                  >
                    {semesters.map((sem) => {
                      const semId = sem.id as SemesterId;
                      const cp = plan[semId].reduce((sum, c) => sum + c.cp, 0);
                      const max = SEM_LOAD_MAX[semId];
                      const ratio = cp / max;
                      const loadColor = ratio > 1.05 ? 'var(--bad)' : ratio > 0.95 ? 'var(--warn)' : 'var(--module-math)';
                      const semConflicts = findConflicts(plan[semId], semId, undefined, false, startTerm);
                      return (
                        <details
                          key={sem.id}
                          className="glass-panel semester-card"
                          open={narrowViewport ? (openSemesters[semId] ?? true) : true}
                          onToggle={(e) => {
                            const isOpen = e.currentTarget.open;
                            setOpenSemesters((prev) => ({ ...prev, [semId]: isOpen }));
                          }}
                          style={{ display: 'flex', flexDirection: 'column' }}
                        >
                          <summary className="semester-summary" style={{ cursor: 'pointer' }}>
                            <div style={{ padding: '12px 16px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <h3 style={{ fontSize: 13.5 }}>{sem.title}</h3>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                  {semConflicts.length > 0 && (
                                    <span className="pill pill--red semester-conflict" title={semConflicts.map((conflict) => formatConflictWindow(conflict.dateWindow)).filter(Boolean).map((window) => `Example matching window: ${window}`).join("; ") || undefined}>
                                      {semConflicts.length} {semConflicts.length === 1 ? 'conflict' : 'conflicts'}
                                    </span>
                                  )}
                                  <span className="num" style={{ fontSize: 12, fontWeight: 600, color: ratio > 1 ? 'var(--bad)' : 'var(--text-muted)' }}>
                                    {cp} CP
                                  </span>
                                  <ChevronDown size={14} className="semester-chevron" aria-hidden="true" />
                                </span>
                              </div>
                              <div className="load-bar" title={`Recommended max ${max} CP`}>
                                <div className="load-bar-fill" style={{ width: `${Math.min(100, ratio * 100)}%`, background: loadColor }} />
                              </div>
                              <ContactHours compact week={contactWeeks[semId]}
                                load={weeklyContactHours(plan[semId], contactWeeks[semId], semId)} />
                            </div>
                          </summary>
                          <Droppable droppableId={sem.id}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.droppableProps}
                                className="semester-drop"
                                style={{
                                  padding: 14,
                                  flex: 1,
                                  background: snapshot.isDraggingOver ? 'var(--glass-hover-bg)' : 'transparent',
                                  transition: 'background 0.2s ease',
                                }}
                              >
                                {plan[semId].length === 0 && (
                                  <p style={{ margin: '8px 4px 12px', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                                    Drop courses here, or load the example outline.
                                  </p>
                                )}
                                {plan[semId].map((course, index) => (
                                  <CourseCard
                                    key={course.id + '_planned'}
                                    course={course}
                                    index={index}
                                    isPlanned
                                    currentSemId={semId}
                                    prerequisiteHints={visibleHints(course.id)}
                                    onDismissPrerequisites={() => dismissHints(course.id)}
                                    onRemove={() => removeCourse(semId, index)}
                                    completed={completed[course.id] === true}
                                    onToggleCompleted={() => setCourseCompleted(course.id, completed[course.id] !== true)}
                                    noteText={personalNotes[course.id]}
                                    onNoteChange={(text) => updateNote(course.id, text)}
                                    onShowDetails={() => setActiveCourseDetails(course)}
                                    onAllocationChange={(module) => allocateCourse(semId, index, module)}
                                    onMoveToSemester={(destSem) => moveCourseToSemester(semId, index, destSem)}
                                  />
                                ))}
                                {provided.placeholder}
                              </div>
                            )}
                          </Droppable>
                        </details>
                      );
                    })}
                  </motion.div>
                </div>
                <details
                  className="glass-panel no-print catalog-panel"
                  open={narrowViewport ? catalogOpen : true}
                  onToggle={(e) => setCatalogOpen(e.currentTarget.open)}
                  style={{ display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 140px)', position: 'sticky', top: 84 }}
                >
                  <summary className="catalog-summary" style={{ padding: '16px 16px 0', cursor: 'pointer' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                      <h2 style={{ fontSize: 16 }}>Course catalog</h2>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span className="micro-label">{catalogCourses.length} of {COURSES.length} shown</span>
                        <ChevronDown size={15} className="catalog-chevron" aria-hidden="true" />
                      </span>
                    </div>
                  </summary>
                  <div className="catalog-search" style={{ padding: '0 16px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div style={{ position: 'relative', marginBottom: 10 }}>
                      <Search size={16} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search courses…"
                        aria-label="Search courses"
                        style={{ width: '100%', padding: '9px 12px 9px 34px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <select
                        value={moduleFilter}
                        onChange={(e) => setModuleFilter(e.target.value)}
                        aria-label="Filter by module"
                        style={{ flex: 1, minWidth: 120, padding: '7px 8px' }}
                      >
                        <option value="">All modules</option>
                        <option value="Admission requirement">Admission Req</option>
                        <option value="Mathematical Foundations">Math Foundations</option>
                        <option value="Machine Learning Foundations">ML Foundations</option>
                        <option value="Systems Foundations">Systems Foundations</option>
                        <option value="Electives in Data Science">Electives</option>
                        <option value="Thesis">Thesis</option>
                      </select>
                      <select
                        value={priorityFilter}
                        onChange={(e) => setPriorityFilter(e.target.value)}
                        aria-label="Filter by priority"
                        style={{ flex: 1, minWidth: 100, padding: '7px 8px' }}
                      >
                        <option value="">All priorities</option>
                        <option value="Must">Must</option>
                        <option value="Very high">Very high</option>
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                      </select>
                      <select
                        value={semesterFilter}
                        onChange={(e) => setSemesterFilter(e.target.value as SemesterId | '')}
                        aria-label="Filter by semester offering"
                        style={{ flex: 1, minWidth: 120, padding: '7px 8px' }}
                      >
                        <option value="">All semesters</option>
                        {semesters.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={showShortlistOnly} onChange={(e) => setShowShortlistOnly(e.target.checked)} />
                      <Star size={13} /> Wishlist only
                    </label>
                    {showShortlistOnly && wishlistCourses.length > 0 && (
                      <fieldset className="course-compare-picker">
                        <legend>Compare 2 or 3 wishlist courses</legend>
                        <div className="course-compare-options">
                          {wishlistCourses.map(course => (
                            <label key={course.id}>
                              <input type="checkbox" checked={compareIds.includes(course.id)} onChange={(event) => {
                                const selected = compareCourses.map(({ id }) => id);
                                if (event.target.checked && selected.length >= 3) {
                                  setCompareNotice('Choose up to 3 courses. Uncheck one to choose another.');
                                  return;
                                }
                                setCompareNotice('');
                                setCompareIds(event.target.checked ? [...selected, course.id] : selected.filter(id => id !== course.id));
                              }} />
                              {course.title} ({course.code})
                            </label>
                          ))}
                        </div>
                        <button type="button" className="btn btn--ghost" disabled={compareCourses.length < 2}
                          onClick={() => setShowCompare(true)}>Compare selected courses</button>
                        <span role="status">{compareNotice}</span>
                      </fieldset>
                    )}

                  </div>
                  <Droppable droppableId="catalog">
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className="catalog-list"
                        style={{
                          padding: 16,
                          overflowY: 'auto',
                          flex: 1,
                          background: snapshot.isDraggingOver ? 'var(--glass-hover-bg)' : 'transparent',
                        }}
                      >
                        {catalogCourses.map((course, index) => (
                          <CourseCard
                            key={course.id}
                            course={course}
                            index={index}
                            isPlanned={false}
                            noteText={personalNotes[course.id]}
                            onNoteChange={(text) => updateNote(course.id, text)}
                            onShowDetails={() => setActiveCourseDetails(course)}
                            onQuickAdd={() => quickAddCourse(course)}
                            quickAddHint={`Add ${courseFullLabel(course)} → ${semShortLabel(semesterFilter || preferredSemesterFor(course))}`}
                          />
                        ))}
                        {provided.placeholder}
                        {catalogCourses.length === 0 && (
                          <div style={{ padding: '20px 8px', textAlign: 'center' }}>
                            <p style={{ margin: '0 0 4px', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {hasActiveFilters ? 'No courses match your filters' : 'Everything is planned'}
                            </p>
                            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                              {hasActiveFilters
                                ? 'Try a different search term or clear the filters below.'
                                : 'Nice — every catalog course is already on your board.'}
                            </p>
                            {hasActiveFilters && (
                              <button type="button" className="btn btn--ghost" onClick={clearCatalogFilters}>
                                Clear search & filters
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </Droppable>
                </details>
              </div>
            </DragDropContext>
          </motion.div>
        ) : (
          <motion.div key="timetable" initial={{ opacity: 0, y: motionPrefs.y(8) }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: motionPrefs.y(-8) }} transition={motionPrefs.slide} style={{ minHeight: 600, marginTop: 20 }}>
            <Suspense fallback={<div style={{ padding: 24, color: 'var(--text-muted)' }}>Loading timetable…</div>}>
              <Timetable
                plan={plan}
                activeSem={activeSem}
                setActiveSem={setActiveSem}
                onExportSemester={handleExportSemester}
                onExportCourse={handleExportCourse}
                onImportUnical={startTerm === DEFAULT_START_TERM ? () => setShowUnicalImport(true) : undefined}
                onShowDetails={setActiveCourseDetails}
                shortlist={shortlist.map(courseById).filter((course): course is Course => Boolean(course))}
                onApplySwap={(sem, id, choice) => {
                  if (!previewSwap(plan, sem, id, choice, startTerm)) return;
                  updatePlan(prev => previewSwap(prev, sem, id, choice, startTerm)?.plan ?? prev);
                  showToast('Swap applied to this semester.', { label: 'Undo', onClick: undo });
                }}
              />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>

      <QuickTips admissionTarget={admissionTarget} grandTotal={degreeRules.grandTotal.target} />

      {savedTimetable && !(COURSES as Course[]).some(({ id }) => id === savedTimetable.section) && (
        <section className="glass-panel no-print" style={{ padding: '12px 16px', marginTop: 12 }}>
          <h2>{savedTimetable.title}</h2>
          <TimetableChanges
            key={`${programmeId}:${savedTimetable.section}`}
            programmeId={programmeId}
            section={{ id: savedTimetable.section, title: savedTimetable.title, url: savedTimetable.listing }}
            saved={savedTimetable}
            onSaved={setSavedTimetable}
          />
        </section>
      )}
      {showCompare && compareCourses.length >= 2 && (
        <OptionalPanel name="Course comparison" onClose={() => setShowCompare(false)}>
          <CourseCompare courses={compareCourses} plan={plan} initialSemester={semesterFilter || activeSem}
            onClose={() => setShowCompare(false)} onAdd={addToPlanSemester} canAdd={course => !duplicateReason(course)} />
        </OptionalPanel>
      )}
      {activeCourseDetails && (
        <CourseDetailsModal
          course={activeCourseDetails}
          plannedSemester={plannedDetailSemester}
          prerequisiteHints={visibleHints(activeCourseDetails.id)}
          onDismissPrerequisites={() => dismissHints(activeCourseDetails.id)}
          onClose={() => setActiveCourseDetails(null)}
          completed={completed[activeCourseDetails.id] === true}
          onToggleCompleted={plannedCourseIds.has(activeCourseDetails.id) ? () => setCourseCompleted(activeCourseDetails.id, completed[activeCourseDetails.id] !== true) : undefined}
          timetableChanges={Object.values(plan).some((semester) => semester.some(({ id }) => id === activeCourseDetails.id)) ? (
            <TimetableChanges
              key={`${programmeId}:${activeCourseDetails.id}`}
              programmeId={programmeId}
              section={activeCourseDetails}
              currentOfferingUrl={registrationNoteFor(activeCourseDetails, plannedDetailSemester, startTerm)?.url}
              current={(COURSES as Course[]).find(({ id }) => id === activeCourseDetails.id)}
              saved={savedTimetable}
              onSaved={setSavedTimetable}
            />
          ) : undefined}
        />
      )}

      <AnimatePresence>
        {showLogin && (
          <LoginModal onClose={() => setShowLogin(false)} onUnlocked={applyOwnerConfig} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showExplorer && (
          <Suspense fallback={null}>
            <CourseExplorer
              shortlist={shortlist}
              toggleShortlist={toggleShortlist}
              onClose={() => setShowExplorer(false)}
              admissionTarget={admissionTarget}
              onAddToPlan={addToPlanSemester}
              plannedCourseIds={[...plannedCourseIds]}
              plannedProjectGroups={[...plannedProjectGroups]}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showShare && (
          <OptionalPanel name="Share plan" onClose={() => setShowShare(false)}>
            <ShareModal
              plan={plan}
              programmeId={programmeId}
              admissionTarget={admissionTarget}
              onClose={() => setShowShare(false)}
              onNotify={showToast}
              onExportJson={handleShareJsonFallback}
              completed={completed}
            />
          </OptionalPanel>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {importReport && (
          <Suspense fallback={null}>
            <ImportReportModal
              report={importReport}
              onClose={() => setImportReport(null)}
            />
          </Suspense>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showUnicalImport && (
          <Suspense fallback={null}>
            <UnicalImportModal
              onClose={() => setShowUnicalImport(false)}
              onApply={handleUnicalImport}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {confirmRequest && (
        <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
    </StartTermContext.Provider>
  );
}

export default App;
