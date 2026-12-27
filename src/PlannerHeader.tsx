import { QuickTips } from './QuickTips';
import {
  DEFAULT_START_TERM,
  START_TERMS,
  isStartTerm,
  startTermLabel,
  SEMESTER_DATE_SOURCE,
} from './semesterCalendar';
import { TopNav } from './TopNav';
import { listProgrammes } from './degrees/registry';
import { ADMISSION_TARGET_MAX, clampAdmission, writeAdmissionTarget } from './studentConfig';
import { PLAN_DISCLAIMER } from './planStorage';
import { COVERAGE_POLICY } from './coveragePolicy';
import type { PlannerController } from './usePlannerController';

const PROGRAMMES = listProgrammes();

interface Props {
  planner: Pick<PlannerController,
  'degreeRules' | 'manifest' | 'programmeId' | 'enabledProgrammeIds' | 'changeProgramme' | 'viewMode' | 'setViewMode' |
  'setShowExplorer' | 'loadPreset' | 'ownerSession' | 'logoutOwner' | 'setShowLogin' | 'undoStack' |
  'undo' | 'handleExport' | 'fileInputRef' | 'handleImportFile' | 'startTerm' | 'setShowUnicalImport' |
  'showToast' | 'openShare' | 'handleIcs' | 'theme' | 'setTheme' | 'applyStartTerm' | 'admissionTarget' |
  'setAdmissionTarget' | 'reportStorage' | 'verifiedDays' | 'semesters'>;
}

export function PlannerHeader({ planner }: Props) {
  const {
    manifest, programmeId, enabledProgrammeIds, changeProgramme, viewMode, setViewMode, setShowExplorer,
    loadPreset, ownerSession, logoutOwner, setShowLogin, undoStack, undo, handleExport, fileInputRef,
    handleImportFile, startTerm, setShowUnicalImport, showToast, openShare, handleIcs, theme, setTheme,
    applyStartTerm, admissionTarget, setAdmissionTarget, reportStorage, verifiedDays, semesters,
  } = planner;

  return (
    <>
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
        <span className="catalog-verification"
          title={COVERAGE_POLICY.lastVerified.moduleManifestComplete
            ? `Spring 2027 VV module tree verified: ${COVERAGE_POLICY.lastVerified.spring2027UniqueCourses ?? 0} unique courses across ${COVERAGE_POLICY.lastVerified.spring2027ModuleEntries ?? 0} module entries`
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
        <QuickTips admissionTarget={admissionTarget} grandTotal={planner.degreeRules.grandTotal.target} />
      </div>

      {startTerm !== DEFAULT_START_TERM && (
        <p role="note">Course meeting times are planning estimates, not confirmed for your selected term.{' '}
          <a href={SEMESTER_DATE_SOURCE} target="_blank" rel="noreferrer">Official teaching periods</a>.
          {semesters.some(s => s.provisional) && ' Provisional terms have no published dates and are omitted from calendar exports.'}
        </p>
      )}
    </>
  );
}
