import { DEFAULT_START_TERM, isStartTerm, type StartTerm } from './semesterCalendar';
import { springPractical, type PracticalChoice } from './sectionChoices';
import { COURSES } from './courses';
import { DEFAULT_PROGRAMME_ID, isEnabledProgrammeId } from './degrees/registry';
import type { ProgrammeId } from './degrees/types';
import {
  ADMISSION_STORAGE_KEY,
  ADMISSION_TARGET_DEFAULT,
  STUDENT_CONFIG,
  clampAdmission,
  clearUnlockedConfig,
  type StudentConfig,
} from './studentConfig';
import {
  EXAMPLE_PLAN_ALLOCATIONS,
  SEMESTER_IDS,
  type Course,
  type CourseModule,
  type PlanState,
  type SemesterId,
  type ScheduleSession,
  eligibleModulesFor,
} from './types';
import { mapEventIdsToCourses, parseUnicalUrl, extractVvIdFromCourseUrl } from './unical';
import { timetableStorageKey } from './timetableChange';
import { parseIsoDate, sessionExportRange } from './scheduleDates';
import { parseClockRange } from './time';

export const STORAGE_KEYS = {
  /** v6 persists the selected module allocation for cross-listed courses. */
  plan: 'basel-ds-plan-v6',
  planLegacyV5: 'basel-ds-plan-v5',
  planLegacyV4: 'basel-ds-plan-v4',
  planLegacyV3: 'basel-ds-plan-v3',
  planLegacyV2: 'basel-ds-plan-v2',
  planLegacyV1: 'basel-ds-plan',
  notes: 'basel-ds-notes',
  shortlist: 'basel-ds-shortlist',
  theme: 'basel-ds-theme',
} as const;

export const PLAN_STORAGE_VERSION = 7;
export const ACTIVE_PROGRAMME_STORAGE_KEY = 'basel-active-programme-v1';

export const startTermStorageKey = (programmeId: ProgrammeId) => `basel-start-term-v1:${programmeId}`;

export function loadStartTerm(programmeId: ProgrammeId): StartTerm {
  try {
    const value = localStorage.getItem(startTermStorageKey(programmeId));
    return isStartTerm(value) ? value : DEFAULT_START_TERM;
  } catch { return DEFAULT_START_TERM; }
}

export function saveStartTerm(programmeId: ProgrammeId, term: StartTerm): boolean {
  try {
    if (term === DEFAULT_START_TERM) localStorage.removeItem(startTermStorageKey(programmeId));
    else localStorage.setItem(startTermStorageKey(programmeId), term);
    return true;
  } catch { return false; }
}

export function planStorageKey(programmeId: ProgrammeId): string {
  return `basel-plan-v${PLAN_STORAGE_VERSION}:${programmeId}`;
}

export type CompletedCourses = Record<string, true>;

export function completionStorageKey(programmeId: ProgrammeId): string {
  return `basel-completed-v1:${programmeId}`;
}

/** Trust only true marks for courses that survived plan validation. */
export function plannedCompletion(value: unknown, plan: PlanState): CompletedCourses {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const marks = value as Record<string, unknown>;
  return Object.fromEntries(allPlannedCourses(plan)
    .filter(({ id }) => Object.hasOwn(marks, id) && marks[id] === true)
    .map(({ id }) => [id, true as const]));
}

export function readCompletion(programmeId: ProgrammeId): CompletedCourses | null {
  try {
    const raw = localStorage.getItem(completionStorageKey(programmeId));
    if (raw === null) return {};
    const marks: unknown = JSON.parse(raw);
    if (!marks || typeof marks !== 'object' || Array.isArray(marks)) return {};
    return Object.fromEntries(Object.entries(marks).filter(([id, value]) => value === true && courseById(id)));
  } catch {
    return null;
  }
}

export function loadCompletion(programmeId: ProgrammeId, plan: PlanState): CompletedCourses {
  return plannedCompletion(readCompletion(programmeId), plan);
}

/** Keep the read and patch together across tabs where Web Locks is available. */
export function withCompletionLock(programmeId: ProgrammeId, edit: () => void): void {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    void navigator.locks.request(completionStorageKey(programmeId), edit);
  } else {
    edit();
  }
}

