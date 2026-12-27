import { useRef } from 'react';
import { Droppable } from '@hello-pangea/dnd';
import { motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { CourseCard } from './CourseCard';
import { ProgressPanel } from './ProgressPanel';
import { findConflicts, formatConflictWindow } from './conflicts';
import { allPlannedCourses } from './planStorage';
import { weeklyContactHours } from './contactHours';
import { ContactHours } from './WeeklyContactSummary';
import { SEM_LOAD_MAX, type SemesterId } from './types';
import type { PlannerController } from './usePlannerController';
import { CataloguePanel, type Browse } from './CataloguePanel';

interface Props {
  planner: Pick<PlannerController,
  'plan' | 'admissionTarget' | 'completed' | 'contactWeeks' | 'setContactWeeks' | 'motionPrefs' |
  'semesters' | 'startTerm' | 'narrowViewport' | 'openSemesters' | 'setOpenSemesters' | 'visibleHints' |
  'dismissHints' | 'removeCourse' | 'setCourseCompleted' | 'personalNotes' | 'updateNote' |
  'setActiveCourseDetails' | 'allocateCourse' | 'moveCourseToSemester' | 'catalogOpen' | 'setCatalogOpen'
  | 'catalogCourses' | 'search' | 'setSearch' | 'moduleFilter' | 'setModuleFilter' | 'priorityFilter' |
  'setPriorityFilter' | 'semesterFilter' | 'setSemesterFilter' | 'showShortlistOnly' |
  'setShowShortlistOnly' | 'wishlistCourses' | 'compareIds' | 'compareCourses' | 'setCompareNotice' |
  'setCompareIds' | 'setShowCompare' | 'compareNotice' | 'quickAddCourse' | 'semShortLabel' |
  'preferredSemesterFor' | 'hasActiveFilters' | 'clearCatalogFilters'>;
}

export function SemesterBoard({ planner }: Props) {
  const {
    plan, admissionTarget, completed, contactWeeks, setContactWeeks, motionPrefs, semesters, startTerm,
    narrowViewport, openSemesters, setOpenSemesters, visibleHints, dismissHints, removeCourse,
    setCourseCompleted, personalNotes, updateNote, setActiveCourseDetails, allocateCourse,
    moveCourseToSemester,
  } = planner;

  const catalog = useRef<Browse>(null);
  const orderSummary = useRef<HTMLElement>(null);
  const orderReview = semesters.flatMap(sem => plan[sem.id as SemesterId].flatMap(course => {
    const hints = visibleHints(course.id);
    return hints?.length ? [{ sem: sem.title, course, hints }] : [];
  }));

  return (
    <div className="board-layout">
      <div className="plan-column">
        <ProgressPanel plan={plan} courses={allPlannedCourses(plan)} admissionTarget={admissionTarget} completed={completed} contactWeeks={contactWeeks}
          onContactWeekChange={(sem, date) => setContactWeeks(weeks => ({ ...weeks, [sem]: date }))}
          browse={module => catalog.current?.(module)}
          orderReview={<details>
            <summary ref={orderSummary}>Course order review ({orderReview.length} {orderReview.length === 1 ? 'course' : 'courses'})</summary>
            <p>Advisory catalogue references only, not proof of eligibility. Check the original VV wording.</p>
            {orderReview.length ? <ul>
              {orderReview.map(({ sem, course, hints }) => <li key={course.id}>
                <strong>{sem} · {course.title}</strong>
                <ul>{hints.map(hint => <li key={hint.referenceId}>{hint.message}</li>)}</ul>
                <button type="button" className="btn btn--ghost" aria-label={`Review ${course.title} details`} onClick={() => {
                  // Dismissing a hint in the modal may remove this button. Return to the stable summary.
                  orderSummary.current?.focus();
                  setActiveCourseDetails(course);
                }}>Review details</button>
              </li>)}
            </ul> : <p>No undismissed course order hints in this plan.</p>}
          </details>}
        />

        <motion.div
          initial={{ y: motionPrefs.y(16), opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={motionPrefs.reduceMotion ? motionPrefs.fade : { delay: 0.15, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="semester-grid"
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
                <summary tabIndex={narrowViewport ? 0 : -1} onClick={narrowViewport ? undefined : e => e.preventDefault()} className="semester-summary" style={{ cursor: 'pointer' }}>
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
                    {plan[semId].length > 0 && <ContactHours compact week={contactWeeks[semId]}
                      load={weeklyContactHours(plan[semId], contactWeeks[semId], semId, startTerm)} />}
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
                        <div className="semester-empty no-print">
                          <button type="button" className="btn btn--ghost" onClick={() => catalog.current?.('', semId)}>
                            + Browse {planner.semShortLabel(semId)}
                          </button>
                          <p className="micro">Drop courses here</p>
                        </div>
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
      <CataloguePanel ref={catalog} planner={planner} />
    </div>

  );
}
