import { useStartTerm } from './startTermContext';
import { useProgramme } from './programmeContext';
import { semestersFor } from './semesterCalendar';
import { PrerequisiteHints } from './PrerequisiteHints';
import type { PrerequisiteHint } from './prerequisites';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Draggable } from '@hello-pangea/dnd';
import { AlertCircle, GripVertical, Maximize2, Plus, StickyNote, X, Zap } from 'lucide-react';
import { COVERAGE_POLICY, getModuleDiscrepancy, isDisputedModule, isStaleWatch } from './coveragePolicy';
import { parseOffering, primaryMismatchMessage } from './offering';
import { creditModule, eligibleModulesFor, type Course, type CourseModule, type SemesterId } from './types';
import { getModuleColor } from './moduleColor';
import { courseFullLabel } from './courseLabel';
import { registrationListingTerm, registrationNoteFor } from './registrationNotes';

type CourseCardProps = {
  course: Course;
  index: number;
  isPlanned: boolean;
  currentSemId?: SemesterId;
  prerequisiteHints?: PrerequisiteHint[];
  onDismissPrerequisites?: () => void;
  onRemove?: () => void;
  completed?: boolean;
  onToggleCompleted?: () => void;
  noteText?: string;
  onNoteChange?: (text: string) => boolean | undefined;
  onShowDetails: () => void;
  onQuickAdd?: () => void;
  quickAddHint?: string;
  onAllocationChange?: (module: CourseModule) => void;
  onMoveToSemester?: (destSem: SemesterId) => void;
};