export function notesStorageKey(programmeId: ProgrammeId): string {
  return `basel-notes-v${PLAN_STORAGE_VERSION}:${programmeId}`;
}

export function shortlistStorageKey(programmeId: ProgrammeId): string {
  return `basel-shortlist-v${PLAN_STORAGE_VERSION}:${programmeId}`;
}

/** Home pin set in the campus map (also may come from owner overlay). */
export const HOME_STORAGE_KEY = 'baselcal-home-v1';

const ALL_PROGRAMME_IDS: ProgrammeId[] = ['data-science', 'computer-science', 'mathematics'];

/**
 * Wipe owner overlay + personal browser data after Sign out.
 * Covers every programme key so notes/shortlist cannot linger after logout.
 */
export function clearOwnerBrowserData(): void {
  clearUnlockedConfig();
  try {
    for (const programmeId of ALL_PROGRAMME_IDS) {
      localStorage.removeItem(planStorageKey(programmeId));
      localStorage.removeItem(recoveryKey(programmeId));
      localStorage.removeItem(startTermStorageKey(programmeId));
      localStorage.removeItem(completionStorageKey(programmeId));
      localStorage.removeItem(notesStorageKey(programmeId));
      localStorage.removeItem(shortlistStorageKey(programmeId));
      localStorage.removeItem(timetableStorageKey(programmeId));
    }
    localStorage.removeItem(ADMISSION_STORAGE_KEY);
    localStorage.removeItem(HOME_STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEYS.notes);
    localStorage.removeItem(STORAGE_KEYS.shortlist);
    localStorage.removeItem(MIGRATED_PLAN_KEY);
    localStorage.removeItem(STORAGE_KEYS.plan);
    localStorage.removeItem(STORAGE_KEYS.planLegacyV5);
    localStorage.removeItem(STORAGE_KEYS.planLegacyV4);
    localStorage.removeItem(STORAGE_KEYS.planLegacyV3);
    localStorage.removeItem(STORAGE_KEYS.planLegacyV2);
    localStorage.removeItem(STORAGE_KEYS.planLegacyV1);
  } catch {
    // private mode / blocked storage
  }
}

function isProgrammeId(value: string): value is ProgrammeId {
  return value === 'data-science' || value === 'computer-science' || value === 'mathematics';
}

export function loadActiveProgrammeId(): ProgrammeId {
  try {
    const stored = localStorage.getItem(ACTIVE_PROGRAMME_STORAGE_KEY);
    if (stored && isProgrammeId(stored)) return stored;
    localStorage.setItem(ACTIVE_PROGRAMME_STORAGE_KEY, DEFAULT_PROGRAMME_ID);
  } catch {
    // Storage unavailable — use the public default.
  }
  return DEFAULT_PROGRAMME_ID;
}

export function saveActiveProgrammeId(programmeId: ProgrammeId): boolean {
  try {
    localStorage.setItem(ACTIVE_PROGRAMME_STORAGE_KEY, programmeId);
    return true;
  } catch {
    return false;
  }
}

export const PLAN_KIND = 'baselcal-plan' as const;

/** Canonical share/export blob. Disclaimer must stay PLAN_DISCLAIMER — do not add a second line. */
export type BaselcalPlanV1 = {
  v: 1;
  kind: typeof PLAN_KIND;
  programmeId: ProgrammeId;
  startTerm?: StartTerm;
  admissionTarget: number;
  plan: SerializedPlan;
  completed?: CompletedCourses;
  disclaimer: string;
};

/** @deprecated Old JSON export (`version: 3`). Import still accepts it; writers emit BaselcalPlanV1. */
export type PlanExport = {
  version: 3;
  exportedAt: string;
  disclaimer: string;
  plan: SerializedPlan;
  notes?: Record<string, string>;
  shortlist?: string[];
  admissionTarget?: number;
};

export type SerializedCourseRef = string | { id: string; allocatedModule?: CourseModule; practicalChoice?: PracticalChoice };
export type SerializedPlan = Record<SemesterId, SerializedCourseRef[]>;

export const PLAN_DISCLAIMER =
  'Unofficial personal planner — not an official University of Basel tool. Verify CP rules, module membership, and VV offerings before enrolling.';

