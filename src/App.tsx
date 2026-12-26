import { RecoveryNotice } from './RecoveryNotice';
import { OptionalPanel } from './OptionalPanel';
import { DEFAULT_START_TERM } from './semesterCalendar';
import { StartTermContext } from './startTermContext';
import { previewSwap } from './planSwap';
import { lazy, Suspense } from 'react';
import { DragDropContext } from '@hello-pangea/dnd';
import { motion, AnimatePresence } from 'framer-motion';
import { Toast } from './Toast';
import { COURSES } from './courses';
import { CourseDetailsModal } from './CourseDetailsModal';
import './course-compare.css';
import { registrationNoteFor } from './registrationNotes';
import { QuickTips } from './QuickTips';
import { courseById } from './planStorage';
import type { Course } from './types';
import './index.css';

import { usePlannerController } from './usePlannerController';
import { PlannerHeader } from './PlannerHeader';
import { SemesterBoard } from './SemesterBoard';
import { ConfirmDialog } from './ConfirmDialog';

const TimetableChanges = lazy(() => import('./TimetableChanges').then(m => ({ default: m.TimetableChanges })));
const LoginModal = lazy(() => import('./LoginModal').then(m => ({ default: m.LoginModal })));
const OfflineStatus = lazy(() => import('./OfflineStatus'));
const CourseExplorer = lazy(() =>
  import('./CourseExplorer').then((m) => ({ default: m.CourseExplorer })),
);
const CourseCompare = lazy(() => import('./CourseCompare').then((m) => ({ default: m.CourseCompare })));
const Timetable = lazy(() => import('./Timetable').then((m) => ({ default: m.Timetable })));
const ImportReportModal = lazy(() => import('./ImportReportModal').then(m => ({ default: m.ImportReportModal })));
const CalendarPreview = lazy(() => import('./CalendarPreview'));
const ShareModal = lazy(() => import('./ShareModal'));
const UnicalImportModal = lazy(() =>
  import('./UnicalImportModal').then((m) => ({ default: m.UnicalImportModal })),
);

function App() {
  const planner = usePlannerController();
  const {
    startTerm, startupDrops, startupDupes, storageOk, sharedLoaded, viewMode, motionPrefs, onDragEnd,
    plan, activeSem, setActiveSem, handleExportSemester, handleExportCourse, setShowUnicalImport,
    setActiveCourseDetails, shortlist, updatePlan, showToast, undo, admissionTarget, degreeRules,
    savedTimetable, programmeId, setSavedTimetable, showCompare, compareCourses, setShowCompare,
    semesterFilter, addToPlanSemester, duplicateReason, activeCourseDetails, plannedDetailSemester,
    visibleHints, dismissHints, completed, plannedCourseIds, setCourseCompleted, showLogin, setShowLogin,
    applyOwnerConfig, showExplorer, toggleShortlist, setShowExplorer, plannedProjectGroups, showShare,
    setShowShare, handleShareJsonFallback, importReport, setImportReport, showUnicalImport,
    handleUnicalImport, confirmRequest, setConfirmRequest, toast, setToast, calendarPreview, setCalendarPreview,
  } = planner;

  const closeCalendar = () => setCalendarPreview(false);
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

      <RecoveryNotice key={programmeId} programmeId={programmeId} />
      <PlannerHeader planner={planner} />

      <AnimatePresence mode="wait">
        {viewMode === 'board' ? (
          <motion.div key="board" initial={{ opacity: 0, y: motionPrefs.y(8) }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: motionPrefs.y(-8) }} transition={motionPrefs.slide}>
            <DragDropContext onDragEnd={onDragEnd}>
              <SemesterBoard planner={planner} />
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
          <OptionalPanel allowOffline name="Timetable changes">
            <TimetableChanges
              key={`${programmeId}:${savedTimetable.section}`}
              programmeId={programmeId}
              section={{ id: savedTimetable.section, title: savedTimetable.title, url: savedTimetable.listing }}
              saved={savedTimetable}
              onSaved={setSavedTimetable}
            />
          </OptionalPanel>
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
            <OptionalPanel allowOffline name="Timetable changes">
              <TimetableChanges
                key={`${programmeId}:${activeCourseDetails.id}`}
                programmeId={programmeId}
                section={activeCourseDetails}
                currentOfferingUrl={registrationNoteFor(activeCourseDetails, plannedDetailSemester, startTerm)?.url}
                current={(COURSES as Course[]).find(({ id }) => id === activeCourseDetails.id)}
                saved={savedTimetable}
                onSaved={setSavedTimetable}
              />
            </OptionalPanel>
          ) : undefined}
        />
      )}

      <AnimatePresence>
        {showLogin && (
          <OptionalPanel name="Owner login" onClose={() => setShowLogin(false)}>
            <LoginModal onClose={() => setShowLogin(false)} onUnlocked={applyOwnerConfig} />
          </OptionalPanel>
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
              onExportJson={handleShareJsonFallback}
              completed={completed}
            />
          </OptionalPanel>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {importReport && (
          <OptionalPanel allowOffline name="Import report" onClose={() => setImportReport(null)}>
            <ImportReportModal report={importReport} onClose={() => setImportReport(null)} />
          </OptionalPanel>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showUnicalImport && (
          <Suspense fallback={null}>
            <UnicalImportModal
              plan={plan}
              onClose={() => setShowUnicalImport(false)}
              onApply={handleUnicalImport}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {calendarPreview !== false && (
        <OptionalPanel allowOffline name="Calendar preview" onClose={closeCalendar}>
          <CalendarPreview plan={plan} programmeId={programmeId} scope={calendarPreview} semester={activeSem}
            onClose={closeCalendar} />
        </OptionalPanel>
      )}

      {confirmRequest && (
        <ConfirmDialog request={confirmRequest} onClose={() => setConfirmRequest(null)} />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
    </StartTermContext.Provider>
  );
}

export default App;