function CourseCardInner({
  course,
  index,
  isPlanned,
  currentSemId,
  prerequisiteHints,
  onDismissPrerequisites,
  onRemove,
  completed,
  onToggleCompleted,
  noteText,
  onNoteChange,
  onShowDetails,
  onQuickAdd,
  quickAddHint,
  onAllocationChange,
  onMoveToSemester,
}: CourseCardProps) {
  const startTerm = useStartTerm();
  const { programmeId } = useProgramme();
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  // Keep note draft local so typing does not re-render the full DnD board every keystroke
  const [draftNote, setDraftNote] = useState(noteText || '');
  const draftRef = useRef(draftNote);
  const failedSave = useRef<string | null>(null);
  const flushTimer = useRef<number | null>(null);
  const mismatchWarning =
    isPlanned && currentSemId ? primaryMismatchMessage(course, currentSemId, startTerm) : null;
  const registration = registrationNoteFor(course, isPlanned ? currentSemId : undefined, startTerm);
  const listing = !registration && registrationListingTerm(course);
  const officialLabel = listing ? `opens ${listing} listing` : 'opens official course page';
  const offering = parseOffering(course.when);
  const disputed = isDisputedModule(course.id);
  const discrepancy = disputed ? getModuleDiscrepancy(course.id) : undefined;
  const firstSession = course.schedule?.[0];
  const scheduleCount = course.schedule?.length ?? 0;
  const eligibleModules = eligibleModulesFor(course);
  const allocatedModule = creditModule(course);
  const scheduleLabel =
    firstSession && course.scheduleStatus !== 'contract' && course.scheduleStatus !== 'thesis'
      ? `${firstSession.day.slice(0, 3)} ${firstSession.time.replace(/\s*[-–—]\s*/g, '-')}${scheduleCount > 1 ? ` +${scheduleCount - 1}` : ''}`
      : null;
  // Reactive touch-mode flag, live-synced with the CSS breakpoints. Thresholds are
  // identical to the old per-render snapshot: narrow width (<=720px, matching
  // `@media (max-width: 720px)`) or a coarse pointer. Reactive so widening past
  // 720px re-enables drag handles instead of leaving touch-mode UI stuck. On
  // narrow screens or coarse pointers, hide the handle so it does not fight
  // scroll. Quick-add and the Move-to select stay the primary ways to
  // place courses.
  const [narrowWidth, setNarrowWidth] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 720,
  );
  const [coarsePointer, setCoarsePointer] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const widthMq = window.matchMedia('(max-width: 720px)');
    const coarseMq = window.matchMedia('(pointer: coarse)');
    const onWidthChange = (event: MediaQueryListEvent) => setNarrowWidth(event.matches);
    const onCoarseChange = (event: MediaQueryListEvent) => setCoarsePointer(event.matches);
    const onResize = () => setNarrowWidth(window.innerWidth <= 720);
    setNarrowWidth(widthMq.matches);
    setCoarsePointer(coarseMq.matches);
    widthMq.addEventListener('change', onWidthChange);
    coarseMq.addEventListener('change', onCoarseChange);
    window.addEventListener('resize', onResize);
    return () => {
      widthMq.removeEventListener('change', onWidthChange);
      coarseMq.removeEventListener('change', onCoarseChange);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const touchMode = narrowWidth || coarsePointer;

  useEffect(() => { failedSave.current = null; }, [course.id, programmeId]);

  useEffect(() => {
    if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
    flushTimer.current = null;
    if (failedSave.current !== (noteText || '')) failedSave.current = null;
    setDraftNote(noteText || '');
    draftRef.current = noteText || '';
    if (noteText) setNoteOpen(true);
  }, [noteText, course.id, programmeId]);

  const flushNote = useCallback((retry = false) => {
    if (!onNoteChange) return;
    if (flushTimer.current !== null) {
      window.clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    const next = draftRef.current;
    if (next !== (noteText || '') || (retry && failedSave.current === next)) {
      failedSave.current = onNoteChange(next) === false ? next : null;
    }
  }, [onNoteChange, noteText]);

  const scheduleFlush = useCallback(
    (value: string) => {
      draftRef.current = value;
      setDraftNote(value);
      if (!onNoteChange) return;
      if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
      flushTimer.current = window.setTimeout(flushNote, 400);
    },
    [onNoteChange, flushNote],
  );

  useEffect(() => {
    return () => {
      if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
    };
  }, []);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(course.code);
      setCopyToast('Code copied');
      setTimeout(() => setCopyToast(null), 1500);
    } catch {
      setCopyToast('Copy failed');
      setTimeout(() => setCopyToast(null), 1500);
    }
  };

  return (
    <Draggable draggableId={course.id + (isPlanned ? '_planned' : '')} index={index} isDragDisabled={touchMode}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          className="course-card"
          style={{
            ...provided.draggableProps.style,
            marginBottom: '10px',
            padding: '12px 14px',
            position: 'relative',
            background: snapshot.isDragging ? 'var(--glass-dragging-bg)' : undefined,
            boxShadow: snapshot.isDragging ? '0 12px 32px -8px var(--glass-shadow)' : undefined,
          }}
        >
          {onToggleCompleted && (
            <button type="button" className="btn btn--ghost" aria-pressed={completed}
              aria-label={`Completed: ${courseFullLabel(course)}`} onClick={onToggleCompleted} onPointerDown={(event) => event.stopPropagation()}>
              {completed && <span aria-hidden="true">✓ </span>}Completed
            </button>
          )}
          {isPlanned && onRemove && (
            <button
              onClick={onRemove}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={`Remove ${course.title}`}
              className="btn--quiet card-remove"
              style={{
                position: 'absolute',
                top: 8,
                right: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 26,
                height: 26,
                borderRadius: 6,
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              <X size={14} />
            </button>
          )}
          {!isPlanned && onQuickAdd && !touchMode && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onQuickAdd();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={quickAddHint ?? `Add ${course.title} to plan`}
              title={quickAddHint ?? 'Add to first matching semester'}
              className="card-quick-add"
              style={{
                position: 'absolute',
                top: 8,
                right: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 24,
                height: 24,
                borderRadius: 6,
                background: 'var(--accent-primary)',
                border: 'none',
                color: 'var(--on-accent)',
                cursor: 'pointer',
              }}
            >
              <Plus size={13} />
            </button>
          )}
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 8,
              marginBottom: 2,
              paddingRight: 30,
            }}
          >
            {provided.dragHandleProps && (
              <span
                {...provided.dragHandleProps}
                className="course-card__drag"
                aria-label={`Drag ${courseFullLabel(course)}`}
                style={{ cursor: snapshot.isDragging ? 'grabbing' : 'grab' }}
              >
                <GripVertical size={14} aria-hidden="true" />
              </span>
            )}
            <button
              type="button"
              className="num course-card__code"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                void copyCode();
              }}
              aria-label={`Copy course code ${course.code}`}
              title={`Copy course code ${course.code}`}
              style={{
                fontSize: 10.5,
                fontWeight: 600,
                color: 'var(--text-muted)',
                flexShrink: 0,
                padding: '2px 4px',
                margin: '-2px -4px',
                border: '1px solid transparent',
                borderRadius: 4,
                background: 'transparent',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              {course.code}
            </button>
            <span className="num" style={{ fontSize: 10.5, color: 'var(--text-muted)', flexShrink: 0 }}>
              {course.cp} CP
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, paddingRight: 26 }}>
            <h4 style={{ margin: 0, fontSize: 13.5, lineHeight: 1.35, fontWeight: 600 }}>
              <a
                href={registration?.url || course.url || 'https://vorlesungsverzeichnis.unibas.ch'}
                target="_blank"
                rel="noopener noreferrer"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                style={{
                  color: 'inherit',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 5,
                }}
                title={`${courseFullLabel(course)} — ${officialLabel}`}
                aria-label={`${course.title} (${officialLabel})`}
              >
                {course.title}
                <Zap size={11} style={{ color: 'var(--text-muted)', flexShrink: 0, alignSelf: 'center' }} aria-hidden />
              </a>
            </h4>
            <button
              onClick={onShowDetails}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={`Details for ${course.title}`}
              title="View Course Details"
              style={{
                background: 'transparent',
                border: 'none',
                borderRadius: 6,
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 3,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Maximize2 size={13} />
            </button>
          </div>

          {registration && (
            <p style={{ margin: '6px 0', fontSize: 11, color: 'var(--text-secondary)' }}>
              <strong>Registration note:</strong> {registration.cap} places{'firstMeeting' in registration ? '. Attend the first meeting to confirm registration.' : `, ${registration.allocation}.`}
            </p>
          )}

          {copyToast && (
            <div style={{ fontSize: 10.5, color: 'var(--ok)', marginTop: 4 }}>{copyToast}</div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 7 }}>
            <span className="module-dot" title={allocatedModule} style={{ background: getModuleColor(allocatedModule) }} />
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{course.lang}</span>
            {eligibleModules.length > 1 && !isPlanned && (
              <span className="pill pill--blue" title={eligibleModules.join(' or ')}>Cross-listed · {course.allocatedModule ?? `${eligibleModules.length} modules`}</span>
            )}
            {scheduleLabel && (
              <span title="First scheduled session" className="pill pill--schedule">
                {scheduleLabel}
              </span>
            )}
            <span className={`pill priority-${course.priority.toLowerCase().replace(/\s+/g, '-')}`}>
              {course.priority}
            </span>
            {course.type === 'Admission' && <span className="pill pill--amber">Admission Req</span>}
            {course.lang === 'German' && <span className="pill pill--red">DE</span>}
            {offering.season === 'irregular' && (
              <span className="pill pill--amber" title="Verify this course runs in your target year">
                Irregular
              </span>
            )}
            {offering.biennial && (
              <span className="pill pill--blue" title="Offered every second cycle — confirm availability">
                Biennial
              </span>
            )}
            {offering.season === 'contract' && <span className="pill pill--green">Contract</span>}
            {isStaleWatch(course.id) && (
              <span
                className="pill pill--red-soft"
                title={`Stale/irregular offering - VV semester not HS 2026 / FS 2027, verify ${course.when} (audit ${COVERAGE_POLICY.lastVerified.date})`}
              >
                Verify VV
              </span>
            )}
            {disputed && discrepancy && (
              <span title={discrepancy.note} className="pill pill--disputed">
                Disputed module
              </span>
            )}
          </div>

          {!isPlanned && onQuickAdd && touchMode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickAdd();
              }}
              aria-label={quickAddHint ?? `Add ${course.title} to plan`}
              title={quickAddHint ?? 'Add to first matching semester'}
              className="btn btn--primary card-add-labeled"
            >
              <Plus size={15} /> Add to plan
            </button>
          )}

          {isPlanned && eligibleModules.length > 1 && onAllocationChange && (
            <label
              style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              Credit to
              <select
                aria-label={`Credit allocation for ${course.title}`}
                value={allocatedModule}
                onChange={(e) => onAllocationChange(e.target.value as CourseModule)}
                onClick={(e) => e.stopPropagation()}
                style={{ flex: 1, minWidth: 0, fontSize: 11, padding: '4px 6px' }}
              >
                {eligibleModules.map((module) => <option key={module} value={module}>{module}</option>)}
              </select>
            </label>
          )}

          {isPlanned && currentSemId && onMoveToSemester && (
            <label
              style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              Move to
              <select
                aria-label={`Move ${courseFullLabel(course)} to another semester`}
                value={currentSemId}
                onChange={(e) => {
                  const dest = e.target.value as SemesterId;
                  if (dest !== currentSemId) onMoveToSemester(dest);
                }}
                onClick={(e) => e.stopPropagation()}
                style={{ flex: 1, minWidth: 0, fontSize: 11, padding: '4px 6px', minHeight: 32 }}
              >
                {semestersFor(startTerm).map((sem) => (
                  <option key={sem.id} value={sem.id}>
                    {sem.id.toUpperCase()}
                    {sem.id === currentSemId ? ' · here' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          <PrerequisiteHints hints={prerequisiteHints} onDismiss={onDismissPrerequisites} />

          {mismatchWarning && (
            <div
              style={{
                fontSize: 11,
                color: 'var(--bad)',
                background: 'var(--bad-bg)',
                padding: '5px 9px',
                borderRadius: 6,
                marginTop: 8,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                lineHeight: 1.45,
              }}
            >
              <AlertCircle size={12} /> {mismatchWarning}
            </div>
          )}

          {course.note && !noteOpen && (
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--text-muted)',
                fontStyle: 'italic',
                marginTop: 7,
                lineHeight: 1.45,
              }}
            >
              {course.note}
            </div>
          )}

          {onNoteChange && (
            <div style={{ marginTop: noteOpen ? 8 : 6 }}>
              {noteOpen ? (
                <textarea
                  value={draftNote}
                  onChange={(e) => scheduleFlush(e.target.value)}
                  onBlur={() => flushNote()}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                      e.preventDefault();
                      flushNote(true);
                    }
                  }}
                  aria-label={`Personal note for ${courseFullLabel(course)}`}
                  placeholder="Add personal notes here (e.g. prerequisite missing)..."
                  style={{
                    width: '100%',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 7,
                    padding: 8,
                    color: 'var(--text-primary)',
                    fontSize: 12,
                    fontFamily: 'inherit',
                    resize: 'none',
                    outline: 'none',
                    minHeight: 44,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                />
              ) : (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setNoteOpen(true)}
                  aria-label={`Toggle note for ${course.title}`}
                  title="Add a personal note"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    fontSize: 11,
                    cursor: 'pointer',
                    padding: '2px 0',
                  }}
                >
                  <StickyNote size={12} /> Note
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Draggable>
  );
}

export const CourseCard = memo(CourseCardInner);