const COURSE_BY_ID: Map<string, Course> = new Map(
  COURSES.map((c) => [c.id, c as Course]),
);

export function courseById(id: string): Course | undefined {
  return COURSE_BY_ID.get(id);
}

/** Dedupe IDs while preserving first occurrence order */
export function dedupeIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export type RehydrateResult = {
  plan: PlanState;
  droppedIds: string[];
  /** Same course ID appeared in more than one semester (or twice); later placements skipped */
  duplicateIds: string[];
};

export function rehydratePlan(idMap: Record<string, unknown>): PlanState {
  return rehydratePlanDetailed(idMap).plan;
}

export type RehydrateOptions = {
  localTerm?: StartTerm;
  /**
   * Share/import v1: an allocatedModule that the course is not cross-listed in
   * drops the whole entry. LocalStorage hydrate keeps the course (clears the module).
   */
  dropInvalidAllocatedModule?: boolean;
};

// Only browser storage may restore imported dates. The same plan's portable
// refs intentionally exclude this evidence. Reject stale or malformed rows.
function localImportedTimetable(course: Course, value: unknown, term: StartTerm): Course {
  if (!value || typeof value !== 'object') return course;
  const snapshot = value as { section?: string; term?: StartTerm; rows?: ScheduleSession[] };
  if (snapshot.term !== term || snapshot.section !== extractVvIdFromCourseUrl(course.url) ||
      !Array.isArray(snapshot.rows) || !snapshot.rows.length || snapshot.rows.length > 200) return course;
  const year = Number(term.split('-')[1]);
  const first = term.startsWith('fall') ? `${year}-08-01` : `${year}-02-01`;
  const last = term.startsWith('fall') ? `${year + 1}-01-31` : `${year}-07-31`;
  const rows: ScheduleSession[] = [];
  for (const row of snapshot.rows) {
    if (!row || typeof row.day !== 'string' || !/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.test(row.day) ||
        typeof row.time !== 'string' || !parseClockRange(row.time) ||
        typeof row.room !== 'string' || row.room.length > 200) return course;
    // Undated catalog rows may remain, but can never gain invented dates.
    if (row.from === undefined && row.until === undefined) {
      if (!course.schedule?.some(slot => slot.day === row.day && slot.time === row.time &&
        slot.room === row.room && !slot.from && !slot.until)) return course;
    } else if (typeof row.from !== 'string' || typeof row.until !== 'string' ||
      row.from < first || row.until > last || !parseIsoDate(row.from) || !parseIsoDate(row.until) ||
      !sessionExportRange(row, 's1', term)) return course;
    rows.push({ day: row.day, time: row.time, room: row.room, from: row.from, until: row.until,
      ...(typeof row.kind === 'string' ? { kind: row.kind } : {}) });
  }
  return { ...course, schedule: rows, importedTimetable: { section: snapshot.section!, term } };
}

export function rehydratePlanDetailed(
  idMap: Record<string, unknown>,
  options?: RehydrateOptions,
): RehydrateResult {
  const plan: PlanState = { s1: [], s2: [], s3: [], s4: [] };
  const used = new Set<string>();
  const usedProjectGroups = new Set<string>();
  const droppedIds: string[] = [];
  const duplicateIds: string[] = [];

  for (const sem of SEMESTER_IDS) {
    const rawItems = Array.isArray(idMap[sem]) ? idMap[sem] as unknown[] : [];
    for (const item of rawItems) {
      const id = typeof item === 'string'
        ? item
        : item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'
          ? (item as { id: string }).id
          : '';
      if (!id) continue;
      if (used.has(id)) {
        duplicateIds.push(id);
        continue;
      }
      const course = courseById(id);
      if (!course) {
        droppedIds.push(id);
        continue;
      }
      if (course.projectVariantGroup && usedProjectGroups.has(course.projectVariantGroup)) {
        duplicateIds.push(id);
        continue;
      }
      const requestedAllocation = typeof item === 'object' && item
        ? (item as { allocatedModule?: unknown }).allocatedModule
        : undefined;
      const allocationIsString = typeof requestedAllocation === 'string';
      const allocatedModule = allocationIsString &&
        eligibleModulesFor(course).includes(requestedAllocation as CourseModule)
        ? requestedAllocation as CourseModule
        : undefined;
      if (options?.dropInvalidAllocatedModule && allocationIsString && !allocatedModule) {
        droppedIds.push(id);
        continue;
      }
      const practical = typeof item === 'object' && item ? (item as { practicalChoice?: unknown }).practicalChoice : undefined;
      let plannedCourse = springPractical(course, sem, practical) ?? course;
      if (sem === 's1' && options?.localTerm && typeof item === 'object' && item) {
        plannedCourse = localImportedTimetable(plannedCourse, (item as { unical?: unknown }).unical, options.localTerm);
      }
      plan[sem].push(allocatedModule ? { ...plannedCourse, allocatedModule } : plannedCourse);
      used.add(id);
      if (course.projectVariantGroup) usedProjectGroups.add(course.projectVariantGroup);
    }
  }
  return { plan, droppedIds, duplicateIds };
}

