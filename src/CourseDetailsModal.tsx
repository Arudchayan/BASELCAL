import type { PrerequisiteHint } from './prerequisites';
import { lazy, useCallback, useRef, type ReactNode } from 'react';
import { OptionalPanel } from './OptionalPanel';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, X } from 'lucide-react';
import { getModuleDiscrepancy } from './coveragePolicy';
import { isStaleWatch } from './coveragePolicy';
import { creditModule, eligibleModulesFor, type Course, type SemesterId } from './types';
import { useFocusTrap } from './useFocusTrap';
import { useMotionPrefs } from './useMotionPrefs';

// Keep the dialog and its keyboard focus trap available before the body chunk loads.
const CourseDetailsBody = lazy(() => import('./CourseDetailsBody'));

export function CourseDetailsModal({ course, plannedSemester, onClose, timetableChanges, completed, onToggleCompleted, prerequisiteHints, onDismissPrerequisites }: {
  course: Course;
  plannedSemester?: SemesterId;
  onClose: () => void;
  timetableChanges?: ReactNode;
  completed?: boolean;
  prerequisiteHints?: PrerequisiteHint[];
  onDismissPrerequisites?: () => void;
  onToggleCompleted?: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const bodyReady = useRef(false);
  const pendingEnd = useRef(false);
  const onBodyReady = useCallback(() => {
    bodyReady.current = true;
    const region = regionRef.current;
    if (pendingEnd.current && region && document.activeElement === region) {
      region.scrollTop = region.scrollHeight;
    }
    pendingEnd.current = false;
  }, []);
  const motionPrefs = useMotionPrefs();
  useFocusTrap(dialogRef, { onEscape: onClose, initialFocusRef: closeRef });

  if (!course) return null;

  const discrepancy = getModuleDiscrepancy(course.id);
  const missingField = 'Not specified — verify VV';

  return (
    <AnimatePresence>
      <motion.div
        key="course-details-modal-backdrop"
        className="details-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={motionPrefs.fade}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '32px',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(20,12,10,0.55)',
            zIndex: 1,
          }}
          onClick={onClose}
        />

        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={course.title}
          initial={{ opacity: 0, scale: motionPrefs.scale(0.95), y: motionPrefs.y(20) }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: motionPrefs.scale(0.95), y: motionPrefs.y(20) }}
          transition={motionPrefs.spring}
          className="glass-panel"
          style={{
            position: 'relative',
            zIndex: 10,
            width: '100%',
            maxWidth: '650px',
            maxHeight: 'min(85vh, calc(100vh - 64px))',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-strong)',
            boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
            borderRadius: '14px',
            overflow: 'hidden',
          }}
        >
          <div
            className="details-head"
            style={{
              padding: '18px 22px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              background: 'transparent',
            }}
          >
            <div>
              <h2 style={{ margin: '0 0 8px 0', fontSize: '19px', color: 'var(--text-primary)' }}>
                {course.title}
              </h2>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="pill pill--lg pill--code">{course.code}</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {eligibleModulesFor(course).length > 1
                    ? `Eligible: ${eligibleModulesFor(course).join(' · ')}`
                    : course.module}
                </span>
                {course.allocatedModule && (
                  <span className="pill pill--blue">Planned allocation: {creditModule(course)}</span>
                )}
                {discrepancy && (
                  <span title={discrepancy.note} className="pill pill--amber pill--bold">
                    Disputed module
                  </span>
                )}
                {(course.provenance?.lastVerified || course.verifiedAt) && (
                  <span
                    className="pill pill--green"
                    title="Date this course's VV detail was last verified against the official catalog"
                  >
                    <CheckCircle2 size={11} /> Verified {course.provenance?.lastVerified || course.verifiedAt}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                <span
                  className={`pill priority-${course.priority.toLowerCase().replace(/\s+/g, '-')}`}
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {course.priority}
                </span>
                <span className="pill">{course.type}</span>
                <span className="pill">{course.lang}</span>
                <span className="pill">{course.cp} CP</span>
              </div>
              {discrepancy && (
                <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--warn)', lineHeight: 1.45, maxWidth: 480 }}>
                  Catalog: {discrepancy.catalogModule}. VV Modules tab: {discrepancy.vvModulesTab}. Resolve against the
                  program PDF before counting.
                </p>
              )}
              {isStaleWatch(course.id) && (
                <div
                  role="note"
                  style={{
                    marginTop: '10px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: 'var(--warn-bg)',
                    border: '1px solid var(--warn)',
                    color: 'var(--warn)',
                    fontSize: '12px',
                    lineHeight: 1.45,
                  }}
                >
                  Stale/irregular offering — VV semester not HS 2026 / FS 2027 (when: {course.when || missingField}) — verify
                  current VV before enrolling.
                </div>
              )}
            </div>
            <button
              ref={closeRef}
              onClick={onClose}
              aria-label="Close course details"
              className="modal-close-btn"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
          </div>

          <div
            ref={regionRef}
            className="details-body"
            role="region"
            aria-label="Course information"
            tabIndex={0}
            onKeyDown={e => {
              if (bodyReady.current || e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
              // End pressed on the loading placeholder should reach the real last row once it mounts.
              if (e.key === 'End') { e.preventDefault(); pendingEnd.current = true; }
              else if (e.key === 'Home' || e.key === 'ArrowUp' || e.key === 'PageUp') pendingEnd.current = false;
            }}
            onBlur={() => { pendingEnd.current = false; }}
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
            }}
          >
            <OptionalPanel name="Course information" allowOffline>
              <CourseDetailsBody onReady={onBodyReady} course={course} plannedSemester={plannedSemester}
                timetableChanges={timetableChanges} completed={completed}
                onToggleCompleted={onToggleCompleted} prerequisiteHints={prerequisiteHints}
                onDismissPrerequisites={onDismissPrerequisites} />
            </OptionalPanel>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
