import { useStartTerm } from './startTermContext';
import { PrerequisiteHints } from './PrerequisiteHints';
import type { PrerequisiteHint } from './prerequisites';
import { useRef, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, BookOpen, Calendar, CheckCircle2, Maximize2, X, Zap } from 'lucide-react';
import { getModuleDiscrepancy } from './coveragePolicy';
import { isStaleWatch } from './coveragePolicy';
import { isMandatoryAttendance, WEEKEND_DAYS } from './conflicts';
import { parseOffering } from './offering';
import { creditModule, eligibleModulesFor, type Course, type SemesterId } from './types';
import { academicPrerequisitesFor, registrationListingTerm, registrationNoteFor } from './registrationNotes';
import { useFocusTrap } from './useFocusTrap';
import { useMotionPrefs } from './useMotionPrefs';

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
  const startTerm = useStartTerm();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const motionPrefs = useMotionPrefs();
  useFocusTrap(dialogRef, { onEscape: onClose, initialFocusRef: closeRef });

  if (!course) return null;

  const prerequisites = academicPrerequisitesFor(course);
  const registration = registrationNoteFor(course, plannedSemester, startTerm);
  const officialHref = registration?.url ?? course.url;
  const listing = !registration && registrationListingTerm(course);
  const officialLabel = listing ? `Open ${listing} listing` : 'Open official course page';
  const discrepancy = getModuleDiscrepancy(course.id);
  const offering = parseOffering(course.when);
  const missingField = 'Not specified — verify VV';
  const noFixedSchedule = course.scheduleStatus === 'contract' || course.scheduleStatus === 'thesis';
  const mandatoryAttendance = isMandatoryAttendance(course);
  const offeringLabel = course.when
    ? `Offering: ${course.when} — ${offering.season}${offering.biennial ? ', biennial' : ''}`
    : `Offering: ${missingField}`;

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
            className="details-body"
            role="region"
            aria-label="Course information"
            tabIndex={0}
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
            }}
          >
            <div>
                <strong
                  style={{
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                  }}
                >
                  <Zap size={13} color="var(--accent-primary)" /> Course description
                </strong>
                <div style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  {course.description || <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>{missingField}</span>}
                </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: '16px',
                background: 'transparent',
                padding: '16px',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                  <strong
                    style={{
                      color: 'var(--text-muted)',
                      display: 'block',
                      marginBottom: '4px',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                    }}
                  >
                    Lecturer
                  </strong>
                  <div
                    style={{
                      fontSize: '14px',
                      color: course.lecturer ? 'var(--text-secondary)' : 'var(--text-muted)',
                      fontStyle: course.lecturer ? 'normal' : 'italic',
                    }}
                  >
                    {course.lecturer || missingField}
                  </div>
              </div>
              <div>
                  <strong
                    style={{
                      color: 'var(--text-muted)',
                      display: 'block',
                      marginBottom: '4px',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                    }}
                  >
                    Exam Type
                  </strong>
                  <div
                    style={{
                      fontSize: '14px',
                      color: course.exam ? 'var(--text-secondary)' : 'var(--text-muted)',
                      fontStyle: course.exam ? 'normal' : 'italic',
                    }}
                  >
                    {course.exam || missingField}
                  </div>
              </div>
              <div>
                  <strong
                    style={{
                      color: 'var(--text-muted)',
                      display: 'block',
                      marginBottom: '4px',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.08em',
                    }}
                  >
                    Offering
                  </strong>
                  <div
                    style={{
                      fontSize: '14px',
                      color: course.when ? 'var(--text-secondary)' : 'var(--text-muted)',
                      fontStyle: course.when ? 'normal' : 'italic',
                    }}
                  >
                    {course.when || missingField}
                  </div>
              </div>
            </div>

            <div
              style={{
                background: 'transparent',
                padding: '12px 16px',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <strong
                style={{
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginBottom: '8px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                }}
              >
                <AlertCircle size={13} color="var(--text-muted)" /> Placement warnings
              </strong>
              <div
                style={{
                  fontSize: '14px',
                  color: course.when ? 'var(--text-secondary)' : 'var(--text-muted)',
                  fontStyle: course.when ? 'normal' : 'italic',
                }}
              >
                {offeringLabel}
              </div>
              {noFixedSchedule && (
                <div style={{ marginTop: '8px', fontSize: '13px', color: 'var(--text-muted)' }}>
                  No fixed schedule (remote-friendly)
                </div>
              )}
            </div>

            <div>
              <strong
                style={{
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginBottom: '8px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                }}
              >
                <Calendar size={13} color="var(--text-muted)" /> Attendance sensitivity
              </strong>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '4px 8px',
                  borderRadius: '12px',
                  background: mandatoryAttendance ? 'var(--accent-glow)' : 'var(--bg-tertiary)',
                  color: mandatoryAttendance ? 'var(--text-primary)' : 'var(--text-secondary)',
                  border: mandatoryAttendance ? '1px solid var(--accent-primary)' : '1px solid transparent',
                }}
              >
                {mandatoryAttendance ? 'Mandatory attendance (hard clash if overlapping)' : 'Flexible / exam-only'}
              </span>
            </div>

            <div>
                <strong
                  style={{
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                  }}
                >
                  <Calendar size={13} color="var(--text-muted)" /> Weekly Schedule
                </strong>
                {course.schedule?.some((session) => WEEKEND_DAYS.includes(session.day)) && (
                  <p className="micro" style={{ margin: '0 0 8px' }}>This course has a weekend session.</p>
                )}
                {course.schedule && course.schedule.length > 0 ? (
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: '0',
                      listStyle: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    {course.schedule.map((sess, i) => (
                      <li
                        key={i}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          background: 'var(--bg-secondary)',
                          padding: '12px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ fontWeight: 600, width: '90px' }}>{sess.day}</div>
                        <div className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--accent-primary)' }}>{sess.time}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {sess.room}
                          {sess.from && sess.until && (
                            <div className="num">{sess.from === sess.until ? sess.from : `${sess.from} – ${sess.until}`}</div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div style={{ fontSize: '14px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    {noFixedSchedule ? 'No fixed schedule (remote-friendly)' : missingField}
                  </div>
                )}
            </div>

            {onToggleCompleted && (
            <button type="button" className="btn btn--ghost" aria-pressed={completed}
              aria-label={`Completed: ${course.title}`} onClick={onToggleCompleted}>
              {completed && <span aria-hidden="true">✓ </span>}Completed
            </button>
          )}
          {timetableChanges}

            <div>
                <strong
                  style={{
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                  }}
                >
                  <BookOpen size={13} color="var(--text-muted)" /> Syllabus Highlights
                </strong>
                {course.syllabus && Array.isArray(course.syllabus) && course.syllabus.length > 0 ? (
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: '24px',
                      lineHeight: 1.6,
                      color: 'var(--text-secondary)',
                      fontSize: '13.5px',
                    }}
                  >
                    {course.syllabus.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <div style={{ fontSize: '14px', color: 'var(--text-muted)', fontStyle: 'italic' }}>{missingField}</div>
                )}
            </div>

            <div
              style={{
                background: prerequisites ? 'var(--bad-bg)' : 'transparent',
                border: prerequisites ? '1px solid var(--bad)' : '1px solid var(--border-subtle)',
                padding: '16px',
                borderRadius: '10px',
              }}
            >
              <strong
                style={{
                  color: prerequisites ? 'var(--bad)' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  marginBottom: '8px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                }}
              >
                <AlertCircle size={13} color={prerequisites ? 'var(--bad)' : 'var(--text-muted)'} /> Prerequisites
              </strong>
              <div
                style={{
                  fontSize: '14px',
                  color: prerequisites ? 'var(--text-secondary)' : 'var(--text-muted)',
                  lineHeight: 1.6,
                  fontStyle: prerequisites ? 'normal' : 'italic',
                }}
              >
                {prerequisites || missingField}
              </div>
              <PrerequisiteHints hints={prerequisiteHints} onDismiss={onDismissPrerequisites} />
            </div>

            {registration && (
              <section aria-label="Registration note" style={{ padding: '16px', border: '1px solid var(--border-subtle)', borderRadius: 10 }}>
                <strong>Registration note</strong>
                <p style={{ marginBottom: 0 }}>
                  {registration.section} · {registration.term}: {registration.cap} places, {registration.allocation}.
                  {'firstMeeting' in registration && <> To confirm registration, attend the first meeting on <time dateTime={registration.firstMeeting}>{registration.firstMeetingLabel}</time>. The official listing explains what to do if you cannot attend for an urgent reason.</>}{' '}
                  Planning this course does not register you or show whether places are available.
                </p>
              </section>
            )}

            {officialHref ? (
              <a
                href={officialHref}
                target="_blank"
                rel="noreferrer"
                style={{
                  marginTop: 'auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: 'var(--accent-primary)',
                  textDecoration: 'none',
                  fontWeight: 'bold',
                }}
              >
                {officialLabel} <Maximize2 size={16} />
              </a>
            ) : (
              <div style={{ marginTop: 'auto', fontSize: '14px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                Official course page: {missingField}
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