function applyPresetAllocations(
  idMap: Record<SemesterId, string[]>,
  allocations: Partial<Record<string, CourseModule>> = EXAMPLE_PLAN_ALLOCATIONS,
): Record<SemesterId, SerializedCourseRef[]> {
  const withAllocation = (id: string): SerializedCourseRef => {
    const allocatedModule = allocations[id];
    return allocatedModule ? { id, allocatedModule } : id;
  };
  return {
    s1: idMap.s1.map(withAllocation),
    s2: idMap.s2.map(withAllocation),
    s3: idMap.s3.map(withAllocation),
    s4: idMap.s4.map(withAllocation),
  };
}

function emptyPlanRefs(): SerializedPlan {
  return { s1: [], s2: [], s3: [], s4: [] };
}

function overlayPlanRefs(config: StudentConfig | null): SerializedPlan | null {
  if (!config?.seedPlan || !config.plan || typeof config.plan !== 'object') {
    // UniCal-only seed: owner has UNICAL_URL but no explicit plan arrays yet.
    if (config?.seedPlan && config.unicalUrl) {
      const parsed = parseUnicalUrl(config.unicalUrl);
      if (parsed.ok) {
        const mapped = mapEventIdsToCourses(parsed.eventIds);
        if (mapped.matched.length > 0) {
          return applyPresetAllocations(
            {
              s1: mapped.matched.map((c) => c.id),
              s2: [],
              s3: [],
              s4: [],
            },
            {
              ...EXAMPLE_PLAN_ALLOCATIONS,
              ...(config.allocations as Partial<Record<string, CourseModule>> | undefined),
            },
          );
        }
      }
    }
    return null;
  }
  const allocations = {
    ...EXAMPLE_PLAN_ALLOCATIONS,
    ...(config.allocations as Partial<Record<string, CourseModule>> | undefined),
  };
  const plan = config.plan as Record<string, unknown>;
  const asIds = (value: unknown): string[] => {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      if (typeof item === 'string') return [item];
      if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
        return [(item as { id: string }).id];
      }
      return [];
    });
  };
  let s1Ids = asIds(plan.s1);
  // Prefer live UniCal Sem 1 when UNICAL_URL is present on the owner overlay.
  if (config.unicalUrl) {
    const parsed = parseUnicalUrl(config.unicalUrl);
    if (parsed.ok) {
      const mapped = mapEventIdsToCourses(parsed.eventIds);
      if (mapped.matched.length > 0) {
        s1Ids = mapped.matched.map((c) => c.id);
      }
    }
  }
  const idMap: Record<SemesterId, string[]> = {
    s1: s1Ids,
    s2: asIds(plan.s2),
    s3: asIds(plan.s3),
    s4: asIds(plan.s4),
  };
  const refs = applyPresetAllocations(idMap, allocations);
  for (const sem of SEMESTER_IDS) {
    if (sem === 's1' && config.unicalUrl) {
      // refs.s1 already set from UniCal mapping above
      continue;
    }
    const items = Array.isArray(plan[sem]) ? plan[sem] as unknown[] : [];
    refs[sem] = items.map((item, index) => {
      if (item && typeof item === 'object' && typeof (item as { allocatedModule?: unknown }).allocatedModule === 'string') {
        return item as SerializedCourseRef;
      }
      return refs[sem][index];
    }).filter(Boolean);
  }
  return refs;
}

function studentSeedRefs(): SerializedPlan | null {
  return overlayPlanRefs(STUDENT_CONFIG);
}

export function buildPlanFromStudentConfig(config: StudentConfig): RehydrateResult {
  return rehydratePlanDetailed(overlayPlanRefs(config) ?? emptyPlanRefs());
}

export function planToRefs(plan: PlanState): SerializedPlan {
  const serialize = (course: Course): SerializedCourseRef => course.allocatedModule || course.practicalChoice
    ? { id: course.id, allocatedModule: course.allocatedModule, practicalChoice: course.practicalChoice }
    : course.id;
  return {
    s1: plan.s1.map(serialize),
    s2: plan.s2.map(serialize),
    s3: plan.s3.map(serialize),
    s4: plan.s4.map(serialize),
  };
}

export function planToIds(plan: PlanState): Record<SemesterId, string[]> {
  return {
    s1: plan.s1.map((c) => c.id),
    s2: plan.s2.map((c) => c.id),
    s3: plan.s3.map((c) => c.id),
    s4: plan.s4.map((c) => c.id),
  };
}

// A missing semester is valid in older backups. A malformed one must never
// silently become an empty semester that replaces the user's saved courses.
function isPlanMap(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const map = value as Record<string, unknown>;
  let present = false;
  let count = 0;
  for (const sem of SEMESTER_IDS) {
    if (!Object.hasOwn(map, sem)) continue;
    present = true;
    const rows = map[sem];
    // Bound the rendered report even for a small file full of repeats.
    if (!Array.isArray(rows) || (count += rows.length) > 2048) return false;
    for (const row of rows) {
      const id = typeof row === 'string' ? row : row?.id;
      if (typeof id !== 'string' || id.length > 256 || !id.trim()) return false;
    }
  }
  return present;
}

const recoveryKey = (id: ProgrammeId) => planStorageKey(id) + ':recovery';

function readablePlan(raw: string) {
  try {
    const data: unknown = JSON.parse(raw);
    return isPlanMap(data) ? data : null;
  } catch { return null; }
}

function needsRecovery(raw: string) {
  const data = readablePlan(raw);
  if (!data) return true;
  const { droppedIds, duplicateIds } = rehydratePlanDetailed(data);
  return droppedIds.length > 0 || duplicateIds.length > 0;
}

// Keep one local copy. If it is occupied or quota is exhausted, leave the
// unreadable primary untouched and let the normal storage warning surface.
export function readRecovery(id: ProgrammeId): string[] {
  try {
    const saved = localStorage.getItem(recoveryKey(id));
    const current = localStorage.getItem(planStorageKey(id));
    const copies = saved === null ? [] : [saved];
    if (current !== null && current !== saved && needsRecovery(current)) copies.push(current);
    return copies;
  } catch { return []; }
}

function storedPlanIsEmpty(raw: string | null): boolean {
  if (raw === null) return true;
  const parsed = readablePlan(raw);
  return !!parsed && SEMESTER_IDS.every(id => Array.isArray(parsed[id]) && !parsed[id].length);
}

// A distinct older board must not spring back after an explicit clear.
const MIGRATED_PLAN_KEY = 'basel-legacy-plan-retained';

export function ensurePlanMigrated(): void {
  const planKey = planStorageKey(DEFAULT_PROGRAMME_ID);
  const notesKey = notesStorageKey(DEFAULT_PROGRAMME_ID);
  const shortlistKey = shortlistStorageKey(DEFAULT_PROGRAMME_ID);

  try {
    if (!localStorage.getItem(MIGRATED_PLAN_KEY) && storedPlanIsEmpty(localStorage.getItem(planKey))) {
      const legacyPlanKeys = [STORAGE_KEYS.plan, STORAGE_KEYS.planLegacyV5];
      const sourceKey = legacyPlanKeys.find((key) => localStorage.getItem(key) !== null);
      if (sourceKey) {
        const raw = localStorage.getItem(sourceKey);
        if (raw !== null) localStorage.setItem(planKey, raw);
      }
    }
    if (localStorage.getItem(notesKey) === null) {
      const rawNotes = localStorage.getItem(STORAGE_KEYS.notes);
      if (rawNotes !== null) localStorage.setItem(notesKey, rawNotes);
    }
    if (localStorage.getItem(shortlistKey) === null) {
      const rawShortlist = localStorage.getItem(STORAGE_KEYS.shortlist);
      if (rawShortlist !== null) localStorage.setItem(shortlistKey, rawShortlist);
    }

    // Older versions have no decoder here. Leave them available for recovery.
    for (const key of [STORAGE_KEYS.plan, STORAGE_KEYS.planLegacyV5]) {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      if (raw === localStorage.getItem(planKey)) localStorage.removeItem(key);
      else if (localStorage.getItem(MIGRATED_PLAN_KEY) === null) localStorage.setItem(MIGRATED_PLAN_KEY, '1');
    }
    if (localStorage.getItem(notesKey) === localStorage.getItem(STORAGE_KEYS.notes)) localStorage.removeItem(STORAGE_KEYS.notes);
    if (localStorage.getItem(shortlistKey) === localStorage.getItem(STORAGE_KEYS.shortlist)) localStorage.removeItem(STORAGE_KEYS.shortlist);
  } catch {
    // Storage unavailable — normal load/save fallbacks handle this.
  }
}

export function loadPlanForProgrammeDetailed(programmeId: ProgrammeId): RehydrateResult {
  if (programmeId === DEFAULT_PROGRAMME_ID) ensurePlanMigrated();
  try {
    const current = localStorage.getItem(planStorageKey(programmeId));
    if (current !== null) {
      const data = readablePlan(current);
      return rehydratePlanDetailed(data ?? emptyPlanRefs(), { localTerm: loadStartTerm(programmeId) });
    }
  } catch {
    // Corrupt storage — fall through to empty or private seed
  }
  const seed = programmeId === DEFAULT_PROGRAMME_ID
    ? studentSeedRefs() ?? emptyPlanRefs()
    : emptyPlanRefs();
  const seeded = rehydratePlanDetailed(seed);
  savePlanForProgramme(programmeId, seeded.plan);
  return seeded;
}

export function loadPlanForProgramme(programmeId: ProgrammeId): PlanState {
  return loadPlanForProgrammeDetailed(programmeId).plan;
}

export function savePlanForProgramme(programmeId: ProgrammeId, plan: PlanState): boolean {
  try {
    const raw = localStorage.getItem(planStorageKey(programmeId));
    if (raw !== null && needsRecovery(raw)) {
      const key = recoveryKey(programmeId);
      const saved = localStorage.getItem(key);
      if (saved !== null && saved !== raw) return false;
      if (saved === null) localStorage.setItem(key, raw);
    }
    const refs = planToRefs(plan);
    const term = loadStartTerm(programmeId);
    const s1 = refs.s1.map((ref, index) => {
      const course = plan.s1[index];
      const source = course.importedTimetable;
      if (!source || source.term !== term || source.section !== extractVvIdFromCourseUrl(course.url)) return ref;
      return { ...(typeof ref === 'string' ? { id: ref } : ref), unical: { ...source, rows: course.schedule } };
    });
    localStorage.setItem(planStorageKey(programmeId), JSON.stringify({ ...refs, s1 }));
    return true;
  } catch {
    return false;
  }
}

/** @deprecated Use loadPlanForProgrammeDetailed with an explicit programme. */
export function loadPlanFromStorageDetailed(): RehydrateResult {
  return loadPlanForProgrammeDetailed(DEFAULT_PROGRAMME_ID);
}

/** @deprecated Use savePlanForProgramme with an explicit programme. */
export function savePlanToStorage(plan: PlanState): boolean {
  return savePlanForProgramme(DEFAULT_PROGRAMME_ID, plan);
}

export function loadJson<T>(key: string, fallback: T, validate?: (value: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    // Plan step 50: persistence boundary is untrusted (user-editable, importable,
    // cross-version) — wrong-shaped JSON must fall back, never flow into state.
    if (validate && !validate(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

/** Shape guard for the per-course notes record. */
export function isNotesRecord(value: unknown): value is Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value).every((entry) => typeof entry === 'string');
}

/** Shape guard for the wishlist id list. */
export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

export function saveJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export type PlanImportResult = {
  plan: PlanState;
  completed?: CompletedCourses;
  notes?: Record<string, string>;
  shortlist?: string[];
  droppedIds: string[];
  duplicateIds: string[];
  admissionTarget?: number;
  programmeId?: ProgrammeId;
  startTerm?: StartTerm;
};

export function exportPlanPayload(
  plan: PlanState,
  programmeId: ProgrammeId,
  admissionTarget: number = ADMISSION_TARGET_DEFAULT,
  completed?: CompletedCourses,
  startTerm: StartTerm = DEFAULT_START_TERM,
): BaselcalPlanV1 {
  const marks = plannedCompletion(completed, plan);
  return {
    v: 1,
    kind: PLAN_KIND,
    programmeId,
    ...(startTerm !== DEFAULT_START_TERM ? { startTerm } : {}),
    admissionTarget: clampAdmission(admissionTarget),
    plan: planToRefs(plan),
    ...(Object.keys(marks).length ? { completed: marks } : {}),
    disclaimer: PLAN_DISCLAIMER,
  };
}

function importV1PlanPayload(obj: Record<string, unknown>): PlanImportResult | null {
  if (obj.v !== 1) return null;
  if (typeof obj.programmeId !== 'string' || !isEnabledProgrammeId(obj.programmeId)) return null;
  // Missing or non-canonical disclaimer rejects the whole blob (do not invent a second line).
  if (obj.disclaimer !== PLAN_DISCLAIMER) return null;
  if (!isPlanMap(obj.plan)) return null;
  if (obj.startTerm !== undefined && !isStartTerm(obj.startTerm)) return null;

  const admissionTarget = clampAdmission(
    typeof obj.admissionTarget === 'number' && Number.isFinite(obj.admissionTarget)
      ? obj.admissionTarget
      : ADMISSION_TARGET_DEFAULT,
  );
  const { plan, droppedIds, duplicateIds } = rehydratePlanDetailed(
    obj.plan,
    { dropInvalidAllocatedModule: true },
  );
  return {
    plan,
    droppedIds,
    duplicateIds,
    admissionTarget,
    programmeId: obj.programmeId,
    ...(isStartTerm(obj.startTerm) ? { startTerm: obj.startTerm } : {}),
    completed: plannedCompletion(obj.completed, plan),
  };
}

export function importPlanPayload(data: unknown): PlanImportResult | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;

  if (obj.kind != null) {
    if (obj.kind !== PLAN_KIND) return null;
    return importV1PlanPayload(obj);
  }

  const admissionTarget = typeof obj.admissionTarget === 'number' && Number.isFinite(obj.admissionTarget)
    ? clampAdmission(obj.admissionTarget)
    : undefined;

  if (obj.version === 3 || obj.version === 2) {
    if (!isPlanMap(obj.plan) ||
        (obj.notes !== undefined && !isNotesRecord(obj.notes)) ||
        (obj.shortlist !== undefined && (!isStringArray(obj.shortlist) || obj.shortlist.length > 2048 || new Set(obj.shortlist).size !== obj.shortlist.length))) return null;
    const { plan, droppedIds, duplicateIds } = rehydratePlanDetailed(obj.plan);
    return {
      plan,
      notes: obj.notes,
      shortlist: obj.shortlist,
      droppedIds,
      duplicateIds,
      admissionTarget,
    };
  }

  // Accept bare { s1: [...], ... } id or course maps
  if (obj.version !== undefined || obj.v !== undefined || !isPlanMap(obj)) return null;
  return { ...rehydratePlanDetailed(obj), admissionTarget };
}

export function allPlannedCourses(plan: PlanState): Course[] {
  return [...plan.s1, ...plan.s2, ...plan.s3, ...plan.s4];
}

export function buildPresetPlan(
  presetIds: Record<SemesterId, string[]>,
  allocations: Partial<Record<string, CourseModule>> = EXAMPLE_PLAN_ALLOCATIONS,
): PlanState {
  return rehydratePlan(applyPresetAllocations(presetIds, allocations));
}
